/** Appearance: colour mode + named themes (accent + surface tint). */

export const COLOR_MODES = ["system", "light", "dark"] as const;
export type ColorMode = (typeof COLOR_MODES)[number];

export type ThemeId =
  | "midnight"
  | "atelier"
  | "foundry"
  | "lagoon"
  | "graphite"
  | "linen"
  | "dusk"
  | "daylight"
  | "meadow"
  | "pop"
  | "halloween"
  | "diwali"
  | "aurora"
  | "cinema";

export type SurfaceTokens = {
  canvas: string;
  canvasGlow1: string;
  canvasGlow2: string;
  canvasGlow3: string;
  card: string;
  cardBorder: string;
  sidebar: string;
  sidebarBorder: string;
  fill: string;
  fillStrong: string;
  ink: string;
  mute: string;
  faint: string;
  line: string;
  inverse: string;
  inverseInk: string;
  sheet: string;
  toast: string;
  shadow: string;
};

export type ThemeDef = {
  id: ThemeId;
  label: string;
  accent: string;
  previewDark: boolean;
  preview: {
    frame: string;
    sidebar: string;
    panel: string;
    content: string;
    accentBar: string;
  };
  light: SurfaceTokens;
  dark: SurfaceTokens;
};

const lightBase = (_accent: string, tint: Partial<SurfaceTokens> = {}): SurfaceTokens => ({
  canvas: "#ececf1",
  canvasGlow1: "#ffffff",
  canvasGlow2: "#d9e4ff",
  canvasGlow3: "#ffe6d2",
  card: "rgba(255, 255, 255, 0.84)",
  cardBorder: "rgba(255, 255, 255, 0.75)",
  sidebar: "rgba(255, 255, 255, 0.55)",
  sidebarBorder: "rgba(255, 255, 255, 0.7)",
  fill: "rgba(118, 118, 128, 0.12)",
  fillStrong: "rgba(118, 118, 128, 0.18)",
  ink: "#1d1d1f",
  mute: "#6e6e73",
  faint: "#8e8e93",
  line: "rgba(60, 60, 67, 0.12)",
  inverse: "#1d1d1f",
  inverseInk: "#ffffff",
  sheet: "rgba(255, 255, 255, 0.94)",
  toast: "rgba(28, 28, 30, 0.92)",
  shadow: "0 1px 2px rgba(0, 0, 0, 0.04), 0 12px 32px rgba(0, 0, 0, 0.06)",
  ...tint,
});

const darkBase = (_accent: string, tint: Partial<SurfaceTokens> = {}): SurfaceTokens => ({
  canvas: "#050505",
  canvasGlow1: "#121214",
  canvasGlow2: "#0e1016",
  canvasGlow3: "#121018",
  card: "rgba(18, 18, 20, 0.92)",
  cardBorder: "rgba(255, 255, 255, 0.08)",
  sidebar: "rgba(10, 10, 12, 0.96)",
  sidebarBorder: "rgba(255, 255, 255, 0.06)",
  fill: "rgba(118, 118, 128, 0.24)",
  fillStrong: "rgba(118, 118, 128, 0.36)",
  ink: "#f5f5f7",
  mute: "#a1a1a6",
  faint: "#8e8e93",
  line: "rgba(255, 255, 255, 0.1)",
  inverse: "#f5f5f7",
  inverseInk: "#1d1d1f",
  sheet: "rgba(28, 28, 32, 0.96)",
  toast: "rgba(245, 245, 247, 0.92)",
  shadow: "0 1px 2px rgba(0, 0, 0, 0.35), 0 16px 40px rgba(0, 0, 0, 0.45)",
  ...tint,
});

