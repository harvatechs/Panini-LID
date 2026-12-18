export interface IntegrationSnippet {
  id: string;
  label: string;
  runtime: string;
  install?: string;
  code: string;
}

export const INTEGRATION_SNIPPETS: readonly IntegrationSnippet[] = [
  {
    id: 'python',
    label: 'Python API',
    runtime: 'PyTorch / Safetensors / ASIKER / ONNX',
    install: 'pip install -e ".[onnx]"',
    code: `from panini_lid import PaniniLID

# Default: PyTorch + Safetensors (or backend="onnx", or weights_path="weights/panini_lid.asiker")
lid = PaniniLID(backend="torch")
result = lid.identify("recording.wav")

print(result.language)          # "en"
print(result.confidence)        # 0.9999
print(result.is_reliable)       # True (margin >= 0.25 and not in {no, sv, da})
print(result.windows_analyzed)  # 1..3
print(result.latency_ms)        # e.g. 185.6`,
  },
  {
    id: 'cli',
    label: 'CLI',
    runtime: 'Single file or batch directory',
    install: 'pip install -e .',
    code: `# Identify a recording with default PyTorch backend
panini-lid recording.wav

# ONNX Runtime backend with machine-readable JSON output
panini-lid --backend onnx --json recording.wav

# Load directly from the SHA-256 verified .asiker archive
panini-lid --weights weights/panini_lid.asiker recording.wav`,
  },
  {
    id: 'web',
    label: 'TypeScript / Web',
    runtime: 'onnxruntime-web (WASM / WebGPU)',
    install: 'npm install onnxruntime-web',
    code: `import * as ort from "onnxruntime-web";

const session = await ort.InferenceSession.create("./model/panini_lid.onnx", {
  executionProviders: ["wasm"],
});

const input = new ort.Tensor("float32", melData, [1, 80, 3000]);
const { logits } = await session.run({ mel: input });
// Apply softmax over 99 classes and enforce (p1 - p2) >= 0.25`,
  },
  {
    id: 'mobile',
    label: 'Android / iOS',
    runtime: 'Kotlin (NNAPI) & Swift (CoreML)',
    code: `// Android & iOS share the deterministic 7-step contract:
// 1. Resample audio to 16 kHz mono float32 (480,000 samples)
// 2. STFT (n_fft=400, hop=160, periodic Hann) -> 80x201 mel_filters.f32
// 3. log10(clamp(mel, 1e-10)), floor(max - 8.0), (x + 4.0) / 4.0
// 4. Run panini_lid.onnx -> [1, 99] logits -> softmax + 0.25 margin gate

// Ready-to-brand Jetpack Compose app included in android-app/`,
  },
];
