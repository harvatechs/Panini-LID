import type * as OrtModule from 'onnxruntime-web';
import { LANGUAGE_CODES_ORDERED, LANGUAGE_NAME_BY_CODE } from '../content/languages';
import { SITE_CONFIG } from '../content/siteConfig';
import {
  computeLogMelWindow,
  decodeAndResampleAudio,
  parseMelFilterbank,
  prepareAudioWindows,
  type WindowScore,
} from './audioFrontend';

export interface CandidatePrediction {
  code: string;
  name: string;
  probability: number;
}

export interface InferenceResult {
  languageCode: string;
  languageName: string;
  confidence: number;
  margin: number;
  isReliable: boolean;
  abstentionReason: string | null;
  windowsAnalyzed: number;
  durationSec: number;
  latencyMs: number;
  candidates: CandidatePrediction[];
  windowScores: WindowScore[];
  envelopePreview: Float32Array;
}

let cachedOrt: typeof OrtModule | null = null;
let cachedSession: OrtModule.InferenceSession | null = null;
let cachedMelFilters: Float32Array | null = null;
let loadPromise: Promise<{
  ort: typeof OrtModule;
  session: OrtModule.InferenceSession;
  melFilters: Float32Array;
}> | null = null;

export type EngineLoadState = 'idle' | 'loading' | 'ready' | 'error';

export async function ensurePaniniEngine(
  onProgress?: (status: string) => void,
): Promise<{
  ort: typeof OrtModule;
  session: OrtModule.InferenceSession;
  melFilters: Float32Array;
}> {
  if (cachedOrt && cachedSession && cachedMelFilters) {
    return { ort: cachedOrt, session: cachedSession, melFilters: cachedMelFilters };
  }
  if (loadPromise) {
    return loadPromise;
  }

  loadPromise = (async () => {
    onProgress?.('Loading ONNX Runtime Web and model weights (25.6 MB)...');
    const ort = await import('onnxruntime-web');
    ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.21.0/dist/';

    const [filterRes, modelRes] = await Promise.all([
      fetch('./model/mel_filters.f32'),
      fetch('./model/panini_lid.onnx'),
    ]);

    if (!filterRes.ok) {
      throw new Error(`Failed to fetch mel_filters.f32 (${filterRes.status}).`);
    }
    if (!modelRes.ok) {
      throw new Error(`Failed to fetch panini_lid.onnx (${modelRes.status}).`);
    }

    const [filterBuf, modelBuf] = await Promise.all([
      filterRes.arrayBuffer(),
      modelRes.arrayBuffer(),
    ]);

    onProgress?.('Initializing ONNX Runtime WebAssembly session...');
    const melFilters = parseMelFilterbank(filterBuf);
    const session = await ort.InferenceSession.create(modelBuf, {
      executionProviders: ['wasm'],
    });

    cachedOrt = ort;
    cachedMelFilters = melFilters;
    cachedSession = session;
    return { ort, session, melFilters };
  })().catch((err) => {
    loadPromise = null;
    throw err;
  });

  return loadPromise;
}

function softmax(logits: Float32Array): Float32Array {
  let max = -Infinity;
  for (let i = 0; i < logits.length; i++) {
    if (logits[i] > max) max = logits[i];
  }
  const exps = new Float32Array(logits.length);
  let sum = 0;
  for (let i = 0; i < logits.length; i++) {
    const v = Math.exp(logits[i] - max);
    exps[i] = v;
    sum += v;
  }
  for (let i = 0; i < exps.length; i++) {
    exps[i] /= sum;
  }
  return exps;
}

export async function identifyAudioBlob(
  blob: Blob,
  onProgress?: (status: string) => void,
): Promise<InferenceResult> {
  const { ort, session, melFilters } = await ensurePaniniEngine(onProgress);

  onProgress?.('Resampling audio to 16 kHz mono and scoring 3–6 Hz speech windows...');
  const waveform = await decodeAndResampleAudio(blob);
  const prepared = prepareAudioWindows(waveform, SITE_CONFIG.thresholds.recommendedWindows);

  onProgress?.(`Running log-mel frontend and ONNX inference (${prepared.windows.length} window${prepared.windows.length > 1 ? 's' : ''})...`);
  const t0 = performance.now();

  const avgProbs = new Float32Array(LANGUAGE_CODES_ORDERED.length);
  for (const win of prepared.windows) {
    const mel = computeLogMelWindow(win, melFilters);
    const tensor = new ort.Tensor('float32', mel, [1, 80, 3000]);
    const outputs = await session.run({ mel: tensor });
    const logits = outputs.logits.data as Float32Array;
    const probs = softmax(logits);
    for (let i = 0; i < probs.length; i++) {
      avgProbs[i] += probs[i] / prepared.windows.length;
    }
  }

  const latencyMs = performance.now() - t0;

  const ranked = Array.from(avgProbs, (probability, idx) => {
    const code = LANGUAGE_CODES_ORDERED[idx];
    return {
      code,
      name: LANGUAGE_NAME_BY_CODE[code] ?? code,
      probability,
    };
  }).sort((a, b) => b.probability - a.probability);

  const top1 = ranked[0];
  const top2 = ranked[1];
  const margin = top1.probability - top2.probability;
  const isNordic = (SITE_CONFIG.thresholds.alwaysUnreliable as readonly string[]).includes(top1.code);
  const isReliable = margin >= SITE_CONFIG.thresholds.minMargin && !isNordic;

  let abstentionReason: string | null = null;
  if (isNordic) {
    abstentionReason = `Nordic abstention rule: "${top1.code}" belongs to {no, sv, da}; route to multilingual ASR fallback.`;
  } else if (margin < SITE_CONFIG.thresholds.minMargin) {
    abstentionReason = `Low separation margin (${margin.toFixed(3)} < 0.250); route to multilingual ASR fallback.`;
  }

  return {
    languageCode: top1.code,
    languageName: top1.name,
    confidence: top1.probability,
    margin,
    isReliable,
    abstentionReason,
    windowsAnalyzed: prepared.windows.length,
    durationSec: prepared.durationSec,
    latencyMs,
    candidates: ranked.slice(0, 6),
    windowScores: prepared.windowScores,
    envelopePreview: prepared.envelopePreview,
  };
}
