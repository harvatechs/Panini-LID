export interface ArchitectureStage {
  id: string;
  step: string;
  title: string;
  tensorIn: string;
  tensorOut: string;
  summary: string;
  specs: readonly string[];
}

export const ARCHITECTURE_STAGES: readonly ArchitectureStage[] = [
  {
    id: 'frontend',
    step: '01',
    title: 'Acoustic Frontend',
    tensorIn: '[B, 480000] PCM 16 kHz',
    tensorOut: '[B, 80, 3000] log-mel',
    summary:
      'Slices 30 s windows ranked by 3–6 Hz syllable-rate envelope modulation power, then computes an 80-bin Whisper-compatible log-mel spectrogram.',
    specs: [
      'STFT: n_fft=400, hop_length=160, periodic Hann window',
      'Mel filterbank: 80 x 201 Slaney-normalized (mel_filters.f32)',
      'Log10 clamp(1e-10), floor(global_max - 8.0), (x + 4.0) / 4.0',
    ],
  },
  {
    id: 'stem',
    step: '02',
    title: 'Bottleneck Convolutional Stem',
    tensorIn: '[B, 80, 3000]',
    tensorOut: '[B, 1500, 384]',
    summary:
      'Halves temporal resolution from 100 Hz to 50 Hz through a 128-channel bottleneck convolution before projecting back to model width 384.',
    specs: [
      'Conv1d(80 -> 384, k=3, s=1, p=1) + GELU',
      'Conv1d(384 -> 128, k=3, s=2, p=1) bottleneck',
      'Linear(128 -> 384) + GELU + fixed sinusoidal PosEmb (1500 x 384)',
    ],
  },
  {
    id: 'encoder',
    step: '03',
    title: 'Phonotactic Transformer Encoder',
    tensorIn: '[B, 1500, 384]',
    tensorOut: '[B, 1500, 384]',
    summary:
      'Three pre-norm Transformer blocks aggregate phonetic cues, aspiration, tone contours, and consonant clusters across multi-second context.',
    specs: [
      '3 layers, d_model=384, n_heads=6 (head_dim=64), d_ff=1536',
      'Attention scale = 0.125 (1 / sqrt(64)), LayerNorm eps = 1e-5',
      'Derived from openai/whisper-tiny acoustic encoder (Apache-2.0)',
    ],
  },
  {
    id: 'pooling',
    step: '04',
    title: 'Energy-Masked Attentive Pooling',
    tensorIn: '[B, 1500, 384]',
    tensorOut: '[B, 768]',
    summary:
      'Suppresses zero-padded tails using a binary active-frame energy mask derived from per-frame mel dynamic range (> 0.01), then concatenates weighted mean and std.',
    specs: [
      'Active-frame mask: mel range > 0.01, stride-2 max-pool, mask_fill=-10000',
      'Attention bottleneck: Linear(384 -> 128) + Tanh + Linear(128 -> 384)',
      'Concatenation of weighted mean + sqrt(clamp(weighted_var, 1e-6))',
    ],
  },
  {
    id: 'head',
    step: '05',
    title: 'Classifier & Margin-Gated Abstention',
    tensorIn: '[B, 768]',
    tensorOut: '[B, 99] logits -> is_reliable',
    summary:
      'Projects utterance embeddings to 99 language classes, averages softmax probabilities over up to 3 windows, and flags ambiguous or Nordic-confusable outputs.',
    specs: [
      'MLP: Linear(768 -> 128) + GELU + Linear(128 -> 99)',
      'Reliable iff (p1 - p2) >= 0.25 and top1 not in {no, sv, da}',
      'Pruned 4 ultra-rare classes (ast, kea, oc, umb) for clean routing',
    ],
  },
];
