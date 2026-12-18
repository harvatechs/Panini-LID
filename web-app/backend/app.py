# e:\_ARCHIVES\Panini-LID\Model\web-app\backend\app.py
"""Production FastAPI backend for the white-labeled Spoken Language Identifier."""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

import numpy as np
import soundfile as sf
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

BACKEND_DIR = Path(__file__).resolve().parent
WEB_APP_DIR = BACKEND_DIR.parent
MODEL_ROOT = WEB_APP_DIR.parent
FRONTEND_DIST = WEB_APP_DIR / "frontend" / "dist"
BRAND_CONFIG_PATH = WEB_APP_DIR / "brand.config.json"
META_PATH = MODEL_ROOT / "panini_meta.json"

if str(MODEL_ROOT) not in sys.path:
    sys.path.insert(0, str(MODEL_ROOT))

from panini_lid.audio import load_audio  # noqa: E402
from panini_lid.inference import PaniniLID  # noqa: E402

try:
    from backend.languages_catalog import get_language_info
except ImportError:
    from languages_catalog import get_language_info


DEFAULT_BRAND_CONFIG: dict[str, Any] = {
    "appName": "Panini Studio",
    "subtitle": "Spoken Language Identification",
    "orgName": "Asimov Super Intelligence",
    "seedColor": "#4F46E5",
    "darkMode": False,
    "logoDataUrl": None,
    "showReliabilityWarnings": True,
    "defaultTopK": 5,
    "defaultNumWindows": 3,
    "defaultBackend": "torch",
}


class BrandConfig(BaseModel):
    appName: str = Field(min_length=1, max_length=60)
    subtitle: str = Field(min_length=1, max_length=100)
    orgName: str = Field(min_length=1, max_length=60)
    seedColor: str = Field(pattern=r"^#[0-9A-Fa-f]{6}$")
    darkMode: bool = False
    logoDataUrl: str | None = None
    showReliabilityWarnings: bool = True
    defaultTopK: int = Field(default=5, ge=1, le=20)
    defaultNumWindows: int = Field(default=3, ge=1, le=10)
    defaultBackend: str = Field(default="torch", pattern=r"^(torch|onnx)$")


class EngineManager:
    """Lazy-cached model manager supporting PyTorch and ONNX backends."""

    def __init__(self) -> None:
        self._engines: dict[str, PaniniLID] = {}

    def get(self, backend: str = "torch") -> PaniniLID:
        key = backend.lower()
        if key not in ("torch", "onnx"):
            raise HTTPException(status_code=400, detail=f"Unsupported backend: {backend}")
        if key not in self._engines:
            try:
                self._engines[key] = PaniniLID(backend=key, device="cpu")
            except ImportError as exc:
                raise HTTPException(
                    status_code=400,
                    detail=f"Backend '{key}' dependencies are not installed: {exc}",
                ) from exc
            except Exception as exc:
                raise HTTPException(
                    status_code=500,
                    detail=f"Failed to initialize '{key}' backend: {exc}",
                ) from exc
        return self._engines[key]

    def loaded_backends(self) -> list[str]:
        return list(self._engines.keys())


engines = EngineManager()


def _load_brand_config() -> dict[str, Any]:
    if BRAND_CONFIG_PATH.exists():
        try:
            data = json.loads(BRAND_CONFIG_PATH.read_text(encoding="utf-8"))
            return {**DEFAULT_BRAND_CONFIG, **data}
        except Exception:
            return dict(DEFAULT_BRAND_CONFIG)
    return dict(DEFAULT_BRAND_CONFIG)


def _save_brand_config(cfg: dict[str, Any]) -> None:
    BRAND_CONFIG_PATH.write_text(json.dumps(cfg, indent=2) + "\n", encoding="utf-8")


