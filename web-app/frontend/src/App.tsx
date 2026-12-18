import { useEffect, useRef, useState } from "react";
import { Menu, Moon, Sun } from "lucide-react";
import {
  fetchBrand,
  fetchHealth,
  fetchMeta,
  identifyAudio,
  identifyBatch,
  saveBrand,
} from "./api/client";
import { BatchView } from "./components/BatchView";
import { HistoryView } from "./components/HistoryView";
import { LanguagesView } from "./components/LanguagesView";
import { SidebarNav, type NavTab } from "./components/SidebarNav";
import { StudioView } from "./components/StudioView";
import { WhiteLabelView } from "./components/WhiteLabelView";
import { applyM3ThemeToRoot } from "./theme/m3Theme";
import type {
  BrandConfig,
  HealthResponse,
  IdentificationResult,
  MetaResponse,
} from "./types/api";

const DEFAULT_BRAND: BrandConfig = {
  appName: "Panini Studio",
  subtitle: "Spoken Language Identification",
  orgName: "Asimov Super Intelligence",
  seedColor: "#4F46E5",
  darkMode: false,
  logoDataUrl: null,
  showReliabilityWarnings: true,
  defaultTopK: 5,
  defaultNumWindows: 3,
  defaultBackend: "torch",
};

const TAB_TITLES: Record<NavTab, string> = {
  studio: "Studio",
  batch: "Batch Queue",
  history: "Session History",
  languages: "Language Directory",
  whitelabel: "White-Label & Engine",
};

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>("studio");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [brand, setBrand] = useState<BrandConfig>(DEFAULT_BRAND);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [meta, setMeta] = useState<MetaResponse | null>(null);

  const [history, setHistory] = useState<IdentificationResult[]>([]);
  const [currentResult, setCurrentResult] = useState<IdentificationResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    applyM3ThemeToRoot(brand.seedColor, brand.darkMode);
    document.title = `${brand.appName} — ${brand.subtitle}`;
  }, [brand.seedColor, brand.darkMode, brand.appName, brand.subtitle]);

  useEffect(() => {
    fetchBrand()
      .then((cfg) => setBrand(cfg))
      .catch(() => {});
    fetchHealth()
      .then((h) => setHealth(h))
      .catch(() => {});
    fetchMeta()
      .then((m) => setMeta(m))
      .catch(() => {});
  }, []);

  const handleIdentifyFile = async (file: Blob, filename: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const audioUrl = URL.createObjectURL(file);
      const res = await identifyAudio(file, filename, {
        topK: brand.defaultTopK,
        numWindows: brand.defaultNumWindows,
        backend: brand.defaultBackend,
      });
      const enriched: IdentificationResult = {
        ...res,
        audioUrl,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      setCurrentResult(enriched);
      setHistory((prev) => [enriched, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Audio identification failed.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleRunBatch = async (files: File[]) => {
    const res = await identifyBatch(files, {
      topK: brand.defaultTopK,
      numWindows: brand.defaultNumWindows,
      backend: brand.defaultBackend,
    });
    if (res.results.length > 0) {
      setHistory((prev) => [...res.results, ...prev]);
      setCurrentResult(res.results[0]);
    }
    return res;
  };

  const handleDeleteResult = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
    if (currentResult?.id === id) {
      setCurrentResult(null);
    }
  };

  const handleSaveBrand = async (next: BrandConfig) => {
    const saved = await saveBrand(next);
    setBrand(saved);
  };

  const toggleDarkMode = () => {
    const next = { ...brand, darkMode: !brand.darkMode };
    setBrand(next);
    saveBrand(next).catch(() => {});
  };

  const todayFormatted = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  const orgInitials = brand.orgName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "ORG";

  return (
    <div className="app-shell">
      <SidebarNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onNewAnalysis={() => {
          setActiveTab("studio");
          window.setTimeout(() => fileInputRef.current?.click(), 40);
        }}
        brand={brand}
        health={health}
        historyCount={history.length}
        languageCount={meta?.language_count ?? 99}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <main className="main-pane">
        <header className="top-bar">
          <div className="top-bar-left">
            <button
              type="button"
              className="m3-icon-btn mobile-menu-btn"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={20} />
            </button>
            <div className="top-bar-title">
              <h2>{TAB_TITLES[activeTab]}</h2>
              <p>{todayFormatted}</p>
            </div>
          </div>

          <div className="top-bar-actions">
            <button
              type="button"
              className="m3-icon-btn"
              onClick={toggleDarkMode}
              aria-label={brand.darkMode ? "Switch to light mode" : "Switch to dark mode"}
              title={brand.darkMode ? "Light mode" : "Dark mode"}
            >
              {brand.darkMode ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <div className="org-pill">
              <span className="org-pill-avatar">{orgInitials}</span>
              <span>{brand.orgName}</span>
            </div>
          </div>
        </header>

        <div className="workspace-content">
          {activeTab === "studio" && (
            <StudioView
              brand={brand}
              currentResult={currentResult}
              history={history}
              isLoading={isLoading}
              error={error}
              onDismissError={() => setError(null)}
              onIdentifyFile={handleIdentifyFile}
              onSelectResult={(r) => setCurrentResult(r)}
              onDeleteResult={handleDeleteResult}
              fileInputRef={fileInputRef}
            />
          )}

          {activeTab === "batch" && (
            <BatchView
              onRunBatch={handleRunBatch}
              onInspectResult={(r) => {
                setCurrentResult(r);
                setActiveTab("studio");
              }}
            />
          )}

          {activeTab === "history" && (
            <HistoryView
              history={history}
              onInspect={(r) => {
                setCurrentResult(r);
                setActiveTab("studio");
              }}
              onDelete={handleDeleteResult}
              onClearAll={() => {
                setHistory([]);
                setCurrentResult(null);
              }}
            />
          )}

          {activeTab === "languages" && <LanguagesView meta={meta} />}

          {activeTab === "whitelabel" && (
            <WhiteLabelView
              brand={brand}
              health={health}
              onChangeBrand={setBrand}
              onSaveBrand={handleSaveBrand}
            />
          )}
        </div>
      </main>
    </div>
  );
}

export default App;
