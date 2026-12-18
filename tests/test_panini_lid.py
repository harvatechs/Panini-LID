# tests/test_panini_lid.py
"""Verification suite for Panini-LID by Asimov Super Intelligence."""

from __future__ import annotations

import json
import os
import struct
from pathlib import Path

import numpy as np
import pytest
import torch

from panini_lid import (
    PaniniConfig,
    PaniniLID,
    PaniniLIDModel,
    load_languages,
    load_meta,
)
from panini_lid.audio import load_mel_filterbank, select_speech_windows

MODEL_ROOT = Path(__file__).resolve().parent.parent


def test_metadata_and_languages_integrity() -> None:
    meta = load_meta()
    langs = load_languages()
    assert meta["model"] == "Panini-LID"
    assert meta["organization"] == "Asimov Super Intelligence"
    assert len(langs) == 99
    assert meta["languages"] == langs
    assert langs[0] == "af" and langs[-1] == "zu"
    assert "yue" in langs
    for dropped in ("ast", "kea", "oc", "umb"):
        assert dropped not in langs


def test_filterbank_binary_layout() -> None:
    raw = (MODEL_ROOT / "mel_filters.f32").read_bytes()
    n_mels, n_bins = struct.unpack("<II", raw[:8])
    assert (n_mels, n_bins) == (80, 201)
    assert len(raw) == 8 + 80 * 201 * 4
    fb = load_mel_filterbank()
    assert fb.shape == (80, 201)
    assert fb.dtype == torch.float32


def test_safetensors_matches_asiker_exactly() -> None:
    import hashlib

    asiker_path = MODEL_ROOT / "weights" / "panini_lid.asiker"
    raw = asiker_path.read_bytes()
    assert raw[:4] == b"ASIK"
    assert hashlib.sha256(raw[:-32]).digest() == raw[-32:]
    assert b"logits\npanini_lid" in raw[:2048]

    m_asiker = PaniniLIDModel.from_asiker(asiker_path)
    m_sf = PaniniLIDModel.from_safetensors(MODEL_ROOT / "weights" / "panini_lid.safetensors")

    rng = torch.Generator().manual_seed(42)
    mel = torch.randn(2, 80, 3000, generator=rng)
    with torch.inference_mode():
        diff = (m_asiker(mel) - m_sf(mel)).abs().max().item()
    assert diff == 0.0

    # Verify SHA-256 corruption detection
    corrupted = bytearray(raw)
    corrupted[100] ^= 0xFF
    bad_path = MODEL_ROOT / "tests" / "_tmp_corrupt.asiker"
    try:
        bad_path.write_bytes(bytes(corrupted))
        with pytest.raises(ValueError, match="SHA-256"):
            PaniniLIDModel.from_asiker(bad_path)
    finally:
        bad_path.unlink(missing_ok=True)


def test_onnx_parity_with_pytorch() -> None:
    import onnxruntime as ort

    m_sf = PaniniLIDModel.from_safetensors(MODEL_ROOT / "weights" / "panini_lid.safetensors")
    sess = ort.InferenceSession(
        str(MODEL_ROOT / "weights" / "panini_lid.onnx"),
        providers=["CPUExecutionProvider"],
    )
    rng = torch.Generator().manual_seed(7)
    mel = torch.randn(2, 80, 3000, generator=rng)
    with torch.inference_mode():
        pt_out = m_sf(mel).numpy()
    ort_out = sess.run(["logits"], {"mel": mel.numpy()})[0]
    assert np.max(np.abs(pt_out - ort_out)) < 1e-4


def test_reliability_rules_and_nordic_override() -> None:
    lid = PaniniLID()
    assert lid._evaluate_reliability("en", 0.90, 0.05) is True
    assert lid._evaluate_reliability("en", 0.55, 0.35) is False  # margin 0.20 < 0.25
    assert lid._evaluate_reliability("no", 0.99, 0.001) is False
    assert lid._evaluate_reliability("sv", 0.99, 0.001) is False
    assert lid._evaluate_reliability("da", 0.99, 0.001) is False


def test_window_selector_picks_speech_over_silence() -> None:
    cfg = PaniniConfig()
    sr = cfg.sample_rate
    # 70s audio: 30s silence, 30s 4Hz syllable-modulated tone, 10s silence
    t = np.arange(30 * sr, dtype=np.float32) / sr
    envelope = 0.5 * (1.0 + np.sin(2 * np.pi * 4.0 * t))
    speech_like = envelope * np.sin(2 * np.pi * 220.0 * t)
    audio = np.concatenate([np.zeros(30 * sr, dtype=np.float32), speech_like, np.zeros(10 * sr, dtype=np.float32)])
    windows = select_speech_windows(audio, cfg, num_windows=1)
    assert len(windows) == 1
    assert np.sqrt(np.mean(windows[0] ** 2)) > 0.1


def test_end_to_end_english_speech_classification() -> None:
    wav_path = Path(os.path.expandvars(r"%TEMP%\panini_test_zira.wav"))
    if not wav_path.exists():
        pytest.skip("Synthesized English test WAV not present")
    lid_pt = PaniniLID(backend="torch")
    lid_ox = PaniniLID(backend="onnx")
    res_pt = lid_pt.identify(wav_path)
    res_ox = lid_ox.identify(wav_path)
    assert res_pt.language == "en"
    assert res_pt.confidence > 0.99
    assert res_pt.is_reliable is True
    assert res_ox.language == "en"
    assert abs(res_pt.confidence - res_ox.confidence) < 1e-3


def test_input_validation_and_edge_cases() -> None:
    from panini_lid.audio import load_audio

    lid = PaniniLID()
    with pytest.raises(ValueError, match="empty or completely silent"):
        lid.identify(np.zeros(16000, dtype=np.float32), sample_rate=16000)
    with pytest.raises(ValueError, match="empty or completely silent"):
        lid.identify(np.array([], dtype=np.float32), sample_rate=16000)
    with pytest.raises(ValueError, match="NaN or Inf"):
        lid.identify(np.array([0.1, np.nan, 0.2], dtype=np.float32), sample_rate=16000)
    with pytest.raises(ValueError, match="Sample rate"):
        load_audio(np.ones(100, dtype=np.float32), sample_rate=0)
    with pytest.raises(ValueError, match="num_windows"):
        select_speech_windows(np.ones(16000, dtype=np.float32), PaniniConfig(), num_windows=0)
    # Coprime sample rate fallback (44101 Hz -> 16000 Hz)
    resampled = load_audio(np.ones(44101, dtype=np.float32), sample_rate=44101)
    assert resampled.shape == (16000,)


def test_cli_json_and_error_handling(capsys: pytest.CaptureFixture[str]) -> None:
    from panini_lid.cli import main

    wav_path = Path(os.path.expandvars(r"%TEMP%\panini_test_zira.wav"))
    if not wav_path.exists():
        pytest.skip("Synthesized English test WAV not present")
    rc = main(["--json", str(wav_path), "nonexistent_missing_file.wav"])
    assert rc == 1
    out = capsys.readouterr().out
    payload = json.loads(out)
    assert len(payload) == 2
    assert payload[0]["language"] == "en"
    assert "error" in payload[1]
