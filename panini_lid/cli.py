# panini_lid/cli.py
"""Command-line interface for Panini-LID."""

from __future__ import annotations

import argparse
import json
import sys
from dataclasses import asdict
from pathlib import Path

from panini_lid import __version__
from panini_lid.inference import PaniniLID


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="panini-lid",
        description="Panini-LID by Asimov Super Intelligence: Spoken Language Identification (99 languages).",
    )
    parser.add_argument("inputs", nargs="+", type=Path, help="Audio file(s) to classify.")
    parser.add_argument("--weights", type=Path, default=None, help="Custom weights path (.safetensors, .onnx, .asiker).")
    parser.add_argument("--backend", choices=["torch", "onnx"], default="torch", help="Inference backend.")
    parser.add_argument("--device", default="cpu", help="Compute device (e.g. cpu, cuda).")
    parser.add_argument("--windows", type=int, default=3, help="Max 30s speech windows per recording.")
    parser.add_argument("--top-k", type=int, default=5, help="Number of top candidates to return.")
    parser.add_argument("--json", action="store_true", help="Emit machine-readable JSON output.")
    parser.add_argument("--version", action="version", version=f"panini-lid {__version__}")
    args = parser.parse_args(argv)

    if args.windows < 1:
        parser.error("--windows must be >= 1")
    if args.top_k < 1:
        parser.error("--top-k must be >= 1")

    lid = PaniniLID(weights_path=args.weights, backend=args.backend, device=args.device)
    results = []
    had_error = False

    for audio_path in args.inputs:
        try:
            res = lid.identify(audio_path, num_windows=args.windows, top_k=args.top_k)
        except (OSError, ValueError, RuntimeError) as exc:
            had_error = True
            if args.json:
                results.append({"file": str(audio_path), "error": str(exc)})
            else:
                print(f"{audio_path}: ERROR: {exc}", file=sys.stderr)
            continue

        if args.json:
            payload = asdict(res)
            payload["file"] = str(audio_path)
            results.append(payload)
        else:
            status = "RELIABLE" if res.is_reliable else "UNRELIABLE"
            top_str = ", ".join(f"{c.language}:{c.probability:.3f}" for c in res.candidates)
            print(
                f"{audio_path.name}: {res.language} ({res.confidence:.4f}, {status}, "
                f"{res.windows_analyzed}w, {res.latency_ms:.1f}ms) [{top_str}]"
            )

    if args.json:
        print(json.dumps(results, indent=2))
    return 1 if had_error else 0


if __name__ == "__main__":
    raise SystemExit(main())
