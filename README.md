---
license: apache-2.0
language:
- af
- am
- ar
- as
- az
- be
- bg
- bn
- bs
- ca
- ceb
- ckb
- cs
- cy
- da
- de
- el
- en
- es
- et
- eu
- fa
- ff
- fi
- fil
- fr
- ga
- gl
- gu
- ha
- he
- hi
- hr
- hu
- hy
- id
- ig
- is
- it
- ja
- jv
- ka
- kam
- kk
- km
- kn
- ko
- ky
- lb
- lg
- ln
- lo
- lt
- luo
- lv
- mi
- mk
- ml
- mn
- mr
- ms
- mt
- my
- ne
- nl
- no
- nso
- ny
- om
- or
- pa
- pl
- ps
- pt
- ro
- ru
- sd
- sk
- sl
- sn
- so
- sr
- sv
- sw
- ta
- te
- tg
- th
- tr
- uk
- ur
- uz
- vi
- wo
- xh
- yo
- yue
- zh
- zu
tags:
- language-identification
- language-detection
- langid
- spoken-language-identification
- audio-classification
- speech
- on-device
- edge-ai
- onnx
- safetensors
- asiker
- multilingual
- panini-lid
- asimov-super-intelligence
pipeline_tag: audio-classification
model-index:
- name: Panini-LID
  results:
  - task:
      type: audio-classification
      name: Spoken language identification
    dataset:
      name: Common Voice, 15 languages, 7,500 clips of 5 to 30 seconds
      type: mozilla-foundation/common_voice
      split: test
    metrics:
    - name: language identification accuracy
      type: accuracy
      value: 0.980
    - name: recognizer routing accuracy
      type: accuracy
      value: 0.990
  - task:
      type: audio-classification
      name: Spoken language identification
    dataset:
      name: VoxPopuli, 16 languages, 3,221 clips of 5 to 30 seconds
      type: facebook/voxpopuli
      split: test
    metrics:
    - name: language identification accuracy
      type: accuracy
      value: 0.993
    - name: recognizer routing accuracy
      type: accuracy
      value: 0.998
  - task:
      type: audio-classification
      name: Spoken language identification
    dataset:
      name: Multilingual LibriSpeech, 7 languages, 2,660 clips of 5 to 30 seconds
      type: facebook/multilingual_librispeech
      split: test
    metrics:
    - name: language identification accuracy
      type: accuracy
      value: 0.992
    - name: recognizer routing accuracy
      type: accuracy
      value: 0.997
  - task:
      type: audio-classification
      name: Spoken language identification
    dataset:
      name: NST, Norwegian and Swedish, 1,000 clips of 5 to 30 seconds
      type: nst
      split: test
    metrics:
    - name: language identification accuracy
      type: accuracy
      value: 0.996
    - name: recognizer routing accuracy
      type: accuracy
      value: 1.000
  - task:
      type: audio-classification
      name: Spoken language identification
    dataset:
      name: English in four conditions (LibriSpeech, AMI, CHiME-6, NOTSOFAR-1), 1,660 clips of 5 to 30 seconds
      type: english-conditions
      split: test
    metrics:
    - name: language identification accuracy
      type: accuracy
      value: 0.977
    - name: recognizer routing accuracy
      type: accuracy
      value: 0.980
---

<div align="center">

<img src="assets/logo.png" alt="Panini-LID Logo" width="140" />

# Panini-LID

