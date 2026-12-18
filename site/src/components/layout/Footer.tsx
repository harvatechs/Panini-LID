import { SITE_CONFIG } from '../../content/siteConfig';
import { CodeBlock } from '../ui/CodeBlock';

interface FooterProps {
  onOpenDocs: () => void;
}

export function Footer({ onOpenDocs }: FooterProps) {
  return (
    <footer className="footer">
      <div className="container footer__grid">
        <div className="footer__identity">
          <div className="footer__brand-row">
            <img src="./assets/logo.png" alt="Panini-LID mark" width={24} height={24} />
            <span className="footer__brand">{SITE_CONFIG.name}</span>
          </div>
          <p className="footer__desc">
            On-device spoken language identification across 99 languages by{' '}
            <strong>{SITE_CONFIG.organization}</strong>. Released under the {SITE_CONFIG.license} License.
            Encoder stem and transformer layers derived from <code>openai/whisper-tiny</code>.
          </p>
          <div className="footer__links">
            <a href={SITE_CONFIG.repoUrl} target="_blank" rel="noreferrer">
              GitHub Repository
            </a>
            <a href={SITE_CONFIG.colabUrl} target="_blank" rel="noreferrer">
              Google Colab Notebook
            </a>
            <button type="button" className="footer__text-btn" onClick={onOpenDocs}>
              Binary &amp; Tensor Spec
            </button>
          </div>
        </div>

        <div className="footer__cite">
          <CodeBlock code={SITE_CONFIG.bibtex} label="BibTeX Citation" />
        </div>
      </div>
    </footer>
  );
}
