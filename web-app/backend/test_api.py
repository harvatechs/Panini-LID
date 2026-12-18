# e:\_ARCHIVES\Panini-LID\Model\web-app\backend\test_api.py
"""End-to-end API tests for the Language Identifier Studio backend."""

from __future__ import annotations

import io
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import app  # noqa: E402


def _make_wav_bytes(duration_sec: float = 2.0, sr: int = 16_000) -> bytes:
    t = np.linspace(0, duration_sec, int(sr * duration_sec), endpoint=False, dtype=np.float32)
    # Speech-like modulated harmonic signal (4 Hz syllable envelope)
    envelope = 0.5 + 0.5 * np.sin(2 * np.pi * 4.0 * t)
    audio = 0.25 * envelope * (np.sin(2 * np.pi * 180.0 * t) + 0.5 * np.sin(2 * np.pi * 360.0 * t))
    buf = io.BytesIO()
    sf.write(buf, audio.astype(np.float32), sr, format="WAV")
    return buf.getvalue()


def test_health_and_meta() -> None:
    with TestClient(app) as client:
        r = client.get("/api/health")
        assert r.status_code == 200
        data = r.json()
        assert data["status"] == "ok"
        assert "torch" in data["loaded_backends"]

        m = client.get("/api/meta")
        assert m.status_code == 200
        meta = m.json()
        assert meta["language_count"] == 99
        assert len(meta["languages"]) == 99


def test_identify_single_and_batch() -> None:
    wav_bytes = _make_wav_bytes()
    with TestClient(app) as client:
        r = client.post(
            "/api/identify",
            files={"file": ("sample_test.wav", wav_bytes, "audio/wav")},
            data={"top_k": "5", "num_windows": "3", "backend": "torch"},
        )
        assert r.status_code == 200
        body = r.json()
        assert body["filename"] == "sample_test.wav"
        assert len(body["candidates"]) == 5
        assert len(body["waveform_peaks"]) == 120
        assert body["windows_analyzed"] >= 1
        assert body["latency_ms"] > 0

        b = client.post(
            "/api/identify/batch",
            files=[
                ("files", ("clip1.wav", wav_bytes, "audio/wav")),
                ("files", ("clip2.wav", wav_bytes, "audio/wav")),
            ],
            data={"top_k": "3", "num_windows": "2", "backend": "torch"},
        )
        assert b.status_code == 200
        batch_data = b.json()
        assert batch_data["processed"] == 2
        assert batch_data["failed"] == 0
