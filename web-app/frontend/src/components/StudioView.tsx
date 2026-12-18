import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  AudioWaveform,
  CheckCircle2,
  Clock,
  FileAudio,
  Gauge,
  Globe,
  Mic,
  Pause,
  Play,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import type { BrandConfig, IdentificationResult } from "../types/api";

interface StudioViewProps {
  brand: BrandConfig;
  currentResult: IdentificationResult | null;
  history: IdentificationResult[];
  isLoading: boolean;
  error: string | null;
  onDismissError: () => void;
  onIdentifyFile: (file: Blob, filename: string) => Promise<void>;
  onSelectResult: (result: IdentificationResult) => void;
  onDeleteResult: (id: string) => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
}

export const StudioView: React.FC<StudioViewProps> = ({
  brand,
  currentResult,
  history,
  isLoading,
  error,
  onDismissError,
  onIdentifyFile,
  onSelectResult,
  onDeleteResult,
  fileInputRef,
}) => {
  const [dragOver, setDragOver] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const animRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setIsPlaying(false);
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
    }
  }, [currentResult?.id]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (animRef.current) cancelAnimationFrame(animRef.current);
      if (audioCtxRef.current) audioCtxRef.current.close().catch(() => {});
    };
  }, []);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    await onIdentifyFile(file, file.name);
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];

      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const updateLevel = () => {
        analyser.getByteTimeDomainData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          const v = (dataArray[i] - 128) / 128;
          sum += v * v;
        }
        setMicLevel(Math.min(1, Math.sqrt(sum / dataArray.length) * 3.5));
        animRef.current = requestAnimationFrame(updateLevel);
      };
      updateLevel();

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timerRef.current) window.clearInterval(timerRef.current);
        if (animRef.current) cancelAnimationFrame(animRef.current);
        if (audioCtxRef.current) {
          audioCtxRef.current.close().catch(() => {});
          audioCtxRef.current = null;
        }
        setMicLevel(0);
        setIsRecording(false);
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, "-");
        await onIdentifyFile(blob, `mic-${stamp}.webm`);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordingSec(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSec((s) => s + 1);
      }, 1000);
    } catch {
      alert("Microphone access was denied or no microphone is available.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  };

  const togglePlayback = () => {
    const el = audioElRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const topConfidencePct = currentResult ? (currentResult.confidence * 100).toFixed(1) : "—";
  const marginPct = currentResult ? (currentResult.margin * 100).toFixed(1) : "—";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      {error && (
        <div className="m3-alert error" role="alert">
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ flex: 1 }}>
            <strong>Identification failed:</strong> {error}
          </div>
          <button
            type="button"
            className="m3-btn m3-btn-tonal"
            style={{ padding: "4px 12px", fontSize: "0.78rem" }}
            onClick={onDismissError}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Hero Intake Banner */}
      <section className="hero-banner" aria-label="Audio identification intake">
        <div>
          <h3>Identify spoken language in seconds</h3>
          <p>
            Drop an audio file or record directly from your microphone. Speech windows are
            ranked by 3–6 Hz syllable modulation energy across 99 supported languages.
          </p>
          <div className="hero-actions">
            <button
              type="button"
              className="m3-btn m3-btn-filled"
              disabled={isLoading || isRecording}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={16} />
              <span>Upload Audio</span>
            </button>
            {!isRecording ? (
              <button
                type="button"
                className="m3-btn m3-btn-tonal"
                disabled={isLoading}
                onClick={startRecording}
              >
                <Mic size={16} />
                <span>Record Microphone</span>
              </button>
            ) : (
              <button
                type="button"
                className="m3-btn m3-btn-danger"
                onClick={stopRecording}
              >
                <Square size={14} />
                <span className="tabular">Stop ({recordingSec}s)</span>
              </button>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.wav,.flac,.ogg,.mp3,.m4a,.webm"
            style={{ display: "none" }}
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </div>

        <div
          className={`intake-box ${dragOver ? "drag-over" : ""} ${isRecording ? "recording" : ""}`}
          role="button"
          tabIndex={0}
          aria-label="Drop audio file here or click to browse"
          onClick={() => {
            if (!isRecording && !isLoading) fileInputRef.current?.click();
          }}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && !isRecording && !isLoading) {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (!isRecording && !isLoading) handleFiles(e.dataTransfer.files);
          }}
        >
          {isRecording ? (
            <>
              <AudioWaveform size={28} />
              <div style={{ fontWeight: 600 }}>Listening to microphone... {recordingSec}s</div>
              <div
                style={{
                  width: "80%",
                  height: 6,
                  borderRadius: 999,
                  background: "rgba(0,0,0,0.12)",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${Math.round(micLevel * 100)}%`,
                    height: "100%",
                    background: "var(--md-sys-color-error)",
                    transition: "width 60ms linear",
                  }}
                />
              </div>
              <span style={{ fontSize: "0.78rem" }}>Click Stop above to run identification</span>
            </>
          ) : isLoading ? (
            <>
              <div className="skeleton" style={{ width: 42, height: 42, borderRadius: 12 }} />
              <div style={{ fontWeight: 600 }}>Analyzing speech windows...</div>
              <span style={{ fontSize: "0.8rem", color: "var(--md-sys-color-on-surface-variant)" }}>
                Computing log-mel spectrograms and softmax probabilities
              </span>
            </>
          ) : (
            <>
              <FileAudio size={28} style={{ color: "var(--md-sys-color-primary)" }} />
              <div style={{ fontWeight: 600 }}>Drop audio clip here or click to browse</div>
              <span style={{ fontSize: "0.78rem", color: "var(--md-sys-color-on-surface-variant)" }}>
                WAV, FLAC, OGG, MP3, M4A, WebM · Resampled to 16 kHz mono
              </span>
            </>
          )}
        </div>
      </section>

      {/* 4-Column Metric Strip */}
      <section aria-label="Identification summary metrics">
        <h3 className="section-label">Overview</h3>
        <div className="metrics-grid">
          <div className="metric-card tone-tertiary">
            <div className="metric-icon">
              <Globe size={22} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="metric-value" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {currentResult ? currentResult.language_name : "Ready"}
              </div>
              <div className="metric-label">
                {currentResult ? (
                  <>
                    <span className="mono">{currentResult.language.toUpperCase()}</span> ·{" "}
                    {currentResult.native_name}
                  </>
                ) : (
                  "Detected Language"
                )}
              </div>
            </div>
          </div>

          <div className="metric-card tone-primary">
            <div className="metric-icon">
              <Gauge size={22} />
            </div>
            <div>
              <div className="metric-value tabular">
                {currentResult ? `${topConfidencePct}%` : "—"}
              </div>
              <div className="metric-label">Top-1 Confidence</div>
            </div>
          </div>

          <div className="metric-card tone-secondary">
            <div className="metric-icon">
              {currentResult?.is_reliable === false ? (
                <ShieldAlert size={22} />
              ) : (
                <ShieldCheck size={22} />
              )}
            </div>
            <div>
              <div className="metric-value tabular">
                {currentResult ? `${marginPct}%` : "—"}
              </div>
              <div className="metric-label">
                {currentResult
                  ? currentResult.is_reliable
                    ? "Reliable Margin"
                    : "Low Reliability"
                  : "Top-2 Margin"}
              </div>
            </div>
          </div>

          <div className="metric-card tone-surface">
            <div className="metric-icon">
              <Clock size={22} />
            </div>
            <div>
              <div className="metric-value tabular">
                {currentResult ? `${currentResult.latency_ms.toFixed(0)} ms` : "—"}
              </div>
              <div className="metric-label">
                {currentResult
                  ? `${currentResult.windows_analyzed} window${currentResult.windows_analyzed > 1 ? "s" : ""} · ${currentResult.backend.toUpperCase()}`
                  : "Inference Latency"}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Active Analysis Result */}
      {isLoading ? (
        <section className="result-grid" aria-label="Loading result">
          <div className="surface-card">
            <div className="skeleton" style={{ height: 24, width: "45%", marginBottom: 16 }} />
            <div className="skeleton" style={{ height: 112, width: "100%" }} />
          </div>
          <div className="surface-card">
            <div className="skeleton" style={{ height: 24, width: "55%", marginBottom: 16 }} />
            <div className="skeleton" style={{ height: 112, width: "100%" }} />
          </div>
        </section>
      ) : currentResult ? (
        <section className="result-grid" aria-label="Active identification breakdown">
          {/* Waveform & Audio Telemetry */}
          <div className="surface-card">
            <div className="surface-card-header">
              <h4>Audio Signal &amp; Playback</h4>
              <span className="iso-chip">{currentResult.language_family}</span>
            </div>

            <div className="waveform-box">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: "0.92rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {currentResult.filename}
                  </div>
                  <div style={{ fontSize: "0.78rem", color: "var(--md-sys-color-on-surface-variant)" }} className="tabular">
                    {currentResult.duration_sec.toFixed(2)}s · {currentResult.original_sample_rate} Hz source
                  </div>
                </div>
                {currentResult.audioUrl && (
                  <>
                    <button
                      type="button"
                      className="m3-icon-btn"
                      onClick={togglePlayback}
                      aria-label={isPlaying ? "Pause audio" : "Play audio"}
                    >
                      {isPlaying ? <Pause size={18} /> : <Play size={18} />}
                    </button>
                    <audio
                      ref={audioElRef}
                      src={currentResult.audioUrl}
                      onEnded={() => setIsPlaying(false)}
                      style={{ display: "none" }}
                    />
                  </>
                )}
              </div>

              <div className="waveform-bars" aria-hidden="true">
                {currentResult.waveform_peaks.map((peak, idx) => (
                  <div
                    key={idx}
                    className="waveform-bar"
                    style={{ height: `${Math.max(8, Math.round(peak * 100))}%` }}
                  />
                ))}
              </div>
            </div>

            {brand.showReliabilityWarnings && currentResult.reliability_reason && (
              <div className="m3-alert warning" style={{ marginTop: 14 }}>
                <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <strong>Reliability Advisory:</strong> {currentResult.reliability_reason}
                </div>
              </div>
            )}
          </div>

          {/* Top-K Candidate Probabilities */}
          <div className="surface-card">
            <div className="surface-card-header">
              <h4>Top-{currentResult.candidates.length} Language Candidates</h4>
              <span
                className={`status-chip ${currentResult.is_reliable ? "reliable" : "warning"}`}
              >
                {currentResult.is_reliable ? (
                  <>
                    <CheckCircle2 size={14} /> Reliable
                  </>
                ) : (
                  <>
                    <AlertTriangle size={14} /> Review Margin
                  </>
                )}
              </span>
            </div>

            <div className="candidate-list">
              {currentResult.candidates.map((cand, idx) => {
                const pct = (cand.probability * 100).toFixed(2);
                return (
                  <div key={cand.code} className="candidate-row">
                    <div className="candidate-meta">
                      <span className="candidate-name">
                        <span className="iso-chip">{cand.code}</span>
                        <span>{cand.name}</span>
                        <span style={{ color: "var(--md-sys-color-on-surface-variant)", fontSize: "0.8rem" }}>
                          {cand.native}
                        </span>
                      </span>
                      <span className="mono tabular" style={{ fontWeight: idx === 0 ? 700 : 500 }}>
                        {pct}%
                      </span>
                    </div>
                    <div className="m3-progress-track">
                      <div
                        className="m3-progress-fill"
                        style={{
                          width: `${Math.max(2, cand.probability * 100)}%`,
                          opacity: idx === 0 ? 1 : 0.55,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}

      {/* Recent Runs List */}
      <section aria-label="Recent identifications">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
          <h3 className="section-label" style={{ margin: 0 }}>
            Recent Identifications
          </h3>
          <span style={{ fontSize: "0.8rem", color: "var(--md-sys-color-on-surface-variant)" }} className="tabular">
            {history.length} clip{history.length === 1 ? "" : "s"} in session
          </span>
        </div>

        {history.length === 0 ? (
          <div className="surface-card" style={{ textAlign: "center", padding: "32px 20px" }}>
            <p style={{ margin: 0, fontWeight: 500 }}>No audio clips analyzed yet</p>
            <p style={{ margin: "6px 0 0", fontSize: "0.85rem", color: "var(--md-sys-color-on-surface-variant)" }}>
              Upload a recording or capture live microphone speech above to see language probabilities and margin telemetry.
            </p>
          </div>
        ) : (
          <div className="run-list">
            {history.slice(0, 6).map((item) => {
              const selected = currentResult?.id === item.id;
              return (
                <div key={item.id} className={`run-card ${selected ? "selected" : ""}`}>
                  <div className="run-card-left">
                    <div className="run-lang-tile">{item.language}</div>
                    <div className="run-card-info">
                      <div className="run-card-title">
                        {item.language_name} ({item.native_name})
                      </div>
                      <div className="run-card-sub">
                        {item.filename} ·{" "}
                        <span className="tabular">{item.duration_sec.toFixed(1)}s</span> ·{" "}
                        <span className="tabular">{(item.confidence * 100).toFixed(1)}%</span> confidence
                      </div>
                    </div>
                  </div>
                  <div className="run-card-right">
                    <span className={`status-chip ${item.is_reliable ? "reliable" : "warning"}`}>
                      {item.is_reliable ? "Reliable" : "Flagged"}
                    </span>
                    <button
                      type="button"
                      className="m3-btn m3-btn-tonal"
                      style={{ padding: "7px 14px", fontSize: "0.8rem" }}
                      onClick={() => onSelectResult(item)}
                    >
                      Inspect
                    </button>
                    <button
                      type="button"
                      className="m3-icon-btn"
                      aria-label={`Remove ${item.filename}`}
                      onClick={() => onDeleteResult(item.id)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
