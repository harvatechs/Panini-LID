# panini_lid/audio.py
"""Audio loading, resampling, syllable-rate window selection, and log-mel frontend."""

from __future__ import annotations

import functools
import struct
from pathlib import Path

import numpy as np
import scipy.signal
import soundfile as sf
import torch

from panini_lid.config import DEFAULT_FILTERBANK_PATH, PaniniConfig


@functools.lru_cache(maxsize=4)
def _hann_window(n_fft: int) -> torch.Tensor:
    return torch.hann_window(n_fft, periodic=True, dtype=torch.float32)


def load_mel_filterbank(path: str | Path = DEFAULT_FILTERBANK_PATH) -> torch.Tensor:
    """Load the binary little-endian mel filterbank (`mel_filters.f32`) as `(80, 201)` float32."""
    raw = Path(path).read_bytes()
    if len(raw) < 8:
        raise ValueError(f"Corrupt mel filterbank file: {path}")
    n_mels, n_bins = struct.unpack("<II", raw[:8])
    expected_bytes = 8 + n_mels * n_bins * 4
    if len(raw) != expected_bytes:
        raise ValueError(
            f"Filterbank size mismatch in {path}: expected {expected_bytes} bytes, got {len(raw)}"
        )
    arr = np.frombuffer(raw[8:], dtype=np.float32).reshape(n_mels, n_bins).copy()
    return torch.from_numpy(arr)


def load_audio(
    source: str | Path | np.ndarray,
    sample_rate: int | None = None,
    target_sr: int = 16_000,
) -> np.ndarray:
    """Load audio from a file path or numpy array, downmix to mono, and resample to `target_sr`."""
    if isinstance(source, (str, Path)):
        waveform, src_sr = sf.read(str(source), dtype="float32", always_2d=False)
    else:
        waveform = np.asarray(source, dtype=np.float32)
        if sample_rate is None:
            raise ValueError("`sample_rate` is required when passing a raw audio array.")
        src_sr = int(sample_rate)

    if src_sr <= 0:
        raise ValueError(f"Sample rate must be positive, got {src_sr}.")

    if waveform.ndim > 1:
        waveform = waveform.mean(axis=-1)
    waveform = np.ascontiguousarray(waveform, dtype=np.float32)

    if waveform.size == 0 or float(np.max(np.abs(waveform))) == 0.0:
        raise ValueError("Input audio is empty or completely silent.")
    if not np.isfinite(waveform).all():
        raise ValueError("Input audio contains NaN or Inf values.")

    if src_sr != target_sr:
        gcd = int(np.gcd(src_sr, target_sr))
        up, down = target_sr // gcd, src_sr // gcd
        if up <= 1000 and down <= 1000:
            waveform = scipy.signal.resample_poly(waveform, up, down).astype(np.float32, copy=False)
        else:
            target_len = max(1, int(round(waveform.size * (target_sr / src_sr))))
            waveform = scipy.signal.resample(waveform, target_len).astype(np.float32, copy=False)

    return waveform


def _syllable_modulation_score(chunk: np.ndarray, sample_rate: int) -> float:
    """Score a window by its 3-6 Hz syllable-rate envelope modulation energy."""
    if chunk.size == 0:
        return 0.0
    frame_len = max(1, sample_rate // 100)  # 10 ms frames (100 Hz envelope)
    n_frames = chunk.size // frame_len
    if n_frames < 16:
        return float(np.sqrt(np.mean(chunk * chunk)))

    trimmed = chunk[: n_frames * frame_len].reshape(n_frames, frame_len)
    env = np.sqrt(np.mean(trimmed * trimmed, axis=1) + 1e-12)
    env = env - env.mean()

    freqs = np.fft.rfftfreq(n_frames, d=0.01)
    power = np.abs(np.fft.rfft(env)) ** 2
    speech_band = (freqs >= 3.0) & (freqs <= 6.0)
    return float(power[speech_band].sum())


def select_speech_windows(
    waveform: np.ndarray,
    config: PaniniConfig,
    num_windows: int | None = None,
) -> list[np.ndarray]:
    """Select up to `num_windows` 30s windows ranked by syllable-rate speech modulation."""
    k = config.recommended_windows if num_windows is None else int(num_windows)
    if k < 1:
        raise ValueError(f"`num_windows` must be >= 1, got {k}.")

    win_len = config.window_samples
    if waveform.size <= win_len:
        padded = np.zeros(win_len, dtype=np.float32)
        if waveform.size > 0:
            padded[: waveform.size] = waveform
        return [padded]

    max_start = waveform.size - win_len
    step = max(1, win_len // 2)
    starts = list(range(0, max_start + 1, step))
    if starts[-1] != max_start:
        starts.append(max_start)

    scored = [
        (_syllable_modulation_score(waveform[s : s + win_len], config.sample_rate), s)
        for s in starts
    ]
    scored.sort(key=lambda item: item[0], reverse=True)

    chosen_starts = sorted(s for _, s in scored[:k])
    return [np.ascontiguousarray(waveform[s : s + win_len], dtype=np.float32) for s in chosen_starts]


def compute_log_mel_batch(
    windows: list[np.ndarray],
    mel_filters: torch.Tensor,
    config: PaniniConfig,
) -> torch.Tensor:
    """Compute `(B, 80, 3000)` Whisper-compatible log-mel spectrograms for a list of 30s waveforms."""
    batch = torch.from_numpy(np.stack(windows, axis=0).astype(np.float32, copy=False))
    stft = torch.stft(
        batch,
        n_fft=config.n_fft,
        hop_length=config.hop_length,
        window=_hann_window(config.n_fft),
        return_complex=True,
    )
    magnitudes = stft[..., :-1].abs().pow(2)  # (B, 201, 3000)
    mel_spec = torch.einsum("mf,bft->bmt", mel_filters, magnitudes)
    log_spec = torch.clamp(mel_spec, min=config.clamp_min).log10()
    max_per_item = log_spec.amax(dim=(1, 2), keepdim=True)
    log_spec = torch.maximum(log_spec, max_per_item - config.floor_below_peak_db)
    return (log_spec + config.affine_add) / config.affine_divide


def compute_log_mel(
    waveform: np.ndarray,
    mel_filters: torch.Tensor,
    config: PaniniConfig,
) -> torch.Tensor:
    """Compute `(1, 80, 3000)` Whisper-compatible log-mel spectrogram for a 30s waveform."""
    return compute_log_mel_batch([waveform], mel_filters, config)