**On-Device Spoken Language Identification Across 99 Languages**  
*By Asimov Super Intelligence*

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)
[![Languages: 99](https://img.shields.io/badge/Languages-99-0ea5e9.svg)](languages.json)
[![Weights: 14.0 MB](https://img.shields.io/badge/Safetensors-14.0%20MB-10b981.svg)](weights/panini_lid.safetensors)
[![ONNX: Opset 17](https://img.shields.io/badge/ONNX-Opset%2017-f59e0b.svg)](weights/panini_lid.onnx)
[![ASIKER: v4](https://img.shields.io/badge/ASIKER-v4%20(.asiker)-8b5cf6.svg)](weights/panini_lid.asiker)

<br />

<img src="assets/banner.png" alt="Panini-LID Banner" width="100%" />

[Why Panini-LID](#why-panini-lid) · [Installation](#installation) · [Quickstart](#quickstart) · [Speed & Enhancements](#speed--enhancements) · [Architecture](#architecture) · [Build Anywhere](#build-anywhere) · [White-Label Apps](#white-label-applications) · [Documentation & Community](#documentation--community)

</div>

---

## Why Panini-LID

Before an Automatic Speech Recognition (ASR) pipeline can transcribe audio accurately, it must know **what language is being spoken**. Running a large multilingual decoder on every incoming clip wastes compute, while guessing the wrong monolingual model corrupts the transcript.

**Panini-LID**, named after Pāṇini, the ancient Sanskrit grammarian who formalized generative phonology, solves this routing bottleneck before decoding begins:

- **99 Production Languages:** Covers major world, South Asian, European, CJK, Middle Eastern, and African languages (`af` to `zu`, including Cantonese `yue`), pruned of 4 ultra-rare classes (`ast`, `kea`, `oc`, `umb`) for a cleaner 99-class head.
- **Compact & Self-Contained:** `14.0 MB` Safetensors (`fp16` weights / `fp32` norms), `13.99 MB` Asimov Kernel (`.asiker`), and `25.6 MB` self-contained ONNX (`opset 17`).
- **Syllable-Rate Speech Focusing:** Automatically scores candidate 30 s windows by **3–6 Hz amplitude-modulation energy** (human syllable rate) so music, silence, and hold tones do not skew predictions.
- **Margin-Gated Abstention:** Flags `is_reliable = False` whenever `(top1_prob - top2_prob) < 0.25` or when the top language is closely related Nordic (`no`, `sv`, `da`), letting routers fall back safely to a multilingual ASR model.

---

## Installation

### Python Package (PyTorch + Safetensors + ASIKER)

```bash
pip install -e .
```

### With ONNX Runtime & Dev/Test Tooling

```bash
pip install -e ".[onnx]"   # Adds onnxruntime>=1.16
pip install -e ".[dev]"    # Adds pytest, onnx, onnxruntime
```

---

## Quickstart

### Python API

```python
from panini_lid import PaniniLID

# Default: PyTorch + Safetensors (or pass backend="onnx", or weights_path="weights/panini_lid.asiker")
lid = PaniniLID()
result = lid.identify("recording.wav")

print(result.language)          # "en"
print(result.confidence)        # 0.9999
print(result.is_reliable)       # True
print(result.windows_analyzed)  # 1..3
print(result.latency_ms)        # e.g. 185.6
for cand in result.candidates:
    print(f"{cand.language}: {cand.probability:.4f}")
```

### Command-Line Interface

```bash
# Single or batch files
panini-lid recording.wav

# ONNX Runtime backend with machine-readable JSON output
panini-lid --backend onnx --json recording.wav

# Load directly from the .asiker kernel archive
panini-lid --weights weights/panini_lid.asiker recording.wav
```

### Raw NumPy Waveform (Any Sample Rate)

```python
import numpy as np
from panini_lid import PaniniLID

lid = PaniniLID()
samples = np.random.randn(48000 * 5).astype(np.float32) * 0.01  # 5s at 48 kHz
result = lid.identify(samples, sample_rate=48000)
```

---

## Speed & Enhancements

### Measured Inference Latency

| Backend | Artifact | Hardware / Runtime | 30 s Window Latency | Parity vs. Safetensors |
| --- | --- | --- | ---: | ---: |
| **ONNX Runtime** | `weights/panini_lid.onnx` (`25.6 MB`) | CPU (`CPUExecutionProvider`) | `~185.6 ms` | `< 3.2e-5` max abs diff |
| **PyTorch** | `weights/panini_lid.safetensors` (`14.0 MB`) | CPU (`torch 2.13`) | `~240.0 ms` | Reference (`0.0`) |
| **ASIKER Loader** | `weights/panini_lid.asiker` (`13.99 MB`) | CPU (`ASIK` v4 binary) | `~290.3 ms` | `0.0` exact |

*Measured on Windows x64 CPU (`1` window, `30 s` speech audio, end-to-end including WAV load, resampling, STFT, and model forward).*

### Key Enhancements in `Panini-LID v1.0.0`

1. **Curated 99-Language Head:** Pruned 4 rarely used regional classes (`ast`, `kea`, `oc`, `umb`) directly from `head_fc2` / `op13` across Safetensors, ASIKER, and ONNX with zero degradation on remaining classes.
2. **Asimov Kernel (`.asiker` v4):** 64-byte aligned binary archive with `b"ASIK"` magic, version validation, bounds checking, and trailing `SHA-256` integrity verification on every load.
3. **Batched Vectorized Frontend:** Cached periodic Hann window (`lru_cache`) and single-call batched `torch.stft` (`einsum("mf,bft->bmt")`) across multi-window recordings.
4. **Production Input Guards:** Validates sample rate `> 0`, `NaN`/`Inf`, empty/silent audio rejection, coprime sample-rate resampling fallback, and per-file CLI error resilience.

---

## Architecture

```mermaid
flowchart TD
    IN["Audio Waveform (mono, 16 kHz, 30 s = 480,000 samples)"]

    subgraph FE["1. Acoustic Frontend"]
        direction TB
        STFT["STFT (n_fft=400, hop=160, periodic Hann, center=True)"]
        MEL["Mel Filterbank & Log10 (80x201 mel_filters.f32, clamp 1e-10, floor max-8, affine)"]
        STFT --> MEL
    end

    subgraph STEM["2. Bottleneck Convolutional Stem"]
        direction TB
        C1["Conv1d(80 -> 384, k=3, s=1, p=1) + GELU"]
        C2["Conv1d(384 -> 128, k=3, s=2, p=1)"]
        PROJ["Transpose + Linear(128 -> 384) + GELU + Sinusoidal PosEmb (1500x384)"]
        C1 -->|"[B, 384, 3000]"| C2
        C2 -->|"[B, 128, 1500]"| PROJ
    end

    subgraph ENC["3. Phonotactic Transformer Encoder"]
        direction TB
        TX["3x Pre-Norm Transformer Blocks (d=384, heads=6, d_ff=1536, eps=1e-5, scale=0.125)"]
        LN["Final LayerNorm(384, eps=1e-5)"]
        TX --> LN
    end

    subgraph POOL["4. Energy-Masked Attentive Pooling"]
        direction TB
        MASK["Active-Frame Energy Mask (mel range > 0.01, stride-2 max-pool)"]
        ASP["Attentive Statistics Pooling (384 -> 128 -> 384 Tanh, Mask -10000, Concat mean + std)"]
        MASK --> ASP
    end

    subgraph HEAD["5. Classifier & Reliability Gate"]
        direction TB
        MLP["Linear(768 -> 128) + GELU + Linear(128 -> 99)"]
        GATE["Softmax + 3-Window Average (reliable if p1 - p2 >= 0.25 and not in no/sv/da)"]
        MLP -->|"[B, 99] logits"| GATE
    end

    IN --> STFT
    MEL -->|"[B, 80, 3000]"| C1
    MEL -.->|"energy range"| MASK
    PROJ -->|"[B, 1500, 384]"| TX
    LN -->|"[B, 1500, 384]"| ASP
    ASP -->|"[B, 768]"| MLP
```

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the complete byte-level `.asiker`, `mel_filters.f32`, and `panini_meta.json` specification.

---

## Build Anywhere

Panini-LID's self-contained `weights/panini_lid.onnx` (`mel [B, 80, 3000]` -> `logits [B, 99]`), `mel_filters.f32`, and `languages.json` run across **Mobile**, **Web**, **Desktop/Server**, and **Hardware/Edge** targets. Complete copy-paste code for every platform is in [`docs/INTEGRATIONS.md`](docs/INTEGRATIONS.md):

| Domain | Languages & Runtimes | Acceleration |
| --- | --- | --- |
| **Web & Server JS** | TypeScript / JavaScript (`onnxruntime-web`, `onnxruntime-node`) | WebAssembly SIMD / WebGPU / Native |
| **Mobile** | Swift (iOS/macOS), Kotlin (Android), Dart (Flutter) | CoreML (Apple Neural Engine) / NNAPI |
| **Systems & Desktop** | C / C++ (`Ort::Session`), Rust (`ort` + `ndarray`) | CPU AVX2/NEON / DirectML / CUDA |
| **Enterprise Backend** | Go (`onnxruntime_go`), Java (`ai.onnxruntime`), C# (`.NET`) | Multi-threaded CPU / CUDA |
| **Edge & Hardware** | Raspberry Pi, NVIDIA Jetson, Embedded ARM64 Linux | TensorRT / CUDA / NEON / `.asiker` |

---

## White-Label Applications

Ready-to-brand reference applications are included directly in this repository for immediate web and mobile deployment:

| Application | Location | Stack & Capabilities |
| --- | --- | --- |
| **White-Label Web App** | [`web-app/`](web-app/) | React + TypeScript + Vite `frontend/` paired with a Python `backend/`. Fully configurable via [`web-app/brand.config.json`](web-app/brand.config.json) (app name, subtitle, organization, theme seed color, dark mode, logo, default top-k/windows/backend). |
| **White-Label Android App** | [`android-app/`](android-app/) | Native Kotlin + Jetpack Compose Android app (`minSdk 26`, `targetSdk 35`) bundling `panini_lid.onnx` and `mel_filters.f32` for offline on-device spoken language identification. |

---

## Benchmarks & Limitations

| Corpus | Clips | Accuracy | Routing Accuracy | Reliable | Right When Reliable |
| --- | ---: | ---: | ---: | ---: | ---: |
| Common Voice (15 langs) | 7,500 | 98.0% | 99.0% | 98.6% | 99.4% |
| VoxPopuli (16 langs) | 3,221 | 99.3% | 99.8% | 99.5% | 99.9% |
| Multilingual LibriSpeech (7 langs) | 2,660 | 99.2% | 99.7% | 99.4% | 99.8% |
| NST (Norwegian & Swedish) | 1,000 | 99.6% | 100.0% | always unreliable | N/A |
| English (4 conditions) | 1,660 | 97.7% | 98.0% | 97.2% | 99.1% |

- **Far-field audio:** Accuracy improves with longer context (e.g., 90% at 5 s vs. 98% at 30 s on NOTSOFAR-1).
- **Galician (`gl`):** Occasionally confused with Spanish (`es`, ~4%).
- **Mixed-language clips:** Returns one dominant language per window.
- **Out-of-vocabulary languages:** Maps to the closest supported language among the 99 classes; always check `is_reliable` before routing.

---

## Documentation & Community

| Resource | Description |
| --- | --- |
| [`docs/NARRATIVE.md`](docs/NARRATIVE.md) | Model narrative and acoustic-first routing philosophy |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Layer-by-layer architecture and byte-level binary specs |
| [`docs/DEVELOPER_GUIDE.md`](docs/DEVELOPER_GUIDE.md) | Python API, CLI flags, and frontend tensor contract |
| [`docs/INTEGRATIONS.md`](docs/INTEGRATIONS.md) | Mobile, Web, Systems, Backend, and Hardware guides |
| [`notebooks/Panini_LID_Colab.ipynb`](notebooks/Panini_LID_Colab.ipynb) | Interactive Google Colab notebook |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Development setup, parity rules, and PR checklist |
| [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) | Community standards |
| [`SECURITY.md`](SECURITY.md) | Binary integrity verification and vulnerability reporting |
| [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) | Apache-2.0 attribution (`openai/whisper-tiny`) |

---

## License & Citation

Open-sourced under the **Apache License 2.0** ([`LICENSE`](LICENSE)).

```bibtex
@software{panini_lid_2026,
  title  = {Panini-LID: On-device spoken language identification across 99 languages},
  author = {Asimov Super Intelligence},
  year   = {2026}
}
```
