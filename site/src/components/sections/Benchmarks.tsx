import { CORPUS_BENCHMARKS, KNOWN_LIMITATIONS, LATENCY_BENCHMARKS } from '../../content/benchmarks';
import { Reveal } from '../ui/Reveal';

const MAX_LATENCY_MS = 290.3;

export function Benchmarks() {
  return (
    <section id="benchmarks" className="section">
      <div className="container">
        <div className="section-header">
          <h2 className="section-title">Verified Accuracy &amp; Latency</h2>
          <p className="section-lead">
            Internal weight/graph parity checks plus reference corpus evaluation (5–30 s clips)
            and end-to-end Windows x64 CPU latency across ONNX Runtime, PyTorch, and ASIKER v4.
          </p>
        </div>

        <Reveal>
          <div className="parity-strip" role="list" aria-label="Internal parity verification">
            <div className="parity-item" role="listitem">
              <span className="parity-item__k">ASIKER vs. Safetensors</span>
              <span className="parity-item__v tabular">0.0 max abs diff</span>
            </div>
            <div className="parity-item" role="listitem">
              <span className="parity-item__k">ONNX Opset 17 vs. PyTorch</span>
              <span className="parity-item__v tabular">&lt; 3.2e-5 diff</span>
            </div>
            <div className="parity-item" role="listitem">
              <span className="parity-item__k">Automated Test Suite</span>
              <span className="parity-item__v tabular">9 / 9 passed</span>
            </div>
            <div className="parity-item" role="listitem">
              <span className="parity-item__k">Routing Threshold</span>
              <span className="parity-item__v tabular">margin ≥ 0.25</span>
            </div>
          </div>
        </Reveal>

        <Reveal delayMs={60}>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Corpus</th>
                  <th>Scope</th>
                  <th className="num">Clips</th>
                  <th className="num">Accuracy</th>
                  <th className="num">Routing Acc.</th>
                  <th className="num">Reliable</th>
                  <th className="num">Right When Reliable</th>
                </tr>
              </thead>
              <tbody>
                {CORPUS_BENCHMARKS.map((row) => (
                  <tr key={row.corpus}>
                    <td className="strong">{row.corpus}</td>
                    <td>{row.scope}</td>
                    <td className="num tabular">{row.clips}</td>
                    <td className="num tabular">{row.accuracy}</td>
                    <td className="num tabular">{row.routingAccuracy}</td>
                    <td className="num tabular">{row.reliableRate}</td>
                    <td className="num tabular">{row.rightWhenReliable}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Reveal>

        <Reveal delayMs={100}>
          <h3 className="sub-heading">30 s Window Inference Latency</h3>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Backend</th>
                  <th>Artifact</th>
                  <th className="num">Size</th>
                  <th>Runtime</th>
                  <th className="num">Latency</th>
                  <th className="num">Parity vs. Safetensors</th>
                </tr>
              </thead>
              <tbody>
                {LATENCY_BENCHMARKS.map((row) => {
                  const numericMs = parseFloat(row.latencyMs.replace(/[^\d.]/g, '')) || 0;
                  const pct = Math.min(100, Math.round((numericMs / MAX_LATENCY_MS) * 100));
                  return (
                    <tr key={row.backend}>
                      <td className="strong">{row.backend}</td>
                      <td className="tabular">{row.artifact}</td>
                      <td className="num tabular">{row.size}</td>
                      <td>{row.runtime}</td>
                      <td className="num tabular">
                        <div className="latency-cell">
                          <span>{row.latencyMs}</span>
                          <span className="latency-bar" aria-hidden="true">
                            <span className="latency-bar__fill" style={{ width: `${pct}%` }} />
                          </span>
                        </div>
                      </td>
                      <td className="num tabular">{row.parity}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Reveal>

        <Reveal delayMs={140}>
          <h3 className="sub-heading">Known Boundaries &amp; Limitations</h3>
          <div className="limits-grid">
            {KNOWN_LIMITATIONS.map((item) => (
              <div key={item.title} className="limit-item">
                <h4>{item.title}</h4>
                <p>{item.detail}</p>
              </div>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
