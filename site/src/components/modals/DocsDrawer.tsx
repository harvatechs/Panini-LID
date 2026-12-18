import { X } from 'lucide-react';
import { useEffect } from 'react';
import { SITE_CONFIG } from '../../content/siteConfig';

interface DocsDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function DocsDrawer({ open, onClose }: DocsDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="drawer-backdrop" onClick={onClose} role="presentation">
      <aside
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Panini-LID Binary and Tensor Specification"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="drawer__header">
          <div>
            <h2 className="drawer__title">Binary &amp; Tensor Specification</h2>
            <p className="drawer__sub tabular">Panini-LID v{SITE_CONFIG.version} · Apache-2.0</p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close specification drawer"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="drawer__body">
          <section className="drawer-sec">
            <h3>Universal 7-Step Frontend Contract</h3>
            <ol className="drawer-list">
              <li>Resample audio to 16,000 Hz mono float32; pad or slice to 480,000 samples (30 s).</li>
              <li>STFT: <code>n_fft=400</code>, <code>hop_length=160</code>, periodic Hann, centered reflection padding, drop final frame → 3,000 frames.</li>
              <li>Multiply power <code>|STFT|^2</code> (201 × 3000) by <code>mel_filters.f32</code> (80 × 201) → 80 × 3000.</li>
              <li>Log &amp; affine norm: <code>log10(max(mel, 1e-10))</code>, floor at <code>global_max - 8.0</code>, <code>(x + 4.0) / 4.0</code>.</li>
              <li>Forward tensor <code>mel [B, 80, 3000]</code> → <code>logits [B, 99]</code>.</li>
              <li>Apply softmax over 99 classes and average across up to 3 top syllable-rate windows.</li>
              <li>Enforce reliability gate: <code>(p1 - p2) &gt;= 0.25</code> and <code>top1 not in {'{no, sv, da}'}</code>.</li>
            </ol>
          </section>

          <section className="drawer-sec">
            <h3>mel_filters.f32 (64,328 bytes)</h3>
            <ul className="drawer-kv">
              <li><code>0..3 (uint32 LE)</code>: <code>80</code> (n_mels)</li>
              <li><code>4..7 (uint32 LE)</code>: <code>201</code> (n_bins = 400 // 2 + 1)</li>
              <li><code>8..64327 (float32 LE)</code>: 16,080 Slaney-normalized mel weights, row-major.</li>
            </ul>
          </section>

          <section className="drawer-sec">
            <h3>Asimov Kernel Archive (.asiker v4, 13,991,264 bytes)</h3>
            <ul className="drawer-kv">
              <li><strong>Header (24 bytes):</strong> Magic <code>b"ASIK"</code>, version <code>4</code>, metadata count <code>5</code>, slot align <code>64</code>, total entries <code>65</code>.</li>
              <li><strong>Data Blobs:</strong> 64-byte aligned, FP16 weights + FP32 norms/biases/sinusoidal PosEmb.</li>
              <li><strong>Integrity Footer (32 bytes):</strong> Trailing <code>SHA-256</code> digest of <code>raw[:-32]</code> verified on every load.</li>
            </ul>
          </section>

          <div className="drawer__links">
            <a href={SITE_CONFIG.docsArchitectureUrl} target="_blank" rel="noreferrer" className="btn btn--secondary btn--sm">
              Full ARCHITECTURE.md
            </a>
            <a href={SITE_CONFIG.docsIntegrationsUrl} target="_blank" rel="noreferrer" className="btn btn--secondary btn--sm">
              Full INTEGRATIONS.md
            </a>
          </div>
        </div>
      </aside>
    </div>
  );
}
