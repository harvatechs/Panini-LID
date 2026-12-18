import React from "react";
import {
  Activity,
  History,
  Languages,
  Layers,
  Mic,
  Palette,
  Plus,
  X,
} from "lucide-react";
import type { BrandConfig, HealthResponse } from "../types/api";

export type NavTab = "studio" | "batch" | "history" | "languages" | "whitelabel";

interface SidebarNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onNewAnalysis: () => void;
  brand: BrandConfig;
  health: HealthResponse | null;
  historyCount: number;
  languageCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  activeTab,
  onSelectTab,
  onNewAnalysis,
  brand,
  health,
  historyCount,
  languageCount,
  mobileOpen,
  onCloseMobile,
}) => {
  const initials = brand.appName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "ID";

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ReactNode;
    badge?: string | number;
  }> = [
    { id: "studio", label: "Studio", icon: <Mic size={18} /> },
    { id: "batch", label: "Batch Queue", icon: <Layers size={18} /> },
    {
      id: "history",
      label: "History",
      icon: <History size={18} />,
      badge: historyCount > 0 ? historyCount : undefined,
    },
    {
      id: "languages",
      label: "Languages",
      icon: <Languages size={18} />,
      badge: languageCount || 99,
    },
    { id: "whitelabel", label: "White-Label", icon: <Palette size={18} /> },
  ];

  return (
    <aside className={`nav-rail ${mobileOpen ? "open" : ""}`} aria-label="Primary navigation">
      <div className="brand-lockup">
        <div className="brand-mark" aria-hidden="true">
          {brand.logoDataUrl ? (
            <img src={brand.logoDataUrl} alt={brand.appName} />
          ) : (
            initials
          )}
        </div>
        <div className="brand-text" style={{ flex: 1, minWidth: 0 }}>
          <h1 style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {brand.appName}
          </h1>
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {brand.subtitle}
          </span>
        </div>
        {mobileOpen && (
          <button
            type="button"
            className="m3-icon-btn"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        )}
      </div>

      <button
        type="button"
        className="m3-fab-extended"
        onClick={() => {
          onNewAnalysis();
          onCloseMobile();
        }}
      >
        <span>Identify Audio</span>
        <Plus size={20} />
      </button>

      <nav className="nav-list">
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${isActive ? "active" : ""}`}
              onClick={() => {
                onSelectTab(item.id);
                onCloseMobile();
              }}
              aria-current={isActive ? "page" : undefined}
            >
              <span className="nav-item-left">
                {item.icon}
                <span>{item.label}</span>
              </span>
              {item.badge !== undefined && <span className="nav-badge tabular">{item.badge}</span>}
            </button>
          );
        })}
      </nav>

      <div className="rail-footer-card">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span className="rail-footer-title">Inference Engine</span>
          <Activity
            size={16}
            style={{
              color:
                health?.status === "ok"
                  ? "var(--md-sys-color-primary)"
                  : "var(--md-sys-color-error)",
            }}
          />
        </div>
        <div className="rail-footer-sub">
          {health?.status === "ok" ? (
            <>
              Backend: <strong className="mono">{brand.defaultBackend.toUpperCase()}</strong>
              <br />
              16 kHz · {brand.defaultNumWindows} windows · Top-{brand.defaultTopK}
            </>
          ) : (
            "Connecting to local inference API..."
          )}
        </div>
        <button
          type="button"
          className="m3-btn m3-btn-tonal"
          style={{ width: "100%", padding: "8px 12px", fontSize: "0.8rem" }}
          onClick={() => {
            onSelectTab("whitelabel");
            onCloseMobile();
          }}
        >
          Configure Engine &amp; Brand
        </button>
      </div>
    </aside>
  );
};
