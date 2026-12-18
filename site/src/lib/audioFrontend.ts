/**
 * Browser implementation of Panini-LID's acoustic frontend matching `panini_lid/audio.py`:
 * - 16,000 Hz mono float32 resampling
 * - 3–6 Hz syllable-rate envelope modulation window ranking (30 s windows, 15 s stride)
 * - Whisper-compatible 80-bin log-mel spectrogram (n_fft=400, hop=160, periodic Hann, center=True)
 */

const SAMPLE_RATE = 16_000;
const WINDOW_SAMPLES = 480_000; // 30 s
const N_FFT = 400;
const HOP_LENGTH = 160;
const N_BINS = 201; // N_FFT / 2 + 1
const N_MELS = 80;
const N_FRAMES = 3000;
const CLAMP_MIN = 1e-10;
const FLOOR_DB = 8.0;

export interface WindowScore {
  startSec: number;
  endSec: number;
  score: number;
  selected: boolean;
}

export interface PreparedAudio {
  waveform: Float32Array;
  durationSec: number;
  windows: Float32Array[];
  windowScores: WindowScore[];
  envelopePreview: Float32Array;
}

let cachedHann: Float32Array | null = null;
let cachedCosTable: Float32Array | null = null;
let cachedSinTable: Float32Array | null = null;

function ensureDftTables() {
  if (cachedHann && cachedCosTable && cachedSinTable) {
    return { hann: cachedHann, cosTable: cachedCosTable, sinTable: cachedSinTable };
  }
  const hann = new Float32Array(N_FFT);
  for (let n = 0; n < N_FFT; n++) {
    hann[n] = 0.5 * (1 - Math.cos((2 * Math.PI * n) / N_FFT));
  }
  const cosTable = new Float32Array(N_BINS * N_FFT);
  const sinTable = new Float32Array(N_BINS * N_FFT);
  for (let k = 0; k < N_BINS; k++) {
    const base = k * N_FFT;
    const freq = (2 * Math.PI * k) / N_FFT;
    for (let n = 0; n < N_FFT; n++) {
      cosTable[base + n] = Math.cos(freq * n);
      sinTable[base + n] = -Math.sin(freq * n);
    }
  }
  cachedHann = hann;
  cachedCosTable = cosTable;
  cachedSinTable = sinTable;
  return { hann, cosTable, sinTable };
}

export function parseMelFilterbank(buffer: ArrayBuffer): Float32Array {
  if (buffer.byteLength < 8) {
    throw new Error('Corrupt mel_filters.f32 file.');
  }
  const view = new DataView(buffer);
  const nMels = view.getUint32(0, true);
  const nBins = view.getUint32(4, true);
  if (nMels !== N_MELS || nBins !== N_BINS) {
    throw new Error(`Unexpected mel filterbank shape: (${nMels}, ${nBins}).`);
  }
  const expected = 8 + N_MELS * N_BINS * 4;
  if (buffer.byteLength !== expected) {
    throw new Error(`Mel filterbank byte length mismatch: ${buffer.byteLength} != ${expected}.`);
  }
  return new Float32Array(buffer.slice(8));
}

export async function decodeAndResampleAudio(blob: Blob): Promise<Float32Array> {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    const length = decoded.length;
    const numChannels = decoded.numberOfChannels;
    const mono = new Float32Array(length);

    for (let c = 0; c < numChannels; c++) {
      const chData = decoded.getChannelData(c);
      for (let i = 0; i < length; i++) {
        mono[i] += chData[i] / numChannels;
      }
    }

    if (decoded.sampleRate === SAMPLE_RATE) {
      return mono;
    }

    const targetLen = Math.max(1, Math.round(length * (SAMPLE_RATE / decoded.sampleRate)));
    const offline = new OfflineAudioContext(1, targetLen, SAMPLE_RATE);
    const buffer = offline.createBuffer(1, length, decoded.sampleRate);
    buffer.copyToChannel(mono, 0);
    const source = offline.createBufferSource();
    source.buffer = buffer;
    source.connect(offline.destination);
    source.start(0);
    const rendered = await offline.startRendering();
    return rendered.getChannelData(0).slice();
  } finally {
    await ctx.close();
  }
}

export function scoreSyllableModulation(chunk: Float32Array): number {
  if (chunk.length === 0) return 0;
  const frameLen = SAMPLE_RATE / 100; // 160 samples = 10 ms (100 Hz envelope)
  const nFrames = Math.floor(chunk.length / frameLen);
  if (nFrames < 16) {
    let sumSq = 0;
    for (let i = 0; i < chunk.length; i++) sumSq += chunk[i] * chunk[i];
    return Math.sqrt(sumSq / chunk.length);
  }

  const env = new Float32Array(nFrames);
  let mean = 0;
  for (let f = 0; f < nFrames; f++) {
    let sumSq = 0;
    const base = f * frameLen;
    for (let i = 0; i < frameLen; i++) {
      const v = chunk[base + i];
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / frameLen + 1e-12);
    env[f] = rms;
    mean += rms;
  }
  mean /= nFrames;
  for (let f = 0; f < nFrames; f++) env[f] -= mean;

  // Evaluate DFT bins in 3–6 Hz speech syllable-rate band (df = 100 / nFrames)
  const kMin = Math.max(1, Math.ceil((3.0 * nFrames) / 100));
  const kMax = Math.floor((6.0 * nFrames) / 100);
  let bandPower = 0;
  for (let k = kMin; k <= kMax; k++) {
    let re = 0;
    let im = 0;
    const w = (2 * Math.PI * k) / nFrames;
    for (let n = 0; n < nFrames; n++) {
      const angle = w * n;
      re += env[n] * Math.cos(angle);
      im -= env[n] * Math.sin(angle);
    }
    bandPower += re * re + im * im;
  }
  return bandPower;
}

