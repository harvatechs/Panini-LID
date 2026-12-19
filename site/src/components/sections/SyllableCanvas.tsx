import { useEffect, useRef, useState } from 'react';

type SignalMode = 'speech' | 'music' | 'nordic';

const MODE_META: Record<
  SignalMode,
  {
    label: string;
    modHz: number;
    top1: string;
    p1: number;
    top2: string;
    p2: number;
    reliable: boolean;
    note: string;
  }
> = {
  speech: {
    label: 'Speech (4.2 Hz)',
    modHz: 4.2,
    top1: 'en',
    p1: 0.994,
    top2: 'de',
    p2: 0.003,
    reliable: true,
    note: '3–6 Hz modulation locked · Margin 0.991 ≥ 0.25 · Route to monolingual ASR',
  },
  music: {
    label: 'Hold Tone / Music',
    modHz: 0.7,
    top1: 'es',
    p1: 0.34,
    top2: 'pt',
    p2: 0.29,
    reliable: false,
    note: 'Low syllable-rate energy · Margin 0.050 < 0.25 · Abstain to multilingual ASR',
  },
  nordic: {
    label: 'Nordic (no / sv)',
    modHz: 4.5,
    top1: 'no',
    p1: 0.91,
    top2: 'sv',
    p2: 0.07,
    reliable: false,
    note: 'Strong speech envelope · Class in {no, sv, da} · Always flagged unreliable',
  },
};

export function SyllableCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<SignalMode>('speech');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let phase = 0;

    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(rect.height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      const w = rect.width;
      const h = rect.height;

      const styles = getComputedStyle(document.documentElement);
      const ink = styles.getPropertyValue('--ink-primary').trim() || '#0B0D12';
      const muted = styles.getPropertyValue('--ink-muted').trim() || '#6E7482';
      const accent = styles.getPropertyValue('--accent').trim() || '#4F46E5';
      const teal = styles.getPropertyValue('--teal').trim() || '#0D9488';
      const amber = styles.getPropertyValue('--amber').trim() || '#B45309';
      const hairline = styles.getPropertyValue('--border-hairline').trim() || 'rgba(11,13,18,0.1)';

      ctx.clearRect(0, 0, w, h);

      // Baseline rule
      const midY = h * 0.52;
      ctx.strokeStyle = hairline;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(w, midY);
      ctx.stroke();

      // 30s sliding window highlight
      const winX = w * 0.18;
      const winW = w * 0.54;
      ctx.fillStyle = mode === 'speech' ? 'rgba(13, 148, 136, 0.08)' : 'rgba(217, 119, 6, 0.08)';
      ctx.fillRect(winX, 16, winW, h - 32);
      ctx.strokeStyle = mode === 'speech' ? teal : amber;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(winX, 16, winW, h - 32);
      ctx.setLineDash([]);

      // Draw acoustic carrier + 3-6 Hz syllable envelope
      const samples = 140;
      const barW = w / samples;
      for (let i = 0; i < samples; i++) {
        const t = i / samples;
        const inWindow = i * barW >= winX && i * barW <= winX + winW;

        let env = 0.25;
        if (mode === 'speech' || mode === 'nordic') {
          env =
            0.35 +
            0.42 * Math.abs(Math.sin(t * Math.PI * 10 - phase * 1.4)) *
              (0.65 + 0.35 * Math.cos(t * Math.PI * 3.5 + phase * 0.5));
        } else {
          env = 0.32 + 0.12 * Math.sin(t * Math.PI * 2 - phase * 0.4);
        }

        const amp = env * (h * 0.34);
        ctx.fillStyle = inWindow ? (mode === 'speech' ? accent : amber) : muted;
        ctx.globalAlpha = inWindow ? 0.85 : 0.28;
        ctx.fillRect(i * barW + 1, midY - amp, Math.max(1.5, barW - 2.5), amp * 2);
      }
      ctx.globalAlpha = 1;

      // Envelope curve
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const env =
          mode === 'music'
            ? 0.32 + 0.12 * Math.sin(t * Math.PI * 2 - phase * 0.4)
            : 0.35 +
              0.42 *
                Math.abs(Math.sin(t * Math.PI * 10 - phase * 1.4)) *
                (0.65 + 0.35 * Math.cos(t * Math.PI * 3.5 + phase * 0.5));
        const y = midY - env * (h * 0.34);
        const x = t * w;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Time axis ticks
      ctx.fillStyle = muted;
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.textBaseline = 'bottom';
      const ticks = ['0s', '15s', '30s', '45s'];
      ticks.forEach((label, idx) => {
        const tx = idx === 0 ? 6 : idx === ticks.length - 1 ? w - 24 : (w * idx) / (ticks.length - 1) - 10;
        ctx.fillText(label, tx, h - 4);
      });

      ctx.restore();

      if (!reducedMotion) {
        phase += 0.025;
        rafId = window.requestAnimationFrame(draw);
      }
    };

    draw();

    const themeObserver = new MutationObserver(() => {
      if (reducedMotion) draw();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    return () => {
      themeObserver.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [mode]);

  const info = MODE_META[mode];

  return (
    <div className="syllable-widget" aria-label="Interactive 3 to 6 Hz syllable-rate windowing visualizer">
      <div className="syllable-widget__top">
        <span className="syllable-widget__title tabular">3–6 Hz Syllable-Rate Window Selector</span>
        <div className="syllable-widget__modes" role="tablist" aria-label="Signal condition">
          {(Object.keys(MODE_META) as SignalMode[]).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={mode === key}
              className={`pill-tab ${mode === key ? 'is-active' : ''}`}
              onClick={() => setMode(key)}
            >
              {MODE_META[key].label}
            </button>
          ))}
        </div>
      </div>

      <canvas ref={canvasRef} className="syllable-widget__canvas" />

      <div className="syllable-widget__telemetry">
        <div className="telemetry-kv">
          <span className="telemetry-kv__k">Top-1 / Top-2</span>
          <span className="telemetry-kv__v tabular">
            {info.top1} ({(info.p1 * 100).toFixed(1)}%) / {info.top2} ({(info.p2 * 100).toFixed(1)}%)
          </span>
        </div>
        <div className="telemetry-kv">
          <span className="telemetry-kv__k">Routing Gate</span>
          <span className={`status-pill ${info.reliable ? 'is-reliable' : 'is-unreliable'} tabular`}>
            {info.reliable ? 'is_reliable = true' : 'is_reliable = false'}
          </span>
        </div>
      </div>
      <p className="syllable-widget__note">{info.note}</p>
    </div>
  );
}