def _compute_waveform_peaks(waveform: np.ndarray, num_bins: int = 120) -> list[float]:
    if waveform.size == 0:
        return [0.0] * num_bins
    if waveform.size < num_bins:
        vals = np.abs(waveform)
        peak = float(np.max(vals)) or 1.0
        padded = np.zeros(num_bins, dtype=np.float32)
        padded[: vals.size] = vals / peak
        return [round(float(v), 4) for v in padded]

    chunk_size = waveform.size // num_bins
    trimmed = waveform[: chunk_size * num_bins].reshape(num_bins, chunk_size)
    rms = np.sqrt(np.mean(trimmed * trimmed, axis=1))
    peak = float(np.max(rms)) or 1.0
    normalized = np.clip(rms / peak, 0.0, 1.0)
    return [round(float(v), 4) for v in normalized]


def _decode_audio_bytes(raw_bytes: bytes, filename: str) -> tuple[np.ndarray, int]:
    """Decode uploaded audio bytes to mono float32 16kHz waveform and return original SR."""
    suffix = Path(filename or "audio.wav").suffix.lower() or ".wav"
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp_in:
        tmp_in.write(raw_bytes)
        tmp_in_path = Path(tmp_in.name)

    tmp_wav_path: Path | None = None
    try:
        try:
            info = sf.info(str(tmp_in_path))
            orig_sr = int(info.samplerate)
            waveform = load_audio(tmp_in_path, target_sr=16_000)
            return waveform, orig_sr
        except Exception:
            ffmpeg_bin = shutil.which("ffmpeg")
            if not ffmpeg_bin:
                raise HTTPException(
                    status_code=400,
                    detail=f"Unsupported audio format '{suffix}' and ffmpeg is unavailable.",
                )
            with tempfile.NamedTemporaryFile(delete=False, suffix=".wav") as tmp_wav:
                tmp_wav_path = Path(tmp_wav.name)
            proc = subprocess.run(
                [
                    ffmpeg_bin,
                    "-y",
                    "-i",
                    str(tmp_in_path),
                    "-vn",
                    "-ar",
                    "16000",
                    "-ac",
                    "1",
                    "-f",
                    "wav",
                    str(tmp_wav_path),
                ],
                capture_output=True,
                text=True,
                timeout=30,
            )
            if proc.returncode != 0:
                raise HTTPException(
                    status_code=400,
                    detail=f"Could not decode audio '{filename}': invalid or empty media stream.",
                )
            waveform = load_audio(tmp_wav_path, target_sr=16_000)
            return waveform, 16_000
    finally:
        tmp_in_path.unlink(missing_ok=True)
        if tmp_wav_path is not None:
            tmp_wav_path.unlink(missing_ok=True)


def _run_identification(
    raw_bytes: bytes,
    filename: str,
    top_k: int,
    num_windows: int,
    backend: str,
) -> dict[str, Any]:
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded audio file is empty.")

    try:
        waveform, orig_sr = _decode_audio_bytes(raw_bytes, filename)
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    engine = engines.get(backend)
    result = engine.identify(
        waveform,
        sample_rate=16_000,
        num_windows=num_windows,
        top_k=top_k,
    )

    top1_prob = result.candidates[0].probability if result.candidates else result.confidence
    top2_prob = result.candidates[1].probability if len(result.candidates) > 1 else 0.0
    margin = max(0.0, top1_prob - top2_prob)

    unreliable_langs = set(engine.config.unreliable_languages)
    if result.language in unreliable_langs:
        reliability_reason = (
            f"'{result.language}' is in the high-confusion Nordic cluster (no / sv / da)."
        )
    elif not result.is_reliable:
        reliability_reason = (
            f"Top-2 margin ({margin * 100:.1f}%) is below the {engine.config.reliability_margin * 100:.0f}% threshold."
        )
    else:
        reliability_reason = None

    lang_info = get_language_info(result.language)
    candidates = [
        {
            **get_language_info(c.language),
            "probability": round(c.probability, 6),
        }
        for c in result.candidates
    ]

    return {
        "id": str(uuid.uuid4())[:8],
        "filename": filename or "recording.webm",
        "duration_sec": round(float(waveform.size) / 16_000.0, 2),
        "original_sample_rate": orig_sr,
        "language": result.language,
        "language_name": lang_info["name"],
        "native_name": lang_info["native"],
        "language_family": lang_info["family"],
        "confidence": round(result.confidence, 6),
        "margin": round(margin, 6),
        "is_reliable": result.is_reliable,
        "reliability_reason": reliability_reason,
        "candidates": candidates,
        "windows_analyzed": result.windows_analyzed,
        "latency_ms": round(result.latency_ms, 2),
        "backend": backend.lower(),
        "waveform_peaks": _compute_waveform_peaks(waveform),
    }


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Preload default torch engine on startup for instant first inference
    engines.get("torch")
    yield


