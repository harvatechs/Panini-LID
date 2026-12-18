import { CORPUS_BENCHMARKS, KNOWN_LIMITATIONS, LATENCY_BENCHMARKS } from '../../content/benchmarks';
import { Reveal } from '../ui/Reveal';

export function Benchmarks() {
  return (
    <section id="benchmarks" className="section">
      <div className="container">
        <div className="section-header">
          <h2 className="section-title">Verified Accuracy &amp; Latency</h2>
          <p className="section-lead">
            Evaluated across five multi-condition corpora (5–30 s clips) and benchmarked end-to-end
            on Windows x64 CPU across ONNX Runtime, PyTorch Safetensors, and ASIKER v4.
          </p>
        </div>

        <Reveal>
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

        <Reveal delayMs={80}>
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
                {LATENCY_BENCHMARKS.map((row) => (
                  <tr key={row.backend}>
                    <td className="strong">{row.backend}</td>
                    <td className="tabular">{row.artifact}</td>
                    <td className="num tabular">{row.size}</td>
                    <td>{row.runtime}</td>
                    <td className="num tabular">{row.latencyMs}</td>
                    <td className="num tabular">{row.parity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Reveal>

        <Reveal delayMs={120}>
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
