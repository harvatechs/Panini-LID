import { ArrowDownRight, Play } from 'lucide-react';
import { SITE_CONFIG } from '../../content/siteConfig';
import { SyllableCanvas } from './SyllableCanvas';

export function Hero() {
  return (
    <section id="top" className="hero">
      <div className="container hero__grid">
        <div className="hero__copy">
          <h1 className="hero__title">
            Acoustic-first spoken language routing across <em>99 languages</em>.
          </h1>
          <p className="hero__lead">
            Named after Pāṇini, Panini-LID identifies the spoken language before your ASR decoder
            starts. A 14.0 MB on-device network with 3–6 Hz syllable-rate windowing and a strict
            0.25 margin abstention gate.
          </p>

          <div className="hero__actions">
            <a href="#lab" className="btn btn--primary btn--lg">
              <Play size={16} aria-hidden="true" />
              <span>Run in Browser</span>
            </a>
            <a href="#architecture" className="btn btn--secondary btn--lg">
              <span>Explore Architecture</span>
              <ArrowDownRight size={16} aria-hidden="true" />
            </a>
          </div>

          <dl className="hero__specs">
            <div className="spec-item">
              <dt>Languages</dt>
              <dd className="tabular">99 (af–zu)</dd>
            </div>
            <div className="spec-item">
              <dt>Safetensors</dt>
              <dd className="tabular">{SITE_CONFIG.weights.safetensorsSize}</dd>
            </div>
            <div className="spec-item">
              <dt>ONNX CPU</dt>
              <dd className="tabular">~185.6 ms / 30 s</dd>
            </div>
            <div className="spec-item">
              <dt>Abstention Gate</dt>
              <dd className="tabular">margin ≥ 0.25</dd>
            </div>
          </dl>
        </div>

        <div className="hero__visual">
          <SyllableCanvas />
        </div>
      </div>
    </section>
  );
}
