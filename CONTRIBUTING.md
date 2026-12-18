# Contributing to Panini-LID

Thank you for contributing to **Panini-LID** by **Asimov Super Intelligence**. This project is open-sourced under the **Apache License 2.0** (`LICENSE`).

---

## Development Setup

```bash
git clone <repo-url>
cd Model
python -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
pip install -e ".[dev]"
pytest
```

All 9 tests in `tests/test_panini_lid.py` must pass before opening a pull request.

---

## Code & Documentation Standards

- **Python:** Target Python `>= 3.10`, use type annotations (`from __future__ import annotations`), and keep audio/model helpers modular and single-purpose.
- **Weight & Format Parity:** Any change to `panini_lid/audio.py` or `panini_lid/model.py` must preserve numerical parity across `weights/panini_lid.safetensors`, `weights/panini_lid.asiker`, and `weights/panini_lid.onnx` (`max_abs_diff < 1e-4` for ONNX, `0.0` for ASIKER vs. Safetensors).
- **Documentation:** Keep `README.md`, `panini_meta.json`, `docs/ARCHITECTURE.md`, and `docs/INTEGRATIONS.md` synchronized with any API or schema changes.
- **License Compatibility:** Contributions must be original work or compatible with the Apache License 2.0. By submitting a pull request, you agree to license your contribution under the Apache License 2.0.

---

## Pull Request Checklist

1. Create a focused branch (`feat/...`, `fix/...`, `docs/...`).
2. Add or update unit tests in `tests/test_panini_lid.py`.
3. Run `pytest -vv` and confirm zero failures.
4. Update relevant documentation or integration examples if public interfaces changed.
5. Open a pull request describing the motivation, changes, and verification steps.
