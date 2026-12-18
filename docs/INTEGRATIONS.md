# Panini-LID Cross-Platform & Multi-Language Integration Guide

**Panini-LID (`v1.0.0`)** by **Asimov Super Intelligence** (Apache-2.0)

This guide provides production integration patterns for **Mobile Apps**, **Web Apps**, **Desktop/Server Software**, and **Edge/Hardware Targets** across major programming languages using `weights/panini_lid.onnx` (`mel [B, 80, 3000]` -> `logits [B, 99]`), `mel_filters.f32`, and `languages.json`.

---

## 0. Universal Frontend & Postprocessing Contract

Every platform follows the same deterministic 7-step contract:

1. **Audio:** Resample to **16,000 Hz mono float32**; pad with zeros or slice to **480,000 samples (30 s)**.
2. **STFT:** `n_fft = 400`, `hop_length = 160`, periodic Hann window, centered reflection padding, drop final frame -> `3,000` frames (`201` frequency bins).
3. **Mel Projection:** Power `|STFT|^2` (`201 x 3000`) multiplied by `mel_filters.f32` (`80 x 201`, little-endian after 8-byte `(uint32 80, uint32 201)` header) -> `80 x 3000`.
4. **Log & Affine Normalization:** `x = log10(max(mel, 1e-10))`, `x = max(x, global_max - 8.0)`, `x = (x + 4.0) / 4.0`.
5. **Inference:** Pass float32 tensor `mel` of shape `[B, 80, 3000]` to `weights/panini_lid.onnx` (or `panini_lid.safetensors` / `panini_lid.asiker`).
6. **Softmax & Window Averaging:** Apply `softmax` over the `99` logits; if evaluating multiple 30 s windows, average probabilities across windows.
7. **Reliability Gate:** `is_reliable = (top1_prob - top2_prob >= 0.25) && !(top1_lang in {"no", "sv", "da"})`.

---

## 1. Python (PyTorch / ASIKER / ONNX / CLI)

```python
from panini_lid import PaniniLID

# Backends: "torch" (Safetensors default), "onnx", or custom .asiker path
lid = PaniniLID(backend="torch")
res = lid.identify("recording.wav")
print(res.language, res.confidence, res.is_reliable)
```

```bash
panini-lid recording.wav --backend onnx --json
```

---

## 2. JavaScript & TypeScript (Web Browser & Node.js)

### Web Browser (`onnxruntime-web` + Web Audio API)

```bash
npm install onnxruntime-web
```

```typescript
import * as ort from "onnxruntime-web";

export async function loadPaniniWeb(modelUrl: string, langsUrl: string) {
  const [session, languages] = await Promise.all([
    ort.InferenceSession.create(modelUrl, { executionProviders: ["wasm"] }),
    fetch(langsUrl).then((r) => r.json() as Promise<string[]>),
  ]);

  return async function identifyMel(melData: Float32Array) {
    const input = new ort.Tensor("float32", melData, [1, 80, 3000]);
    const out = await session.run({ mel: input });
    const logits = out.logits.data as Float32Array;
    const probs = softmax(logits);
    return scoreResult(probs, languages);
  };
}

function softmax(logits: Float32Array): Float32Array {
  let max = -Infinity;
  for (let i = 0; i < logits.length; i++) if (logits[i] > max) max = logits[i];
  const exps = new Float32Array(logits.length);
  let sum = 0;
  for (let i = 0; i < logits.length; i++) {
    exps[i] = Math.exp(logits[i] - max);
    sum += exps[i];
  }
  for (let i = 0; i < exps.length; i++) exps[i] /= sum;
  return exps;
}

function scoreResult(probs: Float32Array, langs: string[]) {
  const ranked = Array.from(probs, (p, i) => ({ language: langs[i], probability: p }))
    .sort((a, b) => b.probability - a.probability);
  const [top1, top2] = ranked;
  const nordic = new Set(["no", "sv", "da"]);
  const isReliable = (top1.probability - top2.probability) >= 0.25 && !nordic.has(top1.language);
  return { ...top1, isReliable, candidates: ranked.slice(0, 5) };
}
```

### Node.js Server (`onnxruntime-node`)

```bash
npm install onnxruntime-node
```

```javascript
import * as ort from "onnxruntime-node";
import fs from "node:fs/promises";

const session = await ort.InferenceSession.create("weights/panini_lid.onnx");
const languages = JSON.parse(await fs.readFile("languages.json", "utf8"));

export async function runMel(melFloat32) {
  const tensor = new ort.Tensor("float32", melFloat32, [1, 80, 3000]);
  const { logits } = await session.run({ mel: tensor });
  return { logits: logits.data, languages };
}
```

---

## 3. Mobile: Swift (iOS, macOS, tvOS, visionOS)

Add `onnxruntime-objc` (or `onnxruntime-swift-package-manager`) and bundle `panini_lid.onnx`, `mel_filters.f32`, and `languages.json` in your app target. Enable the **CoreML Execution Provider** for Apple Neural Engine acceleration.

