import React, { useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, Layers, Play, Upload, X } from "lucide-react";
import type { BatchResponse, IdentificationResult } from "../types/api";

interface BatchViewProps {
  onRunBatch: (files: File[]) => Promise<BatchResponse>;
  onInspectResult: (result: IdentificationResult) => void;
}

export const BatchView: React.FC<BatchViewProps> = ({ onRunBatch, onInspectResult }) => {
  const [queuedFiles, setQueuedFiles] = useState<File[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [batchResult, setBatchResult] = useState<BatchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const next = Array.from(list).slice(0, 25);
    setQueuedFiles((prev) => {
      const seen = new Set(prev.map((f) => `${f.name}-${f.size}`));
      const merged = [...prev];
      next.forEach((f) => {
        const key = `${f.name}-${f.size}`;
        if (!seen.has(key) && merged.length < 25) {
          seen.add(key);
          merged.push(f);
        }
      });
      return merged;
    });
  };

  const executeBatch = async () => {
    if (queuedFiles.length === 0) return;
    setIsRunning(true);
    setError(null);
    try {
      const res = await onRunBatch(queuedFiles);
      setBatchResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Batch processing failed.");
    } finally {
      setIsRunning(false);
    }
  };

  const exportCsv = () => {
    if (!batchResult) return;
    const header = "filename,language,language_name,confidence,margin,is_reliable,duration_sec,latency_ms\n";
    const rows = batchResult.results
      .map(
        (r) =>
          `"${r.filename.replace(/"/g, '""')}",${r.language},"${r.language_name}",${r.confidence},${r.margin},${r.is_reliable},${r.duration_sec},${r.latency_ms}`
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `language-batch-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div className="surface-card">
        <div className="surface-card-header">
          <div>
            <h4>Batch Audio Queue</h4>
            <p style={{ margin: "4px 0 0", fontSize: "0.85rem", color: "var(--md-sys-color-on-surface-variant)" }}>
              Process up to 25 audio clips in one request and export structured language routing CSVs.
            </p>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <button
              type="button"
              className="m3-btn m3-btn-tonal"
              disabled={isRunning}
              onClick={() => inputRef.current?.click()}
            >
              <Upload size={16} />
              <span>Add Files</span>
            </button>
            <button
              type="button"
              className="m3-btn m3-btn-filled"
              disabled={queuedFiles.length === 0 || isRunning}
              onClick={executeBatch}
            >
              <Play size={16} />
              <span>{isRunning ? "Processing..." : `Run Batch (${queuedFiles.length})`}</span>
            </button>
          </div>
        </div>

        <input
          ref={inputRef}
          type="file"
          multiple
          accept="audio/*,.wav,.flac,.ogg,.mp3,.m4a,.webm"
          style={{ display: "none" }}
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = "";
          }}
        />

        {queuedFiles.length === 0 ? (
          <div
            className="intake-box"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              addFiles(e.dataTransfer.files);
            }}
          >
            <Layers size={26} style={{ color: "var(--md-sys-color-primary)" }} />
            <div style={{ fontWeight: 600 }}>Drop multiple audio files here</div>
            <span style={{ fontSize: "0.8rem", color: "var(--md-sys-color-on-surface-variant)" }}>
              Supports WAV, FLAC, OGG, MP3, M4A, WebM (max 25 clips)
            </span>
          </div>
        ) : (
          <div className="run-list">
            {queuedFiles.map((f, idx) => (
              <div key={`${f.name}-${idx}`} className="run-card" style={{ backgroundColor: "var(--md-sys-color-surface-container-lowest)" }}>
                <div className="run-card-left">
                  <span className="iso-chip">{idx + 1}</span>
                  <div>
                    <div className="run-card-title">{f.name}</div>
                    <div className="run-card-sub tabular">{(f.size / 1024).toFixed(1)} KB</div>
                  </div>
                </div>
                <button
                  type="button"
                  className="m3-icon-btn"
                  aria-label={`Remove ${f.name}`}
                  onClick={() => setQueuedFiles((prev) => prev.filter((_, i) => i !== idx))}
                >
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div className="m3-alert error" role="alert">
          <AlertTriangle size={18} />
          <span>{error}</span>
        </div>
      )}

      {batchResult && (
        <div className="surface-card">
          <div className="surface-card-header">
            <h4>
              Batch Results ({batchResult.processed} processed
              {batchResult.failed > 0 ? `, ${batchResult.failed} failed` : ""})
            </h4>
            <button type="button" className="m3-btn m3-btn-outlined" onClick={exportCsv}>
              <Download size={16} />
              <span>Export CSV</span>
            </button>
          </div>

          <div className="run-list">
            {batchResult.results.map((r) => (
              <div key={r.id} className="run-card" style={{ backgroundColor: "var(--md-sys-color-surface-container-lowest)" }}>
                <div className="run-card-left">
                  <div className="run-lang-tile">{r.language}</div>
                  <div>
                    <div className="run-card-title">{r.language_name}</div>
                    <div className="run-card-sub">
                      {r.filename} · {(r.confidence * 100).toFixed(1)}% · margin {(r.margin * 100).toFixed(1)}%
                    </div>
                  </div>
                </div>
                <div className="run-card-right">
                  <span className={`status-chip ${r.is_reliable ? "reliable" : "warning"}`}>
                    {r.is_reliable ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                    {r.is_reliable ? "Reliable" : "Flagged"}
                  </span>
                  <button
                    type="button"
                    className="m3-btn m3-btn-tonal"
                    style={{ padding: "7px 14px", fontSize: "0.8rem" }}
                    onClick={() => onInspectResult(r)}
                  >
                    Inspect
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
