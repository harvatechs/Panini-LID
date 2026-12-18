# Panini-LID Architecture & Byte-Level Metadata Specification

**Model:** Panini-LID (`v1.0.0`)
**Organization:** Asimov Super Intelligence
**Task:** Spoken Language Identification (`99` languages)

---

## 1. End-to-End Architecture

Panini-LID is a compact spoken language identification network derived from the `openai/whisper-tiny` acoustic encoder and fine-tuned with a bottleneck convolutional stem, 3-layer pre-norm Transformer encoder, energy-masked attentive statistics pooling, and a 2-layer GELU classification head.

```text
Audio Waveform (mono, 16 kHz, 30 s = 480,000 samples)
  │
  ├─► STFT (n_fft=400, hop_length=160, periodic Hann window, center=True, drop last frame -> 3000)
  ├─► Power Spectrum |STFT|^2  ──►  Mel Filterbank (80 x 201, mel_filters.f32)
  ├─► log10(clamp(mel, 1e-10)), floor(global_max - 8.0), (x + 4.0) / 4.0  ──►  [B, 80, 3000]
  │
  ├─► Conv1d(80 -> 384, k=3, s=1, p=1) + GELU                       ──►  [B, 384, 3000]
  ├─► Conv1d(384 -> 128, k=3, s=2, p=1)                             ──►  [B, 128, 1500]
  ├─► Transpose -> [B, 1500, 128] -> Linear(128 -> 384) + GELU + PosEmb ──► [B, 1500, 384]
  ├─► 3x Pre-Norm Transformer Blocks (d=384, h=6, d_ff=1536, eps=1e-5, scale=0.125)
  ├─► Final LayerNorm(384, eps=1e-5)                                ──►  [B, 1500, 384]
  │
  ├─► Active-Frame Energy Mask (normalized log-mel bin range > 0.01, stride-2 max-pool; all-ones fallback if silent) ──► [B, 1500, 1]
  ├─► Attentive Stats Pooling:
  │     Linear(384->128) + Tanh + Linear(128->384) + Mask(-10000) + Softmax(dim=1)
  │     Concat[weighted_mean, sqrt(clamp(weighted_var, 1e-6))]      ──►  [B, 768]
  │
  └─► Linear(768 -> 128) + GELU + Linear(128 -> 99)                 ──►  [B, 99] logits
```

For multi-window recordings (> 30 s), `panini_lid` slices candidate 30 s windows at 15 s stride, ranks them by 3–6 Hz amplitude-modulation energy, averages softmax probabilities across up to 3 windows, and sets `is_reliable = False` when `(top1_prob - top2_prob) < 0.25` or `top1_lang in {"no", "sv", "da"}`.

---

## 2. Byte-Level Binary Metadata & Weight Artifacts

### 2.1 `mel_filters.f32` (`64,328` bytes)
- **Bytes `0..3` (`uint32 LE`):** `80` (`n_mels`)
- **Bytes `4..7` (`uint32 LE`):** `201` (`n_bins = n_fft // 2 + 1 = 400 // 2 + 1`)
- **Bytes `8..64327` (`float32 LE`):** `80 * 201 = 16,080` float32 values (`64,320` bytes), row-major (`mel-major`), Slaney-normalized (`sum = 1.9990242`, `min = 0.0`, `max = 0.025880685`).

### 2.2 `languages.json` (`628` bytes)
- UTF-8 JSON array of **99** ISO 639-1 / ISO 639-3 language codes in exact output logit order (`"af"` at index `0` through `"zu"` at index `98`), including `"yue"` (Cantonese) at index `96`.