```swift
import Foundation
import onnxruntime_objc

final class PaniniLIDSwift {
    private let session: ORTSession
    private let languages: [String]

    init(modelPath: String, languagesPath: String) throws {
        let env = try ORTEnv(loggingLevel: .warning)
        let opts = try ORTSessionOptions()
        try? opts.appendCoreMLExecutionProvider(with: ORTCoreMLExecutionProviderOptions())
        self.session = try ORTSession(env: env, modelPath: modelPath, sessionOptions: opts)

        let data = try Data(contentsOf: URL(fileURLWithPath: languagesPath))
        self.languages = try JSONDecoder().decode([String].self, from: data)
    }

    func identify(melBuffer: [Float]) throws -> (language: String, confidence: Float, isReliable: Bool) {
        let rawData = melBuffer.withUnsafeBufferPointer { Data(buffer: $0) }
        let input = try ORTValue(
            tensorData: NSMutableData(data: rawData),
            elementType: .float,
            shape: [1, 80, 3000]
        )
        let outputs = try session.run(withInputs: ["mel": input], outputNames: ["logits"], runOptions: nil)
        guard let outData = try outputs["logits"]?.tensorData() as Data? else {
            fatalError("Missing logits output")
        }
        let logits = outData.withUnsafeBytes { Array($0.bindMemory(to: Float.self)) }
        let maxLogit = logits.max() ?? 0
        let exps = logits.map { expf($0 - maxLogit) }
        let sum = exps.reduce(0, +)
        let probs = exps.map { $0 / sum }
        let sorted = probs.enumerated().sorted { $0.element > $1.element }
        let top1 = sorted[0], top2 = sorted[1]
        let lang = languages[top1.offset]
        let reliable = (top1.element - top2.element) >= 0.25 && !["no", "sv", "da"].contains(lang)
        return (lang, top1.element, reliable)
    }
}
```

---

## 4. Mobile: Kotlin (Android)

Add `com.microsoft.onnxruntime:onnxruntime-android:1.18.0` to `build.gradle.kts`, and place `panini_lid.onnx`, `mel_filters.f32`, and `languages.json` in `app/src/main/assets/`.

```kotlin
import ai.onnxruntime.*
import java.nio.FloatBuffer
import kotlin.math.exp

class PaniniLIDAndroid(modelBytes: ByteArray, private val languages: List<String>) : AutoCloseable {
    private val env = OrtEnvironment.getEnvironment()
    private val session: OrtSession

    init {
        val opts = OrtSession.SessionOptions().apply {
            runCatching { addNnapi() } // Optional Android NPU acceleration
        }
        session = env.createSession(modelBytes, opts)
    }

    fun identify(mel: FloatArray): Triple<String, Float, Boolean> {
        val tensor = OnnxTensor.createTensor(env, FloatBuffer.wrap(mel), longArrayOf(1, 80, 3000))
        tensor.use { input ->
            session.run(mapOf("mel" to input)).use { results ->
                val logits = (results[0].value as Array<FloatArray>)[0]
                val max = logits.max()
                val exps = FloatArray(logits.size) { exp((logits[it] - max).toDouble()).toFloat() }
                val sum = exps.sum()
                val probs = FloatArray(exps.size) { exps[it] / sum }
                val ranked = probs.indices.sortedByDescending { probs[it] }
                val top1 = ranked[0]
                val top2 = ranked[1]
                val lang = languages[top1]
                val reliable = (probs[top1] - probs[top2]) >= 0.25f && lang !in setOf("no", "sv", "da")
                return Triple(lang, probs[top1], reliable)
            }
        }
    }

    override fun close() {
        session.close()
        env.close()
    }
}
```

---

## 5. Mobile: Dart / Flutter

Use the `onnxruntime` Flutter package (`flutter pub add onnxruntime`):

```dart
import 'dart:typed_data';
import 'package:onnxruntime/onnxruntime.dart';

Future<List<double>> runPaniniMel(OrtSession session, Float32List mel) async {
  final inputOrt = OrtValueTensor.createTensorWithDataList(mel, [1, 80, 3000]);
  final runOptions = OrtRunOptions();
  final outputs = await session.runAsync(runOptions, {'mel': inputOrt});
  final logits = (outputs[0]?.value as List<List<double>>)[0];
  inputOrt.release();
  runOptions.release();
  for (final o in outputs) {
    o?.release();
  }
  return logits;
}
```

---

## 6. Systems & Desktop: C / C++

Link against `onnxruntime` C++ API (`onnxruntime_cxx_api.h`):

