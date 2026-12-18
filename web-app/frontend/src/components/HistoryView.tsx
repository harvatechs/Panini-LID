import React, { useMemo, useState } from "react";
import { Download, Search, Trash2 } from "lucide-react";
import type { IdentificationResult } from "../types/api";

interface HistoryViewProps {
  history: IdentificationResult[];
  onInspect: (result: IdentificationResult) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  history,
  onInspect,
  onDelete,
  onClearAll,
}) => {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "reliable" | "flagged">("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return history.filter((item) => {
      if (filter === "reliable" && !item.is_reliable) return false;
      if (filter === "flagged" && item.is_reliable) return false;
      if (!q) return true;
      return (
        item.filename.toLowerCase().includes(q) ||
        item.language.toLowerCase().includes(q) ||
        item.language_name.toLowerCase().includes(q)
      );
    });
  }, [history, query, filter]);

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `session-history-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div className="surface-card">
        <div className="surface-card-header" style={{ flexWrap: "wrap" }}>
          <div style={{ position: "relative", flex: "1 1 260px", maxWidth: 420 }}>
            <Search
              size={16}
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
              style={{ paddingLeft: 36 }}
              placeholder="Search filename, ISO code, or language..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {(["all", "reliable", "flagged"] as const).map((f) => (
              <button
                key={f}
                type="button"
                className={`m3-btn ${filter === f ? "m3-btn-filled" : "m3-btn-tonal"}`}
                style={{ padding: "8px 14px", fontSize: "0.82rem", textTransform: "capitalize" }}
                onClick={() => setFilter(f)}
              >
                {f}
              </button>
            ))}
            <button
              type="button"
              className="m3-btn m3-btn-outlined"
              disabled={filtered.length === 0}
              onClick={exportJson}
            >
              <Download size={15} />
              <span>Export JSON</span>
            </button>
            {history.length > 0 && (
              <button
                type="button"
                className="m3-btn m3-btn-tonal"
                onClick={onClearAll}
              >
                Clear All
              </button>
            )}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div style={{ textAlign: "center", padding: "32px 16px", color: "var(--md-sys-color-on-surface-variant)" }}>
            {history.length === 0
              ? "No identification runs recorded in this session yet."
              : "No runs match your current search or reliability filter."}
          </div>
        ) : (
          <div className="run-list">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="run-card"
                style={{ backgroundColor: "var(--md-sys-color-surface-container-lowest)" }}
              >
                <div className="run-card-left">
                  <div className="run-lang-tile">{item.language}</div>
                  <div className="run-card-info">
                    <div className="run-card-title">
                      {item.language_name} ({item.native_name})
                    </div>
                    <div className="run-card-sub">
                      {item.filename} · {(item.confidence * 100).toFixed(1)}% · margin{" "}
                      {(item.margin * 100).toFixed(1)}% · {item.latency_ms.toFixed(0)} ms
                    </div>
                  </div>
                </div>
                <div className="run-card-right">
                  <span className={`status-chip ${item.is_reliable ? "reliable" : "warning"}`}>
                    {item.is_reliable ? "Reliable" : "Flagged"}
                  </span>
                  <button
                    type="button"
                    className="m3-btn m3-btn-tonal"
                    style={{ padding: "7px 14px", fontSize: "0.8rem" }}
                    onClick={() => onInspect(item)}
                  >
                    Inspect
                  </button>
                  <button
                    type="button"
                    className="m3-icon-btn"
                    aria-label={`Delete ${item.filename}`}
                    onClick={() => onDelete(item.id)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
