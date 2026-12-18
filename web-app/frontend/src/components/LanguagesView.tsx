import React, { useMemo, useState } from "react";
import { AlertTriangle, Search } from "lucide-react";
import type { MetaResponse } from "../types/api";

interface LanguagesViewProps {
  meta: MetaResponse | null;
}

export const LanguagesView: React.FC<LanguagesViewProps> = ({ meta }) => {
  const [search, setSearch] = useState("");
  const [family, setFamily] = useState<string>("All");

  const languages = meta?.languages ?? [];

  const families = useMemo(() => {
    const set = new Set<string>(languages.map((l) => l.family));
    return ["All", ...Array.from(set).sort()];
  }, [languages]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return languages.filter((lang) => {
      if (family !== "All" && lang.family !== family) return false;
      if (!q) return true;
      return (
        lang.code.toLowerCase().includes(q) ||
        lang.name.toLowerCase().includes(q) ||
        lang.native.toLowerCase().includes(q) ||
        lang.family.toLowerCase().includes(q)
      );
    });
  }, [languages, search, family]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div className="surface-card">
        <div className="surface-card-header" style={{ flexWrap: "wrap" }}>
          <div>
            <h4>Supported Language Directory ({languages.length})</h4>
            <p style={{ margin: "4px 0 0", fontSize: "0.84rem", color: "var(--md-sys-color-on-surface-variant)" }}>
              Minimum reliability margin:{" "}
              <strong className="mono">
                {((meta?.reliability.min_margin ?? 0.25) * 100).toFixed(0)}%
              </strong>{" "}
              · Nordic confusable cluster flagged automatically:{" "}
              <span className="mono">
                {(meta?.reliability.always_unreliable_languages ?? ["no", "sv", "da"]).join(", ")}
              </span>
            </p>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <div style={{ position: "relative", width: 240 }}>
              <Search
                size={15}
                style={{
                  position: "absolute",
                  left: 12,
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "var(--md-sys-color-on-surface-variant)",
                }}
              />
              <input
                type="search"
                className="m3-input"
                style={{ paddingLeft: 34 }}
                placeholder="Search code or name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              className="m3-select"
              style={{ width: 170 }}
              value={family}
              onChange={(e) => setFamily(e.target.value)}
              aria-label="Filter by language family"
            >
              {families.map((fam) => (
                <option key={fam} value={fam}>
                  {fam}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="languages-grid">
          {filtered.map((lang) => (
            <div
              key={lang.code}
              className="lang-card"
              style={{ backgroundColor: "var(--md-sys-color-surface-container-lowest)" }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span className="iso-chip">{lang.code}</span>
                  <strong style={{ fontSize: "0.9rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {lang.name}
                  </strong>
                </div>
                <div style={{ fontSize: "0.78rem", color: "var(--md-sys-color-on-surface-variant)", marginTop: 4 }}>
                  {lang.native} · {lang.family}
                </div>
              </div>
              {lang.always_unreliable && (
                <span
                  className="status-chip warning"
                  title="Flagged as always unreliable due to Nordic acoustic overlap"
                >
                  <AlertTriangle size={12} />
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
