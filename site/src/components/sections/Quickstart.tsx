import { Check, Copy, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { INTEGRATION_SNIPPETS } from '../../content/integrations';
import { SITE_CONFIG } from '../../content/siteConfig';
import { CodeBlock } from '../ui/CodeBlock';
import { Reveal } from '../ui/Reveal';

interface QuickstartProps {
  onOpenDocs: () => void;
}

export function Quickstart({ onOpenDocs }: QuickstartProps) {
  const [activeId, setActiveId] = useState(INTEGRATION_SNIPPETS[0].id);
  const [installCopied, setInstallCopied] = useState(false);
  const snippet = INTEGRATION_SNIPPETS.find((s) => s.id === activeId) ?? INTEGRATION_SNIPPETS[0];

  async function handleCopyInstall() {
    if (!snippet.install) return;
    try {
      await navigator.clipboard.writeText(snippet.install);
      setInstallCopied(true);
      window.setTimeout(() => setInstallCopied(false), 1600);
    } catch {
      setInstallCopied(false);
    }
  }

  return (
    <section id="quickstart" className="section">
      <div className="container">
        <div className="section-header">
          <h2 className="section-title">Deploy Across Every Target</h2>
          <p className="section-lead">
            Self-contained weights in Safetensors, ONNX Opset 17, and ASIKER v4. Ship on servers,
            browsers, mobile apps, or edge ARM64 devices using the same 7-step tensor contract.
          </p>
        </div>

        <Reveal>
          <div className="quickstart-grid">
            <div className="quickstart-code">
              <div className="quickstart-tabs" role="tablist" aria-label="Integration target">
                {INTEGRATION_SNIPPETS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={item.id === snippet.id}
                    className={`pill-tab ${item.id === snippet.id ? 'is-active' : ''}`}
                    onClick={() => {
                      setActiveId(item.id);
                      setInstallCopied(false);
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {snippet.install && (
                <div className="quickstart-install">
                  <span className="tabular">{snippet.install}</span>
                  <button
                    type="button"
                    className="code-block__copy"
                    onClick={handleCopyInstall}
                    aria-label={installCopied ? 'Install command copied' : 'Copy install command'}
                  >
                    {installCopied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                    <span>{installCopied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              )}

              <CodeBlock code={snippet.code} label={snippet.runtime} />
            </div>

            <div className="quickstart-aside">
              <div className="aside-block">
                <h3>White-Label Reference Apps</h3>
                <p>
                  Includes a configurable React + FastAPI web studio (<code>web-app/</code>)
                  and a native Kotlin + Jetpack Compose Android app (<code>android-app/</code>)
                  with offline ONNX inference.
                </p>
              </div>

              <div className="aside-block">
                <h3>Binary Integrity &amp; Specs</h3>
                <p>
                  Every <code>.asiker</code> v4 archive carries 64-byte aligned tensor blobs and a
                  trailing SHA-256 digest verified on load.
                </p>
                <div className="aside-actions">
                  <button type="button" className="btn btn--secondary btn--sm" onClick={onOpenDocs}>
                    Inspect Binary Spec
                  </button>
                  <a
                    href={SITE_CONFIG.colabUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn--ghost btn--sm"
                  >
                    <span>Open Colab</span>
                    <ExternalLink size={14} aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
