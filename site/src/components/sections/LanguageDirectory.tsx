import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { LANGUAGES, type LanguageEntry } from '../../content/languages';
import { Reveal } from '../ui/Reveal';

const REGIONS: readonly ('All' | LanguageEntry['region'])[] = [
  'All',
  'South Asia',
  'Europe',
  'East & SE Asia',
  'Middle East & Central Asia',
  'Africa',
  'Americas & Pacific',
];

export function LanguageDirectory() {
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState<'All' | LanguageEntry['region']>('All');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return LANGUAGES.filter((lang) => {
      const matchesRegion = region === 'All' || lang.region === region;
      const matchesQuery =
        q.length === 0 ||
        lang.code.toLowerCase().includes(q) ||
        lang.name.toLowerCase().includes(q);
      return matchesRegion && matchesQuery;
    });
  }, [query, region]);

  return (
    <section id="languages" className="section">
      <div className="container">
        <div className="section-header">
          <h2 className="section-title">99 Supported Languages</h2>
          <p className="section-lead">
            Exact logit ordering from <code>af</code> (index 0) to <code>zu</code> (index 98),
            including Cantonese (<code>yue</code>). Four ultra-rare classes (<code>ast</code>,{' '}
            <code>kea</code>, <code>oc</code>, <code>umb</code>) were pruned for cleaner routing.
          </p>
        </div>

        <Reveal>
          <div className="lang-toolbar">
            <label className="search-box">
              <Search size={16} aria-hidden="true" />
              <span className="sr-only">Filter languages by name or ISO code</span>
              <input
                type="search"
                placeholder="Search ISO code or language..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>

            <div className="region-tabs" role="tablist" aria-label="Filter by region">
              {REGIONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  role="tab"
                  aria-selected={region === r}
                  className={`pill-tab ${region === r ? 'is-active' : ''}`}
                  onClick={() => setRegion(r)}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="lang-count tabular">
            Showing {filtered.length} of {LANGUAGES.length} languages · Classes highlighted in amber (no, sv, da) always trigger abstention
          </div>

          {filtered.length === 0 ? (
            <div className="lang-empty">No languages match "{query}".</div>
          ) : (
            <div className="lang-grid">
              {filtered.map((lang) => (
                <div
                  key={lang.code}
                  className={`lang-cell ${lang.alwaysUnreliable ? 'is-nordic' : ''}`}
                  title={lang.alwaysUnreliable ? 'Always flagged unreliable (Nordic abstention)' : lang.region}
                >
                  <span className="lang-cell__code tabular">{lang.code}</span>
                  <span className="lang-cell__name">{lang.name}</span>
                </div>
              ))}
            </div>
          )}
        </Reveal>
      </div>
    </section>
  );
}
