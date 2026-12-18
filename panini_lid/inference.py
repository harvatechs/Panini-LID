# panini_lid/inference.py
"""High-level inference API and reliability scoring for Panini-LID."""

from __future__ import annotations

import time
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import torch

from panini_lid.audio import (
    compute_log_mel_batch,
    load_audio,
    load_mel_filterbank,
    select_speech_windows,
)
from panini_lid.config import (
    DEFAULT_FILTERBANK_PATH,
    DEFAULT_LANGUAGES_PATH,
    DEFAULT_ONNX_PATH,
    DEFAULT_SAFETENSORS_PATH,
    PaniniConfig,
    load_languages,
)
from panini_lid.model import PaniniLIDModel


@dataclass(frozen=True)
class LanguagePrediction:
    """Single language probability entry."""

    language: str
    probability: float


@dataclass(frozen=True)
class IdentificationResult:
    """Structured spoken language identification output."""

    language: str
    confidence: float
    is_reliable: bool
    candidates: list[LanguagePrediction]
    windows_analyzed: int
    latency_ms: float


def _onnx_providers_for_device(device: str) -> list[str]:
    norm = device.strip().lower()
    if norm == "cpu":
        return ["CPUExecutionProvider"]
    if norm.startswith("cuda"):
        return ["CUDAExecutionProvider", "CPUExecutionProvider"]
    raise ValueError(f"Unsupported ONNX device {device!r}; use 'cpu' or 'cuda'.")


class PaniniLID:
    """Production spoken language identifier across 99 languages."""

    def __init__(
        self,
        weights_path: str | Path | None = None,
        filterbank_path: str | Path = DEFAULT_FILTERBANK_PATH,
        languages_path: str | Path = DEFAULT_LANGUAGES_PATH,
        backend: str = "torch",
        device: str = "cpu",
        config: PaniniConfig | None = None,
    ) -> None:
        self.config = config or PaniniConfig()
        self.backend = backend.lower()
        self.device = torch.device(device)
        self.languages = load_languages(languages_path)
        if len(self.languages) != self.config.num_classes:
            raise ValueError(
                f"Expected {self.config.num_classes} languages in {languages_path}, "
                f"found {len(self.languages)}."
            )
        self.mel_filters = load_mel_filterbank(filterbank_path)

        if self.backend == "torch":
            ckpt = Path(weights_path) if weights_path else DEFAULT_SAFETENSORS_PATH
            if ckpt.suffix == ".asiker":
                self.model = PaniniLIDModel.from_asiker(ckpt, config=self.config, device=self.device)
            else:
                self.model = PaniniLIDModel.from_safetensors(ckpt, config=self.config, device=self.device)
            self._ort_session = None
        elif self.backend == "onnx":
            import onnxruntime as ort

            onnx_path = Path(weights_path) if weights_path else DEFAULT_ONNX_PATH
            providers = _onnx_providers_for_device(device)
            self._ort_session = ort.InferenceSession(str(onnx_path), providers=providers)
            self.model = None
        else:
            raise ValueError(f"Unsupported backend {backend!r}; choose 'torch' or 'onnx'.")

    def _infer_logits(self, mel_batch: torch.Tensor) -> torch.Tensor:
        if self.backend == "torch":
            assert self.model is not None
            with torch.inference_mode():
                return self.model(mel_batch.to(self.device)).cpu()
        assert self._ort_session is not None
        out = self._ort_session.run(["logits"], {"mel": mel_batch.numpy().astype(np.float32)})
        return torch.from_numpy(out[0])

    def _evaluate_reliability(self, top1_lang: str, top1_prob: float, top2_prob: float) -> bool:
        if top1_lang in self.config.unreliable_languages:
            return False
        return (top1_prob - top2_prob) >= self.config.reliability_margin

    def identify(
        self,
        audio: str | Path | np.ndarray,
        sample_rate: int | None = None,
        num_windows: int | None = None,
        top_k: int = 5,
    ) -> IdentificationResult:
        """Identify the spoken language of an audio file or waveform array."""
        if top_k < 1:
            raise ValueError(f"`top_k` must be >= 1, got {top_k}.")
        t0 = time.perf_counter()
        waveform = load_audio(audio, sample_rate=sample_rate, target_sr=self.config.sample_rate)
        windows = select_speech_windows(waveform, self.config, num_windows=num_windows)

        mels = compute_log_mel_batch(windows, self.mel_filters, self.config)
        logits = self._infer_logits(mels)
        probs = torch.softmax(logits, dim=-1).mean(dim=0)

        sorted_probs, sorted_indices = torch.sort(probs, descending=True)
        top1_idx = int(sorted_indices[0].item())
        top1_lang = self.languages[top1_idx]
        top1_prob = float(sorted_probs[0].item())
        top2_prob = float(sorted_probs[1].item()) if len(sorted_probs) > 1 else 0.0

        k = min(top_k, len(self.languages))
        candidates = [
            LanguagePrediction(
                language=self.languages[int(sorted_indices[i].item())],
                probability=float(sorted_probs[i].item()),
            )
            for i in range(k)
        ]

        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        return IdentificationResult(
            language=top1_lang,
            confidence=top1_prob,
            is_reliable=self._evaluate_reliability(top1_lang, top1_prob, top2_prob),
            candidates=candidates,
            windows_analyzed=len(windows),
            latency_ms=elapsed_ms,
        )


def load_model(
    weights_path: str | Path | None = None,
    backend: str = "torch",
    device: str = "cpu",
) -> PaniniLID:
    """Convenience factory to load Panini-LID for inference."""
    return PaniniLID(weights_path=weights_path, backend=backend, device=device)
