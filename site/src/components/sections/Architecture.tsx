import { useState } from 'react';
import { ARCHITECTURE_STAGES } from '../../content/architecture';
import { Reveal } from '../ui/Reveal';

export function Architecture() {
  const [selectedId, setSelectedId] = useState(ARCHITECTURE_STAGES[0].id);
  const [p1, setP1] = useState(0.84);
  const [p2, setP2] = useState(0.11);
  const [isNordic, setIsNordic] = useState(false);

  const stage = ARCHITECTURE_STAGES.find((s) => s.id === selectedId) ?? ARCHITECTURE_STAGES[0];
  const margin = Math.max(0, p1 - p2);
  const isReliable = margin >= 0.25 && !isNordic;

  return (
    <section id="architecture" className="section">
      <div className="container">
        <div className="section-header">
          <h2 className="section-title">Five-Stage Acoustic Architecture</h2>
          <p className="section-lead">
            Derived from the <code>openai/whisper-tiny</code> encoder stem and paired with a
            128-channel temporal bottleneck, energy-masked attentive statistics pooling, and a
            99-class classifier head.
          </p>
        </div>

        <Reveal>
          <div className="arch-grid">
            <div className="arch-steps" role="tablist" aria-label="Architecture stages">
              {ARCHITECTURE_STAGES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={item.id === stage.id}
                  className={`arch-step ${item.id === stage.id ? 'is-active' : ''}`}
                  onClick={() => setSelectedId(item.id)}
                >
                  <span className="arch-step__num tabular">{item.step}</span>
                  <span className="arch-step__body">
                    <span className="arch-step__title">{item.title}</span>
                    <span className="arch-step__tensor tabular">
                      {item.tensorIn} → {item.tensorOut}
                    </span>
                  </span>
                </button>
              ))}
            </div>

            <div className="arch-detail" role="tabpanel">
              <div className="arch-detail__top">
                <span className="tabular arch-detail__step">Stage {stage.step}</span>
                <span className="tabular arch-detail__shape">{stage.tensorOut}</span>
              </div>
              <h3 className="arch-detail__title">{stage.title}</h3>
              <p className="arch-detail__summary">{stage.summary}</p>
              <ul className="arch-detail__list">
                {stage.specs.map((spec) => (
                  <li key={spec} className="tabular">
                    {spec}
                  </li>
                ))}
              </ul>

              <div className="gate-sim">
                <div className="gate-sim__header">
                  <span className="gate-sim__title">Margin-Gate Simulator</span>
                  <span className={`status-pill ${isReliable ? 'is-reliable' : 'is-unreliable'} tabular`}>
                    {isReliable ? 'is_reliable = true' : 'is_reliable = false'}
                  </span>
                </div>

                <div className="gate-sim__sliders">
                  <label className="slider-row">
                    <span>Top-1 Probability ({p1.toFixed(2)})</span>
                    <input
                      type="range"
                      min={0.35}
                      max={1.0}
                      step={0.01}
                      value={p1}
                      onChange={(e) => {
                        const next = Number(e.target.value);
                        setP1(next);
                        if (p2 > next) setP2(next);
                      }}
                    />
                  </label>
                  <label className="slider-row">
                    <span>Top-2 Probability ({p2.toFixed(2)})</span>
                    <input
                      type="range"
                      min={0.0}
                      max={p1}
                      step={0.01}
                      value={p2}
                      onChange={(e) => setP2(Number(e.target.value))}
                    />
                  </label>
                </div>

                <div className="gate-sim__footer">
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={isNordic}
                      onChange={(e) => setIsNordic(e.target.checked)}
                    />
                    <span>Top-1 in {'{no, sv, da}'}</span>
                  </label>
                  <span className="tabular gate-sim__margin">
                    Margin: {margin.toFixed(2)} {margin >= 0.25 ? '≥ 0.25' : '< 0.25'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
