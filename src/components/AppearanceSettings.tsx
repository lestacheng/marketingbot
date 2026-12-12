"use client";

import { useState } from "react";
import { COLOR_MODES, THEMES, findTheme, type ColorMode, type ThemeId } from "@/lib/appearance";
import { useAppearance } from "./ThemeProvider";

const MODE_LABELS: Record<ColorMode, string> = {
  system: "Follow system",
  light: "Light",
  dark: "Dark",
};

export function AppearanceSettings() {
  const { appearance, setMode, setTheme } = useAppearance();
  const [showThemes, setShowThemes] = useState(true);
  const current = findTheme(appearance.theme);

  return (
    <section className="set-card appearance-card">
      <div className="appear-row">
        <div className="appear-label">
          <strong>Light or dark</strong>
        </div>
        <div className="seg appear-seg" role="group" aria-label="Light or dark">
          {COLOR_MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={appearance.mode === mode}
              onClick={() => setMode(mode)}
            >
              {MODE_LABELS[mode]}
            </button>
          ))}
        </div>
      </div>

      <div className="appear-divider" />

      <div className="appear-row">
        <div className="appear-label">
          <strong>Theme</strong>
          <em>{current.label}</em>
        </div>
        <button type="button" className="theme-toggle-pill" onClick={() => setShowThemes((v) => !v)}>
          {showThemes ? "Hide themes" : "Show themes"}
        </button>
      </div>

      {showThemes ? (
        <div className="theme-grid" role="listbox" aria-label="Theme">
          {THEMES.map((theme) => {
            const selected = theme.id === appearance.theme;
            return (
              <button
                key={theme.id}
                type="button"
                role="option"
                aria-selected={selected}
                className={selected ? "theme-card selected" : "theme-card"}
                onClick={() => setTheme(theme.id as ThemeId)}
              >
                <span
                  className="theme-preview"
                  style={{ background: theme.preview.frame }}
                  aria-hidden="true"
                >
                  <span className="theme-preview-side" style={{ background: theme.preview.sidebar }}>
                    <i /><i /><i />
                  </span>
                  <span className="theme-preview-panel" style={{ background: theme.preview.panel }}>
                    <span className="theme-preview-content" style={{ background: theme.preview.content }} />
                    <span className="theme-preview-accent" style={{ background: theme.preview.accentBar }} />
                  </span>
                </span>
                <span className="theme-name">{theme.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
