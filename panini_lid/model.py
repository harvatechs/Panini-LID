# panini_lid/model.py
"""PyTorch architecture and weight loaders (Safetensors & ASIKER) for Panini-LID."""

from __future__ import annotations

import hashlib
import struct
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from safetensors.torch import load_file as load_safetensors_file

from panini_lid.config import PaniniConfig


class TransformerBlock(nn.Module):
    """Pre-norm multi-head self-attention + GELU MLP encoder block."""

    def __init__(self, d_model: int, n_heads: int, d_ff: int, eps: float, attn_scale: float) -> None:
        super().__init__()
        self.n_heads = n_heads
        self.head_dim = d_model // n_heads
        self.attn_scale = attn_scale
        self.norm1 = nn.LayerNorm(d_model, eps=eps)
        self.qkv = nn.Linear(d_model, 3 * d_model)
        self.out_proj = nn.Linear(d_model, d_model)
        self.norm2 = nn.LayerNorm(d_model, eps=eps)
        self.mlp_up = nn.Linear(d_model, d_ff)
        self.mlp_down = nn.Linear(d_ff, d_model)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        bsz, seq_len, dim = x.shape
        h = self.norm1(x)
        q, k, v = self.qkv(h).chunk(3, dim=-1)
        q = q.view(bsz, seq_len, self.n_heads, self.head_dim).transpose(1, 2)
        k = k.view(bsz, seq_len, self.n_heads, self.head_dim).transpose(1, 2)
        v = v.view(bsz, seq_len, self.n_heads, self.head_dim).transpose(1, 2)
        attn = torch.softmax((q @ k.transpose(-2, -1)) * self.attn_scale, dim=-1)
        attn_out = (attn @ v).transpose(1, 2).contiguous().view(bsz, seq_len, dim)
        x = x + self.out_proj(attn_out)

        h2 = self.norm2(x)
        x = x + self.mlp_down(F.gelu(self.mlp_up(h2)))
        return x


class AttentiveStatsPooling(nn.Module):
    """Channel-wise attentive statistics pooling with active-frame energy masking."""

    def __init__(
        self,
        d_model: int,
        bottleneck: int,
        mask_threshold: float,
        mask_fill: float,
        var_clamp_min: float,
    ) -> None:
        super().__init__()
        self.mask_threshold = mask_threshold
        self.mask_fill = mask_fill
        self.var_clamp_min = var_clamp_min
        self.proj_in = nn.Linear(d_model, bottleneck)
        self.proj_out = nn.Linear(bottleneck, d_model)

    def forward(self, x: torch.Tensor, mask: torch.Tensor | None = None) -> torch.Tensor:
        attn_logits = self.proj_out(torch.tanh(self.proj_in(x)))
        if mask is not None:
            attn_logits = attn_logits + (1.0 - mask) * self.mask_fill
        weights = torch.softmax(attn_logits, dim=1)
        mean = (weights * x).sum(dim=1)
        var = (weights * (x - mean.unsqueeze(1)).pow(2)).sum(dim=1)
        std = torch.sqrt(torch.clamp(var, min=self.var_clamp_min))
        return torch.cat([mean, std], dim=-1)