app = FastAPI(
    title="Language Identifier Studio API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict[str, Any]:
    onnx_available = False
    try:
        import onnxruntime  # noqa: F401

        onnx_available = True
    except ImportError:
        pass

    return {
        "status": "ok",
        "loaded_backends": engines.loaded_backends(),
        "onnx_available": onnx_available,
        "ffmpeg_available": shutil.which("ffmpeg") is not None,
        "model_root": str(MODEL_ROOT),
    }


@app.get("/api/meta")
def meta() -> dict[str, Any]:
    raw_meta = json.loads(META_PATH.read_text(encoding="utf-8"))
    unreliable = set(raw_meta.get("reliability", {}).get("always_unreliable_languages", []))
    languages = [
        {
            **get_language_info(code),
            "always_unreliable": code in unreliable,
        }
        for code in raw_meta.get("languages", [])
    ]
    return {
        "model": raw_meta.get("model", "Panini-LID"),
        "version": raw_meta.get("version", "1.0.0"),
        "task": raw_meta.get("task", "spoken-language-identification"),
        "audio": raw_meta.get("audio", {}),
        "architecture": raw_meta.get("architecture", {}),
        "reliability": raw_meta.get("reliability", {}),
        "language_count": len(languages),
        "languages": languages,
    }


@app.get("/api/brand")
def get_brand() -> dict[str, Any]:
    return _load_brand_config()


@app.post("/api/brand")
def update_brand(config: BrandConfig) -> dict[str, Any]:
    payload = config.model_dump()
    _save_brand_config(payload)
    return payload


@app.post("/api/identify")
async def identify_single(
    file: UploadFile = File(...),
    top_k: int = Form(5),
    num_windows: int = Form(3),
    backend: str = Form("torch"),
) -> dict[str, Any]:
    if not (1 <= top_k <= 20):
        raise HTTPException(status_code=400, detail="top_k must be between 1 and 20.")
    if not (1 <= num_windows <= 10):
        raise HTTPException(status_code=400, detail="num_windows must be between 1 and 10.")

    raw_bytes = await file.read()
    return _run_identification(
        raw_bytes=raw_bytes,
        filename=file.filename or "audio.wav",
        top_k=top_k,
        num_windows=num_windows,
        backend=backend,
    )


@app.post("/api/identify/batch")
async def identify_batch(
    files: list[UploadFile] = File(...),
    top_k: int = Form(5),
    num_windows: int = Form(3),
    backend: str = Form("torch"),
) -> dict[str, Any]:
    if not files:
        raise HTTPException(status_code=400, detail="No audio files provided.")
    if len(files) > 25:
        raise HTTPException(status_code=400, detail="Maximum 25 files per batch.")

    results: list[dict[str, Any]] = []
    errors: list[dict[str, str]] = []
    for f in files:
        raw_bytes = await f.read()
        try:
            res = _run_identification(
                raw_bytes=raw_bytes,
                filename=f.filename or "audio.wav",
                top_k=top_k,
                num_windows=num_windows,
                backend=backend,
            )
            results.append(res)
        except HTTPException as exc:
            errors.append({"filename": f.filename or "unknown", "error": str(exc.detail)})

    return {
        "processed": len(results),
        "failed": len(errors),
        "results": results,
        "errors": errors,
    }


if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.exists() and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"))


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", "8000"))
    uvicorn.run(app, host="127.0.0.1", port=port)