```cpp
#include <onnxruntime_cxx_api.h>
#include <array>
#include <cstdint>
#include <fstream>
#include <vector>

std::vector<float> load_mel_filterbank(const char* path) {
    std::ifstream f(path, std::ios::binary);
    uint32_t mels = 0, bins = 0;
    f.read(reinterpret_cast<char*>(&mels), 4);
    f.read(reinterpret_cast<char*>(&bins), 4);
    std::vector<float> fb(static_cast<size_t>(mels) * bins);
    f.read(reinterpret_cast<char*>(fb.data()), fb.size() * sizeof(float));
    return fb;
}

std::vector<float> infer_panini(Ort::Session& session, const std::vector<float>& mel) {
    Ort::MemoryInfo mem = Ort::MemoryInfo::CreateCpu(OrtArenaAllocator, OrtMemTypeDefault);
    std::array<int64_t, 3> shape{1, 80, 3000};
    Ort::Value input = Ort::Value::CreateTensor<float>(
        mem, const_cast<float*>(mel.data()), mel.size(), shape.data(), shape.size()
    );
    const char* in_names[] = {"mel"};
    const char* out_names[] = {"logits"};
    auto outputs = session.Run(Ort::RunOptions{nullptr}, in_names, &input, 1, out_names, 1);
    float* ptr = outputs[0].GetTensorMutableData<float>();
    return std::vector<float>(ptr, ptr + 99);
}
```

---

## 7. Systems & Services: Rust

Add `ort = "2.0"` and `ndarray = "0.16"` to `Cargo.toml`:

```rust
use ndarray::Array3;
use ort::session::Session;

pub fn infer_panini(session: &mut Session, mel: Array3<f32>) -> ort::Result<Vec<f32>> {
    let outputs = session.run(ort::inputs!["mel" => mel.view()]?)?;
    let logits = outputs["logits"].try_extract_tensor::<f32>()?;
    Ok(logits.iter().copied().collect())
}
```

---

## 8. Enterprise Backend: Go, Java, C# (.NET)

### Go (`github.com/yalue/onnxruntime_go`)

```go
inputTensor, _ := ort.NewTensor(ort.NewShape(1, 80, 3000), melData)
outputTensor, _ := ort.NewEmptyTensor[float32](ort.NewShape(1, 99))
session, _ := ort.NewAdvancedSession("weights/panini_lid.onnx",
    []string{"mel"}, []string{"logits"},
    []ort.ArbitraryTensor{inputTensor}, []ort.ArbitraryTensor{outputTensor}, nil)
_ = session.Run()
logits := outputTensor.GetData()
```

### Java (`com.microsoft.onnxruntime:onnxruntime`)

```java
try (OrtEnvironment env = OrtEnvironment.getEnvironment();
     OrtSession session = env.createSession("weights/panini_lid.onnx");
     OnnxTensor tensor = OnnxTensor.createTensor(env, FloatBuffer.wrap(mel), new long[]{1, 80, 3000});
     OrtSession.Result res = session.run(Map.of("mel", tensor))) {
    float[][] logits = (float[][]) res.get(0).getValue();
}
```

### C# / .NET (`Microsoft.ML.OnnxRuntime`)

```csharp
using var session = new InferenceSession("weights/panini_lid.onnx");
var tensor = new DenseTensor<float>(mel, new[] { 1, 80, 3000 });
using var results = session.Run(new[] { NamedOnnxValue.CreateFromTensor("mel", tensor) });
float[] logits = results.First().AsTensor<float>().ToArray();
```

---

## 9. Hardware, Edge & Embedded Deployment

| Target Hardware | Recommended Artifact | Runtime & Acceleration | Footprint |
| --- | --- | --- | --- |
| **Apple Silicon / iPhone / iPad** | `panini_lid.onnx` | `onnxruntime` + `CoreMLExecutionProvider` (ANE / GPU) | `25.6 MB` |
| **Android Arm64 / NPU** | `panini_lid.onnx` | `onnxruntime-android` + `NNAPIExecutionProvider` | `25.6 MB` |
| **NVIDIA Jetson / CUDA GPUs** | `panini_lid.onnx` / `.safetensors` | `CUDAExecutionProvider` / `TensorrtExecutionProvider` or PyTorch CUDA | `14.0–25.6 MB` |
| **Raspberry Pi / Edge ARM64 Linux** | `panini_lid.onnx` / `.asiker` | `onnxruntime` (CPU NEON, 4 threads) or `panini_lid` PyTorch | `14.0–25.6 MB` |
| **Browser / Edge Workers** | `panini_lid.onnx` | `onnxruntime-web` (WASM SIMD / WebGPU) | `25.6 MB` |
| **Custom C/C++ Kernels** | `panini_lid.asiker` | Direct `ASIK` v4 binary loader (`64`-byte aligned, SHA-256 verified) | `14.0 MB` |

- **Memory Budget:** Peak activation memory per 30 s window (`B = 1`) is under `64 MB` on CPU (`d_model=384`, `seq_len=1500`, `6` heads).
- **Thread Tuning:** On embedded ARM64 CPUs (e.g., Raspberry Pi 4/5, Jetson Orin Nano CPU), set `intra_op_num_threads = 4` in ONNX Runtime `SessionOptions` for optimal cache locality.