### 2.3 Asimov Kernel Archive (`weights/panini_lid.asiker`, `13,991,264` bytes)
Byte-level specification of the `.asiker` kernel archive:
- **Header (`24` bytes):**
  - `0..3`: Magic `b"ASIK"`
  - `4..7`: Format version `4` (`uint32 LE`, validated by `PaniniLIDModel.from_asiker`)
  - `8..11`: Metadata count `5` (`uint32 LE`)
  - `12..15`: Kernel table parameter `64` (`uint32 LE`, reserved tensor-slot alignment count)
  - `16..23`: Total directory entries `65` (`uint64 LE`: `5` metadata + `60` graph/weight entries)
- **Directory Table:** Each entry is `[uint16 name_len][utf8 name][uint64 offset][uint64 byte_len]`. All data blobs are 64-byte aligned.
- **Metadata Blobs:**
  - `shape` (`56` bytes, `14 x uint32`): `(3, 384, 6, 1536, 0, 0, 0, 1, 15, 14, 1, 1, 0, 1500)` (`3` layers, `384` dim, `6` heads, `1536` FFN, `1500` frames; remaining integers are kernel-internal graph flags/indices).
  - `params` (`8` bytes, `2 x float32`): `(1e-5, 0.125)` (LayerNorm epsilon and attention scale `1 / sqrt(64)`).
  - `names`: `b"logits\npanini_lid"`
  - `layers.precision` (`12` bytes, `3 x uint32`): `(1, 1, 1)` (FP16 weights per layer).
  - `layers.rope` (`12` bytes, `3 x uint32`): `(0, 0, 0)` (no RoPE; sinusoidal `op4.c` used).
- **Computation Graph (`ops`, `1,344` bytes = `14 x 96` bytes):**
  - `op0` (`opcode 27`): Conv `(1, 80, 3000)` -> `(384, 1, 3000)`, `op0.w` stored as `(384, 80, 3)` `(C_out, C_in, kW)` FP16, `op0.b` FP32.
  - `op1` (`opcode 27`): Conv `(384, 1, 3000)` -> `(128, 1, 1500)`, `op1.w` stored as `(128, 3, 384)` `(C_out, kW, C_in)` FP16 (permuted to `(128, 384, 3)` on load), `op1.b` FP32.
  - `op2` + `op3` (`opcodes 1, 9`): Channel-wise Linear `128 -> 384` + GELU and Transpose `(384, 1500) -> (1500, 384)` (equivalent to `Transpose -> Linear(128 -> 384)` in PyTorch).
  - `op4` + `op5` (`opcodes 17, 16`): Add `op4.c` (`(1500, 384)` FP32 sinusoidal embedding; differs from FP64 `sinusoids(1500, 384)` by at most `9.65e-5` due to FP32 `exp` rounding).
  - `op6` (`opcode 6`): 3 Transformer blocks (`l0..l2`, `qkv.w` / `o.w` / `up.w` / `down.w` FP16, biases & `norm1`/`norm2` FP32).
  - `op7` (`opcode 7`): Final LayerNorm (`op7.scales`, `op7.b` FP32).
  - `op8` (`opcode 28`): Active-frame energy mask (`op8.c = (2.0, 0.01)`).
  - `op9`..`op11` (`opcodes 1, 1, 29`): Attentive statistics pooling (`op11.c = (-10000.0, 1e-6)`).
  - `op12`..`op13` (`opcodes 1, 1`): Classifier MLP `768 -> 128 -> 99`.
- **Trailing Integrity Footer (`32` bytes):**
  - `sha256` (`raw[-32:]`): SHA-256 digest of `raw[:-32]`, verified at load time by `PaniniLIDModel.from_asiker`.

### 2.4 Safetensors & ONNX Artifacts
- **`weights/panini_lid.safetensors` (`13,992,148` bytes):** FP16 weights + FP32 norms/biases/positional embeddings; `0.0` max abs diff vs `weights/panini_lid.asiker`.
- **`weights/panini_lid.onnx` (`25,632,937` bytes):** Self-contained opset-17 FP32 graph (`mel [B, 80, 3000] -> logits [B, 99]`); `< 1e-4` max abs diff vs PyTorch.