export function prepareAudioWindows(waveform: Float32Array, numWindows = 3): PreparedAudio {
  let maxAbs = 0;
  for (let i = 0; i < waveform.length; i++) {
    const a = Math.abs(waveform[i]);
    if (a > maxAbs) maxAbs = a;
    if (!Number.isFinite(waveform[i])) {
      throw new Error('Input audio contains NaN or Inf values.');
    }
  }
  if (waveform.length === 0 || maxAbs === 0) {
    throw new Error('Input audio is empty or completely silent.');
  }

  const durationSec = waveform.length / SAMPLE_RATE;

  // Downsample envelope to 120 bars for clean waveform visualization
  const bars = 120;
  const envelopePreview = new Float32Array(bars);
  const stepEnv = Math.max(1, Math.floor(waveform.length / bars));
  for (let b = 0; b < bars; b++) {
    const start = b * stepEnv;
    const end = Math.min(waveform.length, start + stepEnv);
    let peak = 0;
    for (let i = start; i < end; i++) {
      const v = Math.abs(waveform[i]);
      if (v > peak) peak = v;
    }
    envelopePreview[b] = peak / maxAbs;
  }

  if (waveform.length <= WINDOW_SAMPLES) {
    const padded = new Float32Array(WINDOW_SAMPLES);
    padded.set(waveform);
    const score = scoreSyllableModulation(waveform);
    return {
      waveform,
      durationSec,
      windows: [padded],
      windowScores: [{ startSec: 0, endSec: Math.min(30, durationSec), score, selected: true }],
      envelopePreview,
    };
  }

  const maxStart = waveform.length - WINDOW_SAMPLES;
  const stride = Math.floor(WINDOW_SAMPLES / 2);
  const starts: number[] = [];
  for (let s = 0; s <= maxStart; s += stride) {
    starts.push(s);
  }
  if (starts[starts.length - 1] !== maxStart) {
    starts.push(maxStart);
  }

  const scored = starts.map((s) => ({
    start: s,
    score: scoreSyllableModulation(waveform.subarray(s, s + WINDOW_SAMPLES)),
  }));

  const ranked = [...scored].sort((a, b) => b.score - a.score);
  const selectedStarts = new Set(ranked.slice(0, numWindows).map((item) => item.start));

  const windows = scored
    .filter((item) => selectedStarts.has(item.start))
    .map((item) => waveform.slice(item.start, item.start + WINDOW_SAMPLES));

  const windowScores: WindowScore[] = scored.map((item) => ({
    startSec: item.start / SAMPLE_RATE,
    endSec: (item.start + WINDOW_SAMPLES) / SAMPLE_RATE,
    score: item.score,
    selected: selectedStarts.has(item.start),
  }));

  return { waveform, durationSec, windows, windowScores, envelopePreview };
}

export function computeLogMelWindow(window480k: Float32Array, melFilters: Float32Array): Float32Array {
  const { hann, cosTable, sinTable } = ensureDftTables();
  const pad = N_FFT / 2; // 200
  const paddedLen = WINDOW_SAMPLES + 2 * pad;
  const padded = new Float32Array(paddedLen);

  // Center reflection padding matching PyTorch torch.stft(..., center=True)
  for (let i = 0; i < pad; i++) {
    padded[i] = window480k[pad - i];
    padded[pad + WINDOW_SAMPLES + i] = window480k[WINDOW_SAMPLES - 2 - i];
  }
  padded.set(window480k, pad);

  const windowed = new Float32Array(N_FFT);
  const powerFrame = new Float32Array(N_BINS);
  const melSpec = new Float32Array(N_MELS * N_FRAMES);

  let globalMax = -Infinity;

  for (let t = 0; t < N_FRAMES; t++) {
    const offset = t * HOP_LENGTH;
    for (let n = 0; n < N_FFT; n++) {
      windowed[n] = padded[offset + n] * hann[n];
    }

    for (let k = 0; k < N_BINS; k++) {
      const base = k * N_FFT;
      let re = 0;
      let im = 0;
      for (let n = 0; n < N_FFT; n++) {
        const x = windowed[n];
        re += x * cosTable[base + n];
        im += x * sinTable[base + n];
      }
      powerFrame[k] = re * re + im * im;
    }

    for (let m = 0; m < N_MELS; m++) {
      const fBase = m * N_BINS;
      let sum = 0;
      for (let k = 0; k < N_BINS; k++) {
        sum += melFilters[fBase + k] * powerFrame[k];
      }
      const logVal = Math.log10(Math.max(sum, CLAMP_MIN));
      melSpec[m * N_FRAMES + t] = logVal;
      if (logVal > globalMax) globalMax = logVal;
    }
  }

  const floorVal = globalMax - FLOOR_DB;
  for (let i = 0; i < melSpec.length; i++) {
    const floored = melSpec[i] < floorVal ? floorVal : melSpec[i];
    melSpec[i] = (floored + 4.0) / 4.0;
  }

  return melSpec;
}
