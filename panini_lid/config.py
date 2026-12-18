# panini_lid/config.py
"""Configuration, language table, and reliability constants for Panini-LID."""

from __future__ import annotations

import json
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

PACKAGE_ROOT = Path(__file__).resolve().parent.parent
_SHARED_ROOT = Path(sys.prefix) / "share" / "panini_lid"


def _resolve_asset(rel_path: str) -> Path:
    meipass = getattr(sys, "_MEIPASS", None)
    if meipass is not None:
        bundled = Path(meipass) / rel_path
        if bundled.exists():
            return bundled
    local = PACKAGE_ROOT / rel_path
    if local.exists():
        return local
    return _SHARED_ROOT / rel_path


DEFAULT_META_PATH = _resolve_asset("panini_meta.json")
DEFAULT_LANGUAGES_PATH = _resolve_asset("languages.json")
DEFAULT_FILTERBANK_PATH = _resolve_asset("mel_filters.f32")
DEFAULT_SAFETENSORS_PATH = _resolve_asset("weights/panini_lid.safetensors")
DEFAULT_ONNX_PATH = _resolve_asset("weights/panini_lid.onnx")
DEFAULT_ASIKER_PATH = _resolve_asset("weights/panini_lid.asiker")

RELIABILITY_MARGIN: float = 0.25
UNRELIABLE_LANGUAGES: frozenset[str] = frozenset({"no", "sv", "da"})


@dataclass(frozen=True)
class PaniniConfig:
    """Immutable geometry and runtime configuration for Panini-LID."""

    sample_rate: int = 16_000
    window_seconds: int = 30
    recommended_windows: int = 3
    n_fft: int = 400
    hop_length: int = 160
    n_mels: int = 80
    frames: int = 3000
    clamp_min: float = 1e-10
    floor_below_peak_db: float = 8.0
    affine_add: float = 4.0
    affine_divide: float = 4.0
    d_model: int = 384
    n_heads: int = 6
    n_layers: int = 3
    d_ff: int = 1536
    conv2_bottleneck: int = 128
    seq_len: int = 1500
    norm_eps: float = 1e-5
    attn_scale: float = 0.125
    pool_bottleneck: int = 128
    mask_threshold: float = 0.01
    mask_fill: float = -10000.0
    var_clamp_min: float = 1e-6
    classifier_hidden: int = 128
    num_classes: int = 99
    reliability_margin: float = RELIABILITY_MARGIN
    unreliable_languages: frozenset[str] = field(default=UNRELIABLE_LANGUAGES)

    @property
    def window_samples(self) -> int:
        return self.sample_rate * self.window_seconds


def load_meta(path: str | Path = DEFAULT_META_PATH) -> dict[str, Any]:
    """Load `panini_meta.json` from disk."""
    return json.loads(Path(path).read_text(encoding="utf-8"))


def load_languages(path: str | Path = DEFAULT_LANGUAGES_PATH) -> list[str]:
    """Load the ordered 103-language code list from `languages.json`."""
    langs = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(langs, list) or not all(isinstance(x, str) for x in langs):
        raise ValueError(f"Invalid language table in {path}")
    return langs
