import { BookOpen, Moon, Sun } from 'lucide-react';
import { SITE_CONFIG } from '../../content/siteConfig';

interface NavbarProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenDocs: () => void;
}

const NAV_LINKS = [
  { href: '#lab', label: 'Live Lab' },
  { href: '#architecture', label: 'Architecture' },
  { href: '#benchmarks', label: 'Benchmarks' },
  { href: '#languages', label: '99 Languages' },
  { href: '#quickstart', label: 'Quickstart' },
];

export function Navbar({ theme, onToggleTheme, onOpenDocs }: NavbarProps) {
  return (
    <header className="navbar">
      <div className="container navbar__inner">
        <a href="#top" className="navbar__brand" aria-label="Panini-LID home">
          <img src="./assets/logo.png" alt="Panini-LID mark" width={28} height={28} className="navbar__logo" />
          <span className="navbar__title">{SITE_CONFIG.name}</span>
          <span className="navbar__version tabular">v{SITE_CONFIG.version}</span>
        </a>

        <nav className="navbar__nav" aria-label="Primary navigation">
          {NAV_LINKS.map((item) => (
            <a key={item.href} href={item.href} className="navbar__link">
              {item.label}
            </a>
          ))}
        </nav>

        <div className="navbar__actions">
          <button
            type="button"
            className="icon-btn"
            onClick={onOpenDocs}
            aria-label="Open binary and tensor specification"
            title="Binary & Tensor Specification"
          >
            <BookOpen size={16} aria-hidden="true" />
            <span className="icon-btn__text">Spec</span>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={onToggleTheme}
            aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
            title={theme === 'light' ? 'Dark theme' : 'Light theme'}
          >
            {theme === 'light' ? <Moon size={16} aria-hidden="true" /> : <Sun size={16} aria-hidden="true" />}
          </button>

          <a
            href={SITE_CONFIG.repoUrl}
            target="_blank"
            rel="noreferrer"
            className="btn btn--secondary btn--sm"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.1.78-.25.78-.55 0-.27-.01-1.17-.02-2.12-3.2.7-3.88-1.36-3.88-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.62 1.58.23 2.75.11 3.04.74.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.39-5.25 5.67.41.36.78 1.06.78 2.14 0 1.55-.01 2.8-.01 3.18 0 .31.21.66.79.55A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
            </svg>
            <span>GitHub</span>
          </a>
        </div>
      </div>
    </header>
  );
}