class PaniniLIDModel(nn.Module):
    """Panini-LID spoken language identification network (99 languages)."""

    def __init__(self, config: PaniniConfig | None = None) -> None:
        super().__init__()
        self.config = config or PaniniConfig()
        c = self.config

        self.conv1 = nn.Conv1d(c.n_mels, c.d_model, kernel_size=3, stride=1, padding=1)
        self.conv2 = nn.Conv1d(c.d_model, c.conv2_bottleneck, kernel_size=3, stride=2, padding=1)
        self.conv2_proj = nn.Linear(c.conv2_bottleneck, c.d_model)
        self.register_buffer("pos_emb", torch.zeros(1, c.seq_len, c.d_model))

        self.blocks = nn.ModuleList(
            [TransformerBlock(c.d_model, c.n_heads, c.d_ff, c.norm_eps, c.attn_scale) for _ in range(c.n_layers)]
        )
        self.encoder_norm = nn.LayerNorm(c.d_model, eps=c.norm_eps)
        self.pooling = AttentiveStatsPooling(
            c.d_model, c.pool_bottleneck, c.mask_threshold, c.mask_fill, c.var_clamp_min
        )
        self.head_fc1 = nn.Linear(c.d_model * 2, c.classifier_hidden)
        self.head_fc2 = nn.Linear(c.classifier_hidden, c.num_classes)

    def _compute_frame_mask(self, mel: torch.Tensor) -> torch.Tensor:
        """Identify active (non-padded) frames from mel-bin dynamic range, stride-2 downsampled."""
        frame_range = mel.max(dim=1).values - mel.min(dim=1).values
        pooled_range = frame_range.view(mel.shape[0], self.config.seq_len, 2).max(dim=-1).values
        mask = (pooled_range > self.config.mask_threshold).to(mel.dtype).unsqueeze(-1)
        has_any = (mask.sum(dim=1, keepdim=True) > 0).to(mel.dtype)
        return mask * has_any + (1.0 - has_any)

    def forward(self, mel: torch.Tensor) -> torch.Tensor:
        """Forward pass: `(B, 80, 3000)` log-mel -> `(B, 99)` language logits."""
        mask = self._compute_frame_mask(mel)

        x = F.gelu(self.conv1(mel))
        x = self.conv2(x).transpose(1, 2)
        x = F.gelu(self.conv2_proj(x)) + self.pos_emb

        for block in self.blocks:
            x = block(x)

        x = self.encoder_norm(x)
        pooled = self.pooling(x, mask=mask)
        return self.head_fc2(F.gelu(self.head_fc1(pooled)))

    @classmethod
    def from_safetensors(
        cls,
        path: str | Path,
        config: PaniniConfig | None = None,
        device: str | torch.device = "cpu",
    ) -> "PaniniLIDModel":
        """Load Panini-LID from a `.safetensors` checkpoint and cast weights to float32."""
        model = cls(config=config)
        raw_state = load_safetensors_file(str(path), device="cpu")
        cast_state = {k: v.to(torch.float32) for k, v in raw_state.items()}
        model.load_state_dict(cast_state, strict=True)
        model.to(device).eval()
        return model

    @classmethod
    def from_asiker(
        cls,
        path: str | Path,
        config: PaniniConfig | None = None,
        device: str | torch.device = "cpu",
    ) -> "PaniniLIDModel":
        """Load Panini-LID directly from an Asimov Kernel (`.asiker`) binary archive."""
        raw = Path(path).read_bytes()
        if len(raw) < 56:
            raise ValueError(f"Truncated ASIKER archive in {path}: {len(raw)} bytes")
        magic, version, _n_meta, _reserved, total_entries = struct.unpack("<4sIIIQ", raw[:24])
        if magic != b"ASIK":
            raise ValueError(f"Invalid ASIKER header magic in {path}: {magic!r}")
        if version != 4:
            raise ValueError(f"Unsupported ASIKER version {version} in {path}")
        if hashlib.sha256(raw[:-32]).digest() != raw[-32:]:
            raise ValueError(f"SHA-256 integrity check failed for {path}")

        payload_end = len(raw) - 32
        pos = 24
        entries: dict[str, bytes] = {}
        for _ in range(total_entries):
            slen = struct.unpack("<H", raw[pos : pos + 2])[0]
            pos += 2
            name = raw[pos : pos + slen].decode("utf-8")
            pos += slen
            off, length = struct.unpack("<QQ", raw[pos : pos + 16])
            pos += 16
            if off + length > len(raw) or (name != "sha256" and off + length > payload_end):
                raise ValueError(f"Out-of-bounds ASIKER entry {name!r} in {path}")
            entries[name] = raw[off : off + length]

        def f16(name: str, *shape: int) -> torch.Tensor:
            return torch.from_numpy(
                np.frombuffer(entries[name], dtype=np.float16).astype(np.float32).copy()
            ).reshape(*shape)

        def f32(name: str, *shape: int) -> torch.Tensor:
            return torch.from_numpy(np.frombuffer(entries[name], dtype=np.float32).copy()).reshape(*shape)

        cfg = config or PaniniConfig()
        state: dict[str, torch.Tensor] = {
            "conv1.weight": f16("op0.w", cfg.d_model, cfg.n_mels, 3),
            "conv1.bias": f32("op0.b", cfg.d_model),
            "conv2.weight": f16("op1.w", cfg.conv2_bottleneck, 3, cfg.d_model).permute(0, 2, 1).contiguous(),
            "conv2.bias": f32("op1.b", cfg.conv2_bottleneck),
            "conv2_proj.weight": f16("op2.w", cfg.d_model, cfg.conv2_bottleneck),
            "conv2_proj.bias": f32("op2.b", cfg.d_model),
            "pos_emb": f32("op4.c", 1, cfg.seq_len, cfg.d_model),
            "encoder_norm.weight": f32("op7.scales", cfg.d_model),
            "encoder_norm.bias": f32("op7.b", cfg.d_model),
            "pooling.proj_in.weight": f16("op9.w", cfg.pool_bottleneck, cfg.d_model),
            "pooling.proj_in.bias": f32("op9.b", cfg.pool_bottleneck),
            "pooling.proj_out.weight": f16("op10.w", cfg.d_model, cfg.pool_bottleneck),
            "pooling.proj_out.bias": f32("op10.b", cfg.d_model),
            "head_fc1.weight": f16("op12.w", cfg.classifier_hidden, cfg.d_model * 2),
            "head_fc1.bias": f32("op12.b", cfg.classifier_hidden),
            "head_fc2.weight": f16("op13.w", cfg.num_classes, cfg.classifier_hidden),
            "head_fc2.bias": f32("op13.b", cfg.num_classes),
        }

        for i in range(cfg.n_layers):
            p = f"l{i}."
            state[f"blocks.{i}.norm1.weight"] = f32(p + "norm1.w", cfg.d_model)
            state[f"blocks.{i}.norm1.bias"] = f32(p + "norm1.b", cfg.d_model)
            state[f"blocks.{i}.qkv.weight"] = f16(p + "qkv.w", 3 * cfg.d_model, cfg.d_model)
            state[f"blocks.{i}.qkv.bias"] = f32(p + "qkv.b", 3 * cfg.d_model)
            state[f"blocks.{i}.out_proj.weight"] = f16(p + "o.w", cfg.d_model, cfg.d_model)
            state[f"blocks.{i}.out_proj.bias"] = f32(p + "o.b", cfg.d_model)
            state[f"blocks.{i}.norm2.weight"] = f32(p + "norm2.w", cfg.d_model)
            state[f"blocks.{i}.norm2.bias"] = f32(p + "norm2.b", cfg.d_model)
            state[f"blocks.{i}.mlp_up.weight"] = f16(p + "up.w", cfg.d_ff, cfg.d_model)
            state[f"blocks.{i}.mlp_up.bias"] = f32(p + "up.b", cfg.d_ff)
            state[f"blocks.{i}.mlp_down.weight"] = f16(p + "down.w", cfg.d_model, cfg.d_ff)
            state[f"blocks.{i}.mlp_down.bias"] = f32(p + "down.b", cfg.d_model)

        model = cls(config=cfg)
        model.load_state_dict(state, strict=True)
        model.to(device).eval()
        return model
