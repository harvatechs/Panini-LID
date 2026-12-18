import React, { useRef, useState } from "react";
import { Check, Download, RotateCcw, Upload } from "lucide-react";
import { M3_PRESET_SEEDS } from "../theme/m3Theme";
import type { BrandConfig, HealthResponse } from "../types/api";

interface WhiteLabelViewProps {
  brand: BrandConfig;
  health: HealthResponse | null;
  onChangeBrand: (next: BrandConfig) => void;
  onSaveBrand: (next: BrandConfig) => Promise<void>;
}

export const WhiteLabelView: React.FC<WhiteLabelViewProps> = ({
  brand,
  health,
  onChangeBrand,
  onSaveBrand,
}) => {
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedNotice(false);
    try {
      await onSaveBrand(brand);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2600);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save brand configuration.");
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onChangeBrand({ ...brand, logoDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const exportBrandJson = () => {
    const blob = new Blob([JSON.stringify(brand, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "brand.config.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div className="result-grid">
        {/* Identity & Logo */}
        <div className="surface-card">
          <div className="surface-card-header">
            <h4>White-Label Identity</h4>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="field-group">
              <label className="field-label" htmlFor="wl-app-name">
                Application Name
              </label>
              <input
                id="wl-app-name"
                className="m3-input"
                value={brand.appName}
                onChange={(e) => onChangeBrand({ ...brand, appName: e.target.value })}
                required
                maxLength={60}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="wl-subtitle">
                Subtitle
              </label>
              <input
                id="wl-subtitle"
                className="m3-input"
                value={brand.subtitle}
                onChange={(e) => onChangeBrand({ ...brand, subtitle: e.target.value })}
                required
                maxLength={100}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="wl-org">
                Organization / Tenant Label
              </label>
              <input
                id="wl-org"
                className="m3-input"
                value={brand.orgName}
                onChange={(e) => onChangeBrand({ ...brand, orgName: e.target.value })}
                required
                maxLength={60}
              />
            </div>

            <div className="field-group">
              <span className="field-label">Brand Logo Mark</span>
              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <button
                  type="button"
                  className="m3-btn m3-btn-tonal"
                  onClick={() => logoInputRef.current?.click()}
                >
                  <Upload size={15} />
                  <span>Upload Logo</span>
                </button>
                {brand.logoDataUrl && (
                  <button
                    type="button"
                    className="m3-btn m3-btn-outlined"
                    onClick={() => onChangeBrand({ ...brand, logoDataUrl: null })}
                  >
                    <RotateCcw size={15} />
                    <span>Reset Monogram</span>
                  </button>
                )}
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    handleLogoUpload(e.target.files);
                    e.target.value = "";
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Material 3 Dynamic Color & Engine Defaults */}
        <div className="surface-card">
          <div className="surface-card-header">
            <h4>Material Design 3 Theme &amp; Engine</h4>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="field-group">
              <span className="field-label">M3 Tonal Seed Color</span>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                {M3_PRESET_SEEDS.map((preset) => (
                  <button
                    key={preset.hex}
                    type="button"
                    title={preset.name}
                    aria-label={`Select ${preset.name} seed color`}
                    onClick={() => onChangeBrand({ ...brand, seedColor: preset.hex })}
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 999,
                      border:
                        brand.seedColor.toLowerCase() === preset.hex.toLowerCase()
                          ? "3px solid var(--md-sys-color-on-surface)"
                          : "1px solid var(--md-sys-color-outline-variant)",
                      backgroundColor: preset.hex,
                      cursor: "pointer",
                    }}
                  />
                ))}
                <input
                  type="color"
                  aria-label="Custom seed color picker"
                  value={brand.seedColor}
                  onChange={(e) => onChangeBrand({ ...brand, seedColor: e.target.value })}
                  style={{ width: 38, height: 32, border: "none", background: "transparent", cursor: "pointer" }}
                />
                <span className="mono" style={{ fontSize: "0.82rem" }}>
                  {brand.seedColor.toUpperCase()}
                </span>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div className="field-group">
                <label className="field-label" htmlFor="wl-backend">
                  Inference Backend
                </label>
                <select
                  id="wl-backend"
                  className="m3-select"
                  value={brand.defaultBackend}
                  onChange={(e) =>
                    onChangeBrand({
                      ...brand,
                      defaultBackend: e.target.value as "torch" | "onnx",
                    })
                  }
                >
                  <option value="torch">PyTorch (SafeTensors)</option>
                  <option value="onnx" disabled={!health?.onnx_available}>
                    ONNX Runtime {!health?.onnx_available ? "(Not Installed)" : ""}
                  </option>
                </select>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="wl-windows">
                  Speech Windows (1–10)
                </label>
                <input
                  id="wl-windows"
                  type="number"
                  min={1}
                  max={10}
                  className="m3-input"
                  value={brand.defaultNumWindows}
                  onChange={(e) =>
                    onChangeBrand({
                      ...brand,
                      defaultNumWindows: Math.max(1, Math.min(10, Number(e.target.value) || 3)),
                    })
                  }
                />
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div className="field-group">
                <label className="field-label" htmlFor="wl-topk">
                  Top-K Candidates (1–20)
                </label>
                <input
                  id="wl-topk"
                  type="number"
                  min={1}
                  max={20}
                  className="m3-input"
                  value={brand.defaultTopK}
                  onChange={(e) =>
                    onChangeBrand({
                      ...brand,
                      defaultTopK: Math.max(1, Math.min(20, Number(e.target.value) || 5)),
                    })
                  }
                />
              </div>

              <div className="field-group" style={{ justifyContent: "flex-end" }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontSize: "0.88rem" }}>
                  <input
                    type="checkbox"
                    checked={brand.showReliabilityWarnings}
                    onChange={(e) =>
                      onChangeBrand({ ...brand, showReliabilityWarnings: e.target.checked })
                    }
                  />
                  <span>Show reliability advisories</span>
                </label>
              </div>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="m3-alert error" role="alert">
          {error}
        </div>
      )}

      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <button type="submit" className="m3-btn m3-btn-filled" disabled={saving}>
          {savedNotice ? <Check size={16} /> : null}
          <span>{saving ? "Saving..." : savedNotice ? "Saved to Config" : "Save White-Label Config"}</span>
        </button>
        <button type="button" className="m3-btn m3-btn-outlined" onClick={exportBrandJson}>
          <Download size={16} />
          <span>Export brand.config.json</span>
        </button>
      </div>
    </form>
  );
};
