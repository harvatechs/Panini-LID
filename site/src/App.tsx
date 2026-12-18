import { useEffect, useState } from 'react';
import { Footer } from './components/layout/Footer';
import { Navbar } from './components/layout/Navbar';
import { DocsDrawer } from './components/modals/DocsDrawer';
import { Architecture } from './components/sections/Architecture';
import { Benchmarks } from './components/sections/Benchmarks';
import { Hero } from './components/sections/Hero';
import { LanguageDirectory } from './components/sections/LanguageDirectory';
import { LiveLab } from './components/sections/LiveLab';
import { Quickstart } from './components/sections/Quickstart';

export function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const attr = document.documentElement.getAttribute('data-theme');
    return attr === 'dark' ? 'dark' : 'light';
  });
  const [docsOpen, setDocsOpen] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('panini-theme', theme);
    } catch {
      // ignore storage restrictions
    }
  }, [theme]);

  return (
    <div className="app-shell">
      <Navbar
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
        onOpenDocs={() => setDocsOpen(true)}
      />

      <main>
        <Hero />
        <LiveLab />
        <Architecture />
        <Benchmarks />
        <LanguageDirectory />
        <Quickstart onOpenDocs={() => setDocsOpen(true)} />
      </main>

      <Footer onOpenDocs={() => setDocsOpen(true)} />
      <DocsDrawer open={docsOpen} onClose={() => setDocsOpen(false)} />
    </div>
  );
}

export default App;
