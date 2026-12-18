# Security Policy: Panini-LID

**Asimov Super Intelligence**

## Supported Versions

| Version | Supported |
| --- | --- |
| `1.0.x` | Yes |

## Integrity & Binary Verification

- **`weights/panini_lid.asiker`**: Verified on load via `b"ASIK"` magic, version `4`, bounds checks, and trailing 32-byte `SHA-256` digest in `PaniniLIDModel.from_asiker()`.
- **`weights/panini_lid.safetensors`**: Loaded via `safetensors` (no arbitrary code execution / no `pickle`).
- **`weights/panini_lid.onnx`**: Standard ONNX opset 17 graph validated via `onnx.checker.check_model`.

## Reporting a Vulnerability

If you discover a security issue (such as a parser crash, buffer/bounds issue, or supply-chain concern), please report it privately to the maintainers before public disclosure and include reproduction steps and affected file paths.