export const THEMES: ThemeDef[] = [
  {
    id: "midnight",
    label: "Midnight",
    accent: "#5b9cff",
    previewDark: true,
    preview: { frame: "#0b1220", sidebar: "#0f172a", panel: "#152038", content: "#1e2a44", accentBar: "#5b9cff" },
    light: lightBase("#5b9cff", {
      canvas: "#e8eef8",
      canvasGlow1: "#ffffff",
      canvasGlow2: "#c7d8f5",
      canvasGlow3: "#dce6f8",
    }),
    dark: darkBase("#5b9cff", {
      canvas: "#0b1220",
      canvasGlow1: "#132038",
      canvasGlow2: "#0f1a30",
      canvasGlow3: "#101828",
      card: "rgba(18, 28, 48, 0.9)",
      sidebar: "rgba(12, 18, 32, 0.95)",
    }),
  },
  {
    id: "atelier",
    label: "Atelier",
    accent: "#a85a3a",
    previewDark: false,
    preview: { frame: "#f3ebe0", sidebar: "#ebe0d2", panel: "#faf6f0", content: "#ffffff", accentBar: "#a85a3a" },
    light: lightBase("#a85a3a", {
      canvas: "#f3ebe0",
      canvasGlow1: "#fffaf4",
      canvasGlow2: "#ead7c4",
      canvasGlow3: "#f0e2d4",
    }),
    dark: darkBase("#d4896a", {
      canvas: "#1a1410",
      canvasGlow1: "#2a1e16",
      canvasGlow2: "#241810",
      canvasGlow3: "#201612",
      card: "rgba(36, 28, 22, 0.92)",
      sidebar: "rgba(28, 22, 18, 0.95)",
    }),
  },
  {
    id: "foundry",
    label: "Foundry",
    accent: "#e8873a",
    previewDark: true,
    preview: { frame: "#1a1410", sidebar: "#221a14", panel: "#2a2018", content: "#3a2c20", accentBar: "#e8873a" },
    light: lightBase("#c56a20", {
      canvas: "#f0e8e0",
      canvasGlow1: "#fff8f0",
      canvasGlow2: "#e8d0b8",
      canvasGlow3: "#f0dcc8",
    }),
    dark: darkBase("#e8873a", {
      canvas: "#16110e",
      canvasGlow1: "#2a1c12",
      canvasGlow2: "#241610",
      canvasGlow3: "#1e1410",
      card: "rgba(38, 28, 20, 0.92)",
      sidebar: "rgba(28, 20, 14, 0.95)",
    }),
  },
  {
    id: "lagoon",
    label: "Lagoon",
    accent: "#0d9488",
    previewDark: false,
    preview: { frame: "#e6f4f1", sidebar: "#d5ebe6", panel: "#f2faf8", content: "#ffffff", accentBar: "#0d9488" },
    light: lightBase("#0d9488", {
      canvas: "#e6f4f1",
      canvasGlow1: "#ffffff",
      canvasGlow2: "#b8e4dc",
      canvasGlow3: "#d4efe8",
    }),
    dark: darkBase("#2dd4bf", {
      canvas: "#0c1614",
      canvasGlow1: "#123028",
      canvasGlow2: "#0e2420",
      canvasGlow3: "#10221e",
      card: "rgba(18, 36, 32, 0.92)",
      sidebar: "rgba(12, 26, 24, 0.95)",
    }),
  },
  {
    id: "graphite",
    label: "Graphite",
    accent: "#6b8cae",
    previewDark: true,
    preview: { frame: "#1c1e22", sidebar: "#24262c", panel: "#2c2e34", content: "#3a3c44", accentBar: "#6b8cae" },
    light: lightBase("#4a6a8a", {
      canvas: "#e8eaee",
      canvasGlow1: "#ffffff",
      canvasGlow2: "#d0d6e0",
      canvasGlow3: "#dde0e6",
    }),
    dark: darkBase("#6b8cae", {
      canvas: "#141518",
      canvasGlow1: "#22242a",
      canvasGlow2: "#1a1c22",
      canvasGlow3: "#181a1e",
      card: "rgba(32, 34, 40, 0.92)",
      sidebar: "rgba(24, 26, 30, 0.95)",
    }),
  },
  {
    id: "linen",
    label: "Linen",
    accent: "#3b82f6",
    previewDark: false,
    preview: { frame: "#e8ecf2", sidebar: "#dce2ea", panel: "#f4f6f9", content: "#ffffff", accentBar: "#3b82f6" },
    light: lightBase("#3b82f6", {
      canvas: "#e8ecf2",
      canvasGlow1: "#ffffff",
      canvasGlow2: "#c8d4e8",
      canvasGlow3: "#dce4f0",
    }),
    dark: darkBase("#60a5fa", {
      canvas: "#10141c",
      canvasGlow1: "#1a2438",
      canvasGlow2: "#141c2c",
      canvasGlow3: "#121820",
      card: "rgba(22, 28, 40, 0.92)",
      sidebar: "rgba(16, 20, 30, 0.95)",
    }),
  },
  {
    id: "dusk",
    label: "Dusk",
    accent: "#a78bfa",
    previewDark: true,
    preview: { frame: "#1a1228", sidebar: "#221830", panel: "#2a1e3a", content: "#3a2a4e", accentBar: "#a78bfa" },
    light: lightBase("#7c5cbf", {
      canvas: "#eee8f4",
      canvasGlow1: "#faf8ff",
      canvasGlow2: "#d8c8ec",
      canvasGlow3: "#e8dcf0",
    }),
    dark: darkBase("#a78bfa", {
      canvas: "#140e1e",
      canvasGlow1: "#261838",
      canvasGlow2: "#1c1230",
      canvasGlow3: "#1a1028",
      card: "rgba(32, 24, 48, 0.92)",
      sidebar: "rgba(24, 16, 36, 0.95)",
    }),
  },
  {
    id: "daylight",
    label: "Daylight",
    accent: "#007aff",
    previewDark: false,
    preview: { frame: "#ececf1", sidebar: "#e4e4ea", panel: "#f7f7fa", content: "#ffffff", accentBar: "#007aff" },
    light: lightBase("#007aff"),
    dark: darkBase("#0a84ff", {
      canvas: "#000000",
      canvasGlow1: "#1c1c1e",
      canvasGlow2: "#12141a",
      canvasGlow3: "#18141a",
    }),
  },
  {
    id: "meadow",
    label: "Meadow",
    accent: "#34a853",
    previewDark: false,
    preview: { frame: "#e8f2e8", sidebar: "#d8e8d8", panel: "#f4faf4", content: "#ffffff", accentBar: "#34a853" },
    light: lightBase("#34a853", {
      canvas: "#e8f2e8",
      canvasGlow1: "#ffffff",
      canvasGlow2: "#c4e0c4",
      canvasGlow3: "#d8ecd8",
    }),
    dark: darkBase("#4ade80", {
      canvas: "#0e1610",
      canvasGlow1: "#1a2e1a",
      canvasGlow2: "#142414",
      canvasGlow3: "#122012",
      card: "rgba(22, 36, 24, 0.92)",
      sidebar: "rgba(16, 28, 18, 0.95)",
    }),
  },
  {
    id: "pop",
    label: "Pop",
    accent: "#8b5cf6",
    previewDark: false,
    preview: { frame: "#f5efe8", sidebar: "#ebe2d8", panel: "#faf6f2", content: "#ffffff", accentBar: "#8b5cf6" },
    light: lightBase("#8b5cf6", {
      canvas: "#f5efe8",
      canvasGlow1: "#fffaf6",
      canvasGlow2: "#e0d0f0",
      canvasGlow3: "#f0e4d8",
    }),
    dark: darkBase("#a78bfa", {
      canvas: "#16121a",
      canvasGlow1: "#2a1e38",
      canvasGlow2: "#201828",
      canvasGlow3: "#1c1624",
      card: "rgba(36, 28, 48, 0.92)",
      sidebar: "rgba(28, 22, 36, 0.95)",
    }),
  },
  {
    id: "halloween",
    label: "Halloween",
    accent: "#ff9f0a",
    previewDark: true,
    preview: { frame: "#1a0e20", sidebar: "#241428", panel: "#2e1834", content: "#3e2044", accentBar: "#ff9f0a" },
    light: lightBase("#c77000", {
      canvas: "#f4ebe0",
      canvasGlow1: "#fff8f0",
      canvasGlow2: "#f0d0a0",
      canvasGlow3: "#e8d0e0",
    }),
    dark: darkBase("#ff9f0a", {
      canvas: "#140a18",
      canvasGlow1: "#2e1430",
      canvasGlow2: "#24101e",
      canvasGlow3: "#1e0e22",
      card: "rgba(40, 22, 48, 0.92)",
      sidebar: "rgba(30, 16, 36, 0.95)",
    }),
  },
  {
    id: "diwali",
    label: "Diwali",
    accent: "#f59e0b",
    previewDark: true,
    preview: { frame: "#1a1024", sidebar: "#241830", panel: "#30203c", content: "#402850", accentBar: "#f59e0b" },
    light: lightBase("#d97706", {
      canvas: "#f4ece4",
      canvasGlow1: "#fffaf4",
      canvasGlow2: "#f0d8a8",
      canvasGlow3: "#e8d4f0",
    }),
    dark: darkBase("#fbbf24", {
      canvas: "#140e1c",
      canvasGlow1: "#2e1c30",
      canvasGlow2: "#241628",
      canvasGlow3: "#1e1224",
      card: "rgba(40, 28, 52, 0.92)",
      sidebar: "rgba(30, 20, 40, 0.95)",
    }),
  },
  {
    id: "aurora",
    label: "Aurora",
    accent: "#22c55e",
    previewDark: true,
    preview: { frame: "#0c1814", sidebar: "#12241c", panel: "#1a3026", content: "#244034", accentBar: "#22c55e" },
    light: lightBase("#16a34a", {
      canvas: "#e6f0e8",
      canvasGlow1: "#f4fff6",
      canvasGlow2: "#b8e0c8",
      canvasGlow3: "#d0e8d8",
    }),
    dark: darkBase("#4ade80", {
      canvas: "#0a1410",
      canvasGlow1: "#143024",
      canvasGlow2: "#0e2418",
      canvasGlow3: "#0c2016",
      card: "rgba(18, 40, 30, 0.92)",
      sidebar: "rgba(12, 28, 20, 0.95)",
    }),
  },
  {
    id: "cinema",
    label: "Cinema",
    accent: "#dfff00",
    previewDark: true,
    preview: { frame: "#050505", sidebar: "#0a0a0a", panel: "#141414", content: "#1c1c1c", accentBar: "#dfff00" },
    light: lightBase("#b8d600", {
      canvas: "#f2f3ee",
      canvasGlow1: "#ffffff",
      canvasGlow2: "#e4ecc0",
      canvasGlow3: "#ece8d8",
    }),
    dark: darkBase("#dfff00", {
      canvas: "#050505",
      canvasGlow1: "#12140a",
      canvasGlow2: "#0e1008",
      canvasGlow3: "#101208",
      card: "rgba(16, 16, 16, 0.94)",
      cardBorder: "rgba(255, 255, 255, 0.08)",
      sidebar: "rgba(8, 8, 8, 0.98)",
      sidebarBorder: "rgba(255, 255, 255, 0.06)",
      fill: "rgba(255, 255, 255, 0.08)",
      fillStrong: "rgba(255, 255, 255, 0.12)",
    }),
  },
];

