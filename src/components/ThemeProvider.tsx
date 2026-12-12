"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  applyAppearance,
  DEFAULT_MODE,
  DEFAULT_THEME,
  readAppearanceLocal,
  sanitizeAppearance,
  writeAppearanceLocal,
  type AppearanceSettings,
  type ColorMode,
  type ThemeId,
} from "@/lib/appearance";
import { api, useStudio } from "./studio-context";

type AppearanceContextValue = {
  appearance: AppearanceSettings;
  setMode: (mode: ColorMode) => void;
  setTheme: (theme: ThemeId) => void;
  setAppearance: (next: AppearanceSettings) => void;
};

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { data, reload, toast } = useStudio();
  const [appearance, setAppearanceState] = useState<AppearanceSettings>(() => readAppearanceLocal());

  useEffect(() => {
    applyAppearance(appearance);
    writeAppearanceLocal(appearance);
  }, [appearance]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (appearance.mode === "system") applyAppearance(appearance, mq.matches);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [appearance]);

  useEffect(() => {
    const saved = data?.settings?.appearance;
    if (!saved) return;
    const next = sanitizeAppearance(saved);
    setAppearanceState((prev) => {
      if (prev.mode === next.mode && prev.theme === next.theme) return prev;
      return next;
    });
  }, [data?.settings?.appearance?.mode, data?.settings?.appearance?.theme]);

  const persist = useCallback(
    async (next: AppearanceSettings) => {
      setAppearanceState(next);
      writeAppearanceLocal(next);
      applyAppearance(next);
      try {
        await api("/api/settings", {
          method: "PUT",
          body: JSON.stringify({ appearance: next }),
        });
        await reload();
      } catch {
        toast("Could not save appearance.");
      }
    },
    [reload, toast],
  );

  const value = useMemo<AppearanceContextValue>(
    () => ({
      appearance,
      setMode: (mode) => void persist({ ...appearance, mode }),
      setTheme: (theme) => void persist({ ...appearance, theme }),
      setAppearance: (next) => void persist(sanitizeAppearance(next)),
    }),
    [appearance, persist],
  );

  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

export function useAppearance() {
  const value = useContext(AppearanceContext);
  if (!value) {
    return {
      appearance: { mode: DEFAULT_MODE, theme: DEFAULT_THEME } as AppearanceSettings,
      setMode: (_mode: ColorMode) => undefined,
      setTheme: (_theme: ThemeId) => undefined,
      setAppearance: (_next: AppearanceSettings) => undefined,
    };
  }
  return value;
}
