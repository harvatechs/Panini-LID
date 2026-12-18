export interface CorpusBenchmark {
  corpus: string;
  scope: string;
  clips: string;
  accuracy: string;
  routingAccuracy: string;
  reliableRate: string;
  rightWhenReliable: string;
}

export interface LatencyRow {
  backend: string;
  artifact: string;
  size: string;
  runtime: string;
  latencyMs: string;
  parity: string;
}

export const CORPUS_BENCHMARKS: readonly CorpusBenchmark[] = [
  {
    corpus: 'Common Voice',
    scope: '15 languages, 5–30 s clips',
    clips: '7,500',
    accuracy: '98.0%',
    routingAccuracy: '99.0%',
    reliableRate: '98.6%',
    rightWhenReliable: '99.4%',
  },
  {
    corpus: 'VoxPopuli',
    scope: '16 languages, 5–30 s clips',
    clips: '3,221',
    accuracy: '99.3%',
    routingAccuracy: '99.8%',
    reliableRate: '99.5%',
    rightWhenReliable: '99.9%',
  },
  {
    corpus: 'Multilingual LibriSpeech',
    scope: '7 languages, 5–30 s clips',
    clips: '2,660',
    accuracy: '99.2%',
    routingAccuracy: '99.7%',
    reliableRate: '99.4%',
    rightWhenReliable: '99.8%',
  },
  {
    corpus: 'NST',
    scope: 'Norwegian & Swedish, 5–30 s clips',
    clips: '1,000',
    accuracy: '99.6%',
    routingAccuracy: '100.0%',
    reliableRate: 'Always unreliable',
    rightWhenReliable: 'N/A',
  },
  {
    corpus: 'English (4 conditions)',
    scope: 'LibriSpeech, AMI, CHiME-6, NOTSOFAR-1',
    clips: '1,660',
    accuracy: '97.7%',
    routingAccuracy: '98.0%',
    reliableRate: '97.2%',
    rightWhenReliable: '99.1%',
  },
];

export const LATENCY_BENCHMARKS: readonly LatencyRow[] = [
  {
    backend: 'ONNX Runtime',
    artifact: 'weights/panini_lid.onnx',
    size: '25.6 MB',
    runtime: 'CPU (CPUExecutionProvider)',
    latencyMs: '~185.6 ms',
    parity: '< 3.2e-5 max abs diff',
  },
  {
    backend: 'PyTorch',
    artifact: 'weights/panini_lid.safetensors',
    size: '14.0 MB',
    runtime: 'CPU (torch 2.13)',
    latencyMs: '~240.0 ms',
    parity: 'Reference (0.0)',
  },
  {
    backend: 'ASIKER Loader',
    artifact: 'weights/panini_lid.asiker',
    size: '13.99 MB',
    runtime: 'CPU (ASIK v4 binary)',
    latencyMs: '~290.3 ms',
    parity: '0.0 exact',
  },
];

export const KNOWN_LIMITATIONS: readonly { title: string; detail: string }[] = [
  {
    title: 'Far-field audio context',
    detail: 'Accuracy improves with longer context: 90% at 5 s vs. 98% at 30 s on NOTSOFAR-1.',
  },
  {
    title: 'Galician (gl) overlap',
    detail: 'Galician is occasionally confused with Spanish (es) at roughly 4%.',
  },
  {
    title: 'Single-label per window',
    detail: 'Mixed-language clips return one dominant language per 30 s window rather than intra-clip diarization.',
  },
  {
    title: 'Out-of-vocabulary speech',
    detail: 'Unseen languages map to the closest supported class among the 99 outputs; always check is_reliable before routing.',
  },
];
