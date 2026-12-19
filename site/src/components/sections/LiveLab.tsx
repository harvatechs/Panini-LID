import { AlertTriangle, CheckCircle2, Cpu, Mic, Square, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { identifyAudioBlob, type EngineLoadState, type InferenceResult } from '../../lib/onnxEngine';
import { Button } from '../ui/Button';
import { Reveal } from '../ui/Reveal';

interface PresetTelemetry {
  id: string;
  label: string;
  source: string;
  result: Omit<InferenceResult, 'envelopePreview' | 'windowScores'>;
}

const PRESET_EXAMPLES: readonly PresetTelemetry[] = [
  {
    id: 'en-librispeech',
    label: 'English · Clean Speech',
    source: 'Illustrative telemetry matching README API output',
    result: {
      languageCode: 'en',
      languageName: 'English',
      confidence: 0.9999,
      margin: 0.9998,
      isReliable: true,
      abstentionReason: null,
      windowsAnalyzed: 1,
      durationSec: 12.4,
      latencyMs: 185.6,
      candidates: [
        { code: 'en', name: 'English', probability: 0.9999 },
        { code: 'nl', name: 'Dutch', probability: 0.0001 },
        { code: 'de', name: 'German', probability: 0.0 },
        { code: 'fr', name: 'French', probability: 0.0 },
      ],
    },
  },
  {
    id: 'no-nst',
    label: 'Norwegian · Nordic Abstention',
    source: 'NST corpus routing behavior (no / sv / da)',
    result: {
      languageCode: 'no',
      languageName: 'Norwegian',
      confidence: 0.914,
      margin: 0.838,
      isReliable: false,
      abstentionReason: 'Nordic abstention rule: "no" belongs to {no, sv, da}; route to multilingual ASR fallback.',
      windowsAnalyzed: 1,
      durationSec: 18.0,
      latencyMs: 186.2,
      candidates: [
        { code: 'no', name: 'Norwegian', probability: 0.914 },
        { code: 'sv', name: 'Swedish', probability: 0.076 },
        { code: 'da', name: 'Danish', probability: 0.008 },
        { code: 'en', name: 'English', probability: 0.002 },
      ],
    },
  },
];

export function LiveLab() {
  const [engineState, setEngineState] = useState<EngineLoadState>('idle');
  const [statusText, setStatusText] = useState('ONNX Runtime Web (25.6 MB) loads only when you start live inference.');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [activePreset, setActivePreset] = useState<string>(PRESET_EXAMPLES[0].id);
  const [liveResult, setLiveResult] = useState<InferenceResult | null>(null);
  const [recording, setRecording] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const displayed = liveResult ?? PRESET_EXAMPLES.find((p) => p.id === activePreset)!.result;
  const isLive = liveResult !== null;

  async function processBlob(blob: Blob) {
    setErrorText(null);
    setEngineState('loading');
    try {
      const result = await identifyAudioBlob(blob, (msg) => setStatusText(msg));
      setLiveResult(result);
      setEngineState('ready');
      setStatusText(`Identified in ${result.latencyMs.toFixed(1)} ms (${result.windowsAnalyzed} window${result.windowsAnalyzed > 1 ? 's' : ''}).`);
    } catch (err) {
      setEngineState('error');
      setErrorText(err instanceof Error ? err.message : 'Inference failed.');
    }
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    await processBlob(file);
    e.target.value = '';
  }

  async function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await processBlob(file);
  }

  async function toggleMic() {
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }

    setErrorText(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        await processBlob(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setStatusText('Recording microphone audio... Click Stop to run ONNX inference.');
    } catch {
      setErrorText('Microphone permission denied or unavailable in this browser.');
    }
  }

  return (
    <section id="lab" className="section">
      <div className="container">
        <div className="section-header">
          <h2 className="section-title">Live In-Browser Inference Lab</h2>
          <p className="section-lead">
            Inspect real output structure immediately, or load the 25.6 MB ONNX WebAssembly model
            to classify uploaded audio files and microphone speech locally with zero server calls.
          </p>
        </div>

        <Reveal>
          <div className="lab-grid">
            <div className="lab-controls">
              <div className="lab-controls__group">
                <span className="lab-label">Sample Telemetry (Instant)</span>
                <div className="preset-list">
                  {PRESET_EXAMPLES.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className={`preset-btn ${!isLive && activePreset === preset.id ? 'is-active' : ''}`}
                      onClick={() => {
                        setLiveResult(null);
                        setActivePreset(preset.id);
                      }}
                    >
                      <span>{preset.label}</span>
                      <span className="tabular">{preset.result.languageCode}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="lab-controls__group">
                <span className="lab-label">Live ONNX Runtime Web (On-Device)</span>
                <div
                  className={`lab-dropzone ${dragActive ? 'is-drag' : ''}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={handleDrop}
                >
                  <p className="lab-dropzone__hint">
                    Drag &amp; drop <code>.wav</code>, <code>.mp3</code>, <code>.ogg</code>, <code>.flac</code>, or <code>.webm</code> audio here
                  </p>
                  <div className="lab-actions">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="audio/*"
                      className="sr-only"
                      onChange={handleFileChange}
                    />
                    <Button
                      variant="primary"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={engineState === 'loading' || recording}
                    >
                      <Upload size={16} aria-hidden="true" />
                      <span>{engineState === 'loading' ? 'Running...' : 'Upload Audio File'}</span>
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={toggleMic}
                      disabled={engineState === 'loading'}
                      className={recording ? 'btn--recording' : ''}
                    >
                      {recording ? (
                        <>
                          <span className="rec-dot" aria-hidden="true" />
                          <Square size={14} aria-hidden="true" />
                          <span>Stop &amp; Identify</span>
                        </>
                      ) : (
                        <>
                          <Mic size={16} aria-hidden="true" />
                          <span>Record Mic</span>
                        </>
                      )}
                    </Button>
                  </div>
                </div>
                <p className="lab-status">
                  <Cpu size={14} aria-hidden="true" />
                  <span>{statusText}</span>
                </p>
                {errorText && (
                  <p className="lab-error" role="alert">
                    {errorText}
                  </p>
                )}
              </div>
            </div>

            <div className="lab-output" aria-live="polite">
              <div className="lab-output__header">
                <div>
                  <span className="lab-label">{isLive ? 'Live ONNX Output' : 'Reference Sample Output'}</span>
                  <div className="lab-verdict">
                    <span className="lab-verdict__name">{displayed.languageName}</span>
                    <span className="lab-verdict__code tabular">{displayed.languageCode}</span>
                  </div>
                </div>
                <span className={`status-pill ${displayed.isReliable ? 'is-reliable' : 'is-unreliable'}`}>
                  {displayed.isReliable ? <CheckCircle2 size={14} aria-hidden="true" /> : <AlertTriangle size={14} aria-hidden="true" />}
                  <span>{displayed.isReliable ? 'Reliable Route' : 'Abstain / Fallback'}</span>
                </span>
              </div>

              <dl className="lab-metrics">
                <div>
                  <dt>Confidence</dt>
                  <dd className="tabular">{(displayed.confidence * 100).toFixed(2)}%</dd>
                </div>
                <div>
                  <dt>Top1–Top2 Margin</dt>
                  <dd className="tabular">{displayed.margin.toFixed(3)}</dd>
                </div>
                <div>
                  <dt>Windows</dt>
                  <dd className="tabular">{displayed.windowsAnalyzed}</dd>
                </div>
                <div>
                  <dt>Latency</dt>
                  <dd className="tabular">{displayed.latencyMs.toFixed(1)} ms</dd>
                </div>
              </dl>

              {displayed.abstentionReason && (
                <div className="lab-abstention">{displayed.abstentionReason}</div>
              )}

              {liveResult && liveResult.envelopePreview.length > 0 && (
                <div className="lab-waveform" aria-label="Analyzed audio amplitude envelope">
                  <div className="lab-waveform__bars">
                    {Array.from(liveResult.envelopePreview, (amp, idx) => (
                      <span
                        key={idx}
                        className="lab-waveform__bar"
                        style={{ height: `${Math.max(10, Math.round(amp * 100))}%` }}
                      />
                    ))}
                  </div>
                  <div className="lab-waveform__meta tabular">
                    <span>Duration: {liveResult.durationSec.toFixed(1)} s</span>
                    <span>
                      Selected windows: {liveResult.windowScores.filter((w) => w.selected).length} /{' '}
                      {liveResult.windowScores.length}
                    </span>
                  </div>
                </div>
              )}

              <div className="prob-list">
                {displayed.candidates.map((cand) => (
                  <div key={cand.code} className="prob-row">
                    <div className="prob-row__meta">
                      <span>{cand.name}</span>
                      <span className="tabular">
                        {cand.code} · {(cand.probability * 100).toFixed(2)}%
                      </span>
                    </div>
                    <div className="prob-bar">
                      <div
                        className="prob-bar__fill"
                        style={{ width: `${Math.max(1.5, cand.probability * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