export const DEFAULT_THEME: ThemeId = "daylight";
export const DEFAULT_MODE: ColorMode = "system";

export type AppearanceSettings = {
  mode: ColorMode;
  theme: ThemeId;
};

export function findTheme(id: string | undefined | null): ThemeDef {
  return THEMES.find((t) => t.id === id) ?? THEMES.find((t) => t.id === DEFAULT_THEME)!;
}

export function isThemeId(value: string): value is ThemeId {
  return THEMES.some((t) => t.id === value);
}

export function isColorMode(value: string): value is ColorMode {
  return (COLOR_MODES as readonly string[]).includes(value);
}

export function sanitizeAppearance(input: unknown): AppearanceSettings {
  const raw = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const mode = typeof raw.mode === "string" && isColorMode(raw.mode) ? raw.mode : DEFAULT_MODE;
  const theme = typeof raw.theme === "string" && isThemeId(raw.theme) ? raw.theme : DEFAULT_THEME;
  return { mode, theme };
}

export function resolveScheme(mode: ColorMode, prefersDark: boolean): "light" | "dark" {
  if (mode === "light") return "light";
  if (mode === "dark") return "dark";
  return prefersDark ? "dark" : "light";
}

const LS_MODE = "lumen-appearance-mode";
const LS_THEME = "lumen-appearance-theme";

