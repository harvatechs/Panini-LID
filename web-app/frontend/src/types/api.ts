export interface LanguageEntry {
  code: string;
  name: string;
  native: string;
  family: string;
  always_unreliable?: boolean;
}

export interface LanguageCandidate extends LanguageEntry {
  probability: number;
}

export interface IdentificationResult {
  id: string;
  filename: string;
  duration_sec: number;
  original_sample_rate: number;
  language: string;
  language_name: string;
  native_name: string;
  language_family: string;
  confidence: number;
  margin: number;
  is_reliable: boolean;
  reliability_reason: string | null;
  candidates: LanguageCandidate[];
  windows_analyzed: number;
  latency_ms: number;
  backend: "torch" | "onnx";
  waveform_peaks: number[];
  timestamp?: string;
  audioUrl?: string;
}

export interface BatchResponse {
  processed: number;
  failed: number;
  results: IdentificationResult[];
  errors: Array<{ filename: string; error: string }>;
}

export interface BrandConfig {
  appName: string;
  subtitle: string;
  orgName: string;
  seedColor: string;
  darkMode: boolean;
  logoDataUrl: string | null;
  showReliabilityWarnings: boolean;
  defaultTopK: number;
  defaultNumWindows: number;
  defaultBackend: "torch" | "onnx";
}

export interface HealthResponse {
  status: string;
  loaded_backends: string[];
  onnx_available: boolean;
  ffmpeg_available: boolean;
  model_root: string;
}

export interface MetaResponse {
  model: string;
  version: string;
  task: string;
  audio: {
    sample_rate: number;
    channels: number;
    window_seconds: number;
    recommended_windows: number;
  };
  reliability: {
    min_margin: number;
    always_unreliable_languages: string[];
  };
  language_count: number;
  languages: LanguageEntry[];
}
