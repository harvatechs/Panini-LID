# Panini-LID Developer Guide

**Panini-LID** by **Asimov Super Intelligence** (`v1.0.0`)

For Mobile (Swift, Kotlin, Flutter), Web (TypeScript/WASM, Node.js), Systems (C/C++, Rust), Backend (Go, Java, C#), and Edge/Hardware integration examples, see [`docs/INTEGRATIONS.md`](INTEGRATIONS.md).

---

## 1. Installation

From the `Model/` directory:

```bash
pip install -e .
```

For ONNX Runtime inference:

```bash
pip install -e ".[onnx]"
```

---

## 2. Python API

### Basic Identification

```python
from panini_lid import PaniniLID

lid = PaniniLID()  # Loads weights/panini_lid.safetensors + mel_filters.f32
result = lid.identify("sample.wav")

print(result.language)          # e.g. "en"
print(result.confidence)        # e.g. 0.9997
print(result.is_reliable)       # e.g. True
print(result.windows_analyzed)  # 1..3
print(result.latency_ms)        # e.g. 42.1
for cand in result.candidates:
    print(cand.language, cand.probability)
```

### Raw NumPy Waveform Input (Any Sample Rate)

```python
import numpy as np
from panini_lid import PaniniLID

lid = PaniniLID()
samples = np.zeros(16000 * 10, dtype=np.float32)  # 10s mono float32
result = lid.identify(samples, sample_rate=16000)
```

### ONNX Runtime Backend

```python
from panini_lid import PaniniLID

lid = PaniniLID(backend="onnx")
result = lid.identify("sample.wav")
```

### Reliability-Based ASR Routing

```python
result = lid.identify("recording.wav")
if result.is_reliable:
    transcribe_with_monolingual_asr("recording.wav", language=result.language)
else:
    transcribe_with_multilingual_fallback("recording.wav")
```

---

## 3. Command-Line Interface

```bash
# Single or multiple files
panini-lid audio1.wav audio2.flac

# JSON output using ONNX Runtime
panini-lid --backend onnx --json audio1.wav
```

---

## 4. Tensor & Frontend Contract

If integrating Panini-LID's `weights/panini_lid.onnx` directly in C++, Rust, Swift, or WebAssembly:

1. Resample audio to **16,000 Hz mono float32**.
2. Pad or slice to **480,000 samples (30 s)**.
3. Compute STFT (`n_fft=400`, `hop_length=160`, periodic Hann window, centered, drop final frame -> `3000` frames).
4. Compute power `|STFT|^2` (`201 x 3000`) and multiply by `mel_filters.f32` (`80 x 201`) -> `80 x 3000`.
5. Apply `log10(clamp(x, 1e-10))`, floor at `max - 8.0`, and normalize `(x + 4.0) / 4.0`.
6. Pass `[batch, 80, 3000]` float32 tensor named `mel` to `panini_lid.onnx` to obtain `[batch, 99]` `logits`.
7. Apply `softmax` across `99` logits, average probabilities across up to 3 speech windows, and map indices using `languages.json`.