export function readAppearanceLocal(): AppearanceSettings {
  if (typeof window === "undefined") return { mode: DEFAULT_MODE, theme: DEFAULT_THEME };
  try {
    const mode = localStorage.getItem(LS_MODE);
    const theme = localStorage.getItem(LS_THEME);
    return sanitizeAppearance({ mode, theme });
  } catch {
    return { mode: DEFAULT_MODE, theme: DEFAULT_THEME };
  }
}

export function writeAppearanceLocal(settings: AppearanceSettings) {
  try {
    localStorage.setItem(LS_MODE, settings.mode);
    localStorage.setItem(LS_THEME, settings.theme);
  } catch {
    /* ignore */
  }
}

export function applyAppearance(settings: AppearanceSettings, prefersDark?: boolean) {
  if (typeof document === "undefined") return;
  const dark =
    prefersDark ??
    (typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const scheme = resolveScheme(settings.mode, dark);
  const theme = findTheme(settings.theme);
  const surface = scheme === "dark" ? theme.dark : theme.light;
  const root = document.documentElement;
  root.dataset.theme = theme.id;
  root.dataset.mode = settings.mode;
  root.dataset.scheme = scheme;
  root.style.colorScheme = scheme;
  root.style.setProperty("--accent", theme.accent);
  root.style.setProperty("--blue", theme.accent);
  root.style.setProperty("--ink", surface.ink);
  root.style.setProperty("--mute", surface.mute);
  root.style.setProperty("--faint", surface.faint);
  root.style.setProperty("--line", surface.line);
  root.style.setProperty("--canvas", surface.canvas);
  root.style.setProperty("--canvas-glow-1", surface.canvasGlow1);
  root.style.setProperty("--canvas-glow-2", surface.canvasGlow2);
  root.style.setProperty("--canvas-glow-3", surface.canvasGlow3);
  root.style.setProperty("--card", surface.card);
  root.style.setProperty("--card-border", surface.cardBorder);
  root.style.setProperty("--sidebar", surface.sidebar);
  root.style.setProperty("--sidebar-border", surface.sidebarBorder);
  root.style.setProperty("--fill", surface.fill);
  root.style.setProperty("--fill-strong", surface.fillStrong);
  root.style.setProperty("--inverse", surface.inverse);
  root.style.setProperty("--inverse-ink", surface.inverseInk);
  root.style.setProperty("--sheet", surface.sheet);
  root.style.setProperty("--toast", surface.toast);
  root.style.setProperty("--shadow", surface.shadow);
  root.style.setProperty("--green", scheme === "dark" ? "#30d158" : "#248a3d");
  root.style.setProperty("--orange", scheme === "dark" ? "#ff9f0a" : "#c93400");
  root.style.setProperty("--red", scheme === "dark" ? "#ff453a" : "#d70015");
  root.style.setProperty("--seg-on", scheme === "dark" ? "rgba(255,255,255,0.14)" : "#ffffff");
  root.style.setProperty("--prompt-bg", scheme === "dark" ? "rgba(118,118,128,0.24)" : "#f2f2f7");
  root.style.setProperty("--asset-bg", scheme === "dark" ? "#2c2c2e" : "#e5e5ea");
}

export const APPEARANCE_BOOT_SCRIPT =
  '(function(){try{var m=localStorage.getItem("lumen-appearance-mode")||"system";var t=localStorage.getItem("lumen-appearance-theme")||"daylight";var dark=window.matchMedia("(prefers-color-scheme: dark)").matches;var scheme=m==="light"?"light":m==="dark"?"dark":(dark?"dark":"light");var r=document.documentElement;r.dataset.theme=t;r.dataset.mode=m;r.dataset.scheme=scheme;r.style.colorScheme=scheme;}catch(e){}})();';
