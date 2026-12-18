import {
  argbFromHex,
  hexFromArgb,
  themeFromSourceColor,
} from "@material/material-color-utilities";

export interface M3ColorTokens {
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondary: string;
  onSecondary: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  tertiary: string;
  onTertiary: string;
  tertiaryContainer: string;
  onTertiaryContainer: string;
  error: string;
  onError: string;
  errorContainer: string;
  onErrorContainer: string;
  background: string;
  onBackground: string;
  surface: string;
  onSurface: string;
  surfaceVariant: string;
  onSurfaceVariant: string;
  surfaceContainerLowest: string;
  surfaceContainerLow: string;
  surfaceContainer: string;
  surfaceContainerHigh: string;
  surfaceContainerHighest: string;
  outline: string;
  outlineVariant: string;
  inverseSurface: string;
  inverseOnSurface: string;
  inversePrimary: string;
}

export function generateM3Tokens(seedHex: string, isDark: boolean): M3ColorTokens {
  const safeHex = /^#[0-9A-Fa-f]{6}$/.test(seedHex) ? seedHex : "#4F46E5";
  const theme = themeFromSourceColor(argbFromHex(safeHex));
  const scheme = isDark ? theme.schemes.dark : theme.schemes.light;
  const n = theme.palettes.neutral;

  return {
    primary: hexFromArgb(scheme.primary),
    onPrimary: hexFromArgb(scheme.onPrimary),
    primaryContainer: hexFromArgb(scheme.primaryContainer),
    onPrimaryContainer: hexFromArgb(scheme.onPrimaryContainer),
    secondary: hexFromArgb(scheme.secondary),
    onSecondary: hexFromArgb(scheme.onSecondary),
    secondaryContainer: hexFromArgb(scheme.secondaryContainer),
    onSecondaryContainer: hexFromArgb(scheme.onSecondaryContainer),
    tertiary: hexFromArgb(scheme.tertiary),
    onTertiary: hexFromArgb(scheme.onTertiary),
    tertiaryContainer: hexFromArgb(scheme.tertiaryContainer),
    onTertiaryContainer: hexFromArgb(scheme.onTertiaryContainer),
    error: hexFromArgb(scheme.error),
    onError: hexFromArgb(scheme.onError),
    errorContainer: hexFromArgb(scheme.errorContainer),
    onErrorContainer: hexFromArgb(scheme.onErrorContainer),
    background: hexFromArgb(scheme.background),
    onBackground: hexFromArgb(scheme.onBackground),
    surface: hexFromArgb(n.tone(isDark ? 6 : 98)),
    onSurface: hexFromArgb(scheme.onSurface),
    surfaceVariant: hexFromArgb(scheme.surfaceVariant),
    onSurfaceVariant: hexFromArgb(scheme.onSurfaceVariant),
    surfaceContainerLowest: hexFromArgb(n.tone(isDark ? 4 : 100)),
    surfaceContainerLow: hexFromArgb(n.tone(isDark ? 10 : 96)),
    surfaceContainer: hexFromArgb(n.tone(isDark ? 12 : 94)),
    surfaceContainerHigh: hexFromArgb(n.tone(isDark ? 17 : 92)),
    surfaceContainerHighest: hexFromArgb(n.tone(isDark ? 22 : 90)),
    outline: hexFromArgb(scheme.outline),
    outlineVariant: hexFromArgb(scheme.outlineVariant),
    inverseSurface: hexFromArgb(scheme.inverseSurface),
    inverseOnSurface: hexFromArgb(scheme.inverseOnSurface),
    inversePrimary: hexFromArgb(scheme.inversePrimary),
  };
}

export function applyM3ThemeToRoot(seedHex: string, isDark: boolean): void {
  const tokens = generateM3Tokens(seedHex, isDark);
  const root = document.documentElement;
  root.setAttribute("data-theme", isDark ? "dark" : "light");

  const map: Record<keyof M3ColorTokens, string> = {
    primary: "--md-sys-color-primary",
    onPrimary: "--md-sys-color-on-primary",
    primaryContainer: "--md-sys-color-primary-container",
    onPrimaryContainer: "--md-sys-color-on-primary-container",
    secondary: "--md-sys-color-secondary",
    onSecondary: "--md-sys-color-on-secondary",
    secondaryContainer: "--md-sys-color-secondary-container",
    onSecondaryContainer: "--md-sys-color-on-secondary-container",
    tertiary: "--md-sys-color-tertiary",
    onTertiary: "--md-sys-color-on-tertiary",
    tertiaryContainer: "--md-sys-color-tertiary-container",
    onTertiaryContainer: "--md-sys-color-on-tertiary-container",
    error: "--md-sys-color-error",
    onError: "--md-sys-color-on-error",
    errorContainer: "--md-sys-color-error-container",
    onErrorContainer: "--md-sys-color-on-error-container",
    background: "--md-sys-color-background",
    onBackground: "--md-sys-color-on-background",
    surface: "--md-sys-color-surface",
    onSurface: "--md-sys-color-on-surface",
    surfaceVariant: "--md-sys-color-surface-variant",
    onSurfaceVariant: "--md-sys-color-on-surface-variant",
    surfaceContainerLowest: "--md-sys-color-surface-container-lowest",
    surfaceContainerLow: "--md-sys-color-surface-container-low",
    surfaceContainer: "--md-sys-color-surface-container",
    surfaceContainerHigh: "--md-sys-color-surface-container-high",
    surfaceContainerHighest: "--md-sys-color-surface-container-highest",
    outline: "--md-sys-color-outline",
    outlineVariant: "--md-sys-color-outline-variant",
    inverseSurface: "--md-sys-color-inverse-surface",
    inverseOnSurface: "--md-sys-color-inverse-on-surface",
    inversePrimary: "--md-sys-color-inverse-primary",
  };

  (Object.keys(map) as Array<keyof M3ColorTokens>).forEach((key) => {
    root.style.setProperty(map[key], tokens[key]);
  });
}

export const M3_PRESET_SEEDS = [
  { name: "Indigo", hex: "#4F46E5" },
  { name: "Cobalt", hex: "#1D4ED8" },
  { name: "Teal", hex: "#0F766E" },
  { name: "Emerald", hex: "#047857" },
  { name: "Amber", hex: "#B45309" },
  { name: "Crimson", hex: "#BE123C" },
];
