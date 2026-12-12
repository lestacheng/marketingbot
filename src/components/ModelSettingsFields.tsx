"use client";

import type { MediaModel, ModelSettings, SettingValue } from "@/lib/media/models";

export function ModelSettingsFields({
  model,
  values,
  onChange,
  disabled,
}: {
  model: MediaModel;
  values: ModelSettings;
  onChange: (key: string, value: SettingValue) => void;
  disabled?: boolean;
}) {
  if (model.settings.length === 0) {
    return <p className="set-note">This model has no extra settings.</p>;
  }
  return (
    <div className="set-fields">
      {model.settings.map((setting) => {
        const value = values[setting.key] ?? setting.default;
        if (setting.type === "choice") {
          return (
            <div className="set-row" key={setting.key}>
              <span className="set-label">{setting.label}</span>
              <div className="seg set-seg" role="group" aria-label={setting.label}>
                {setting.options.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={value === option.value}
                    disabled={disabled}
                    onClick={() => onChange(setting.key, option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          );
        }
        if (setting.type === "toggle") {
          const on = Boolean(value);
          return (
            <div className="set-row" key={setting.key}>
              <span className="set-label">{setting.label}</span>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={setting.label}
                className={on ? "switch on" : "switch"}
                disabled={disabled}
                onClick={() => onChange(setting.key, !on)}
              >
                <i />
              </button>
            </div>
          );
        }
        const n = typeof value === "number" ? value : Number(value);
        return (
          <div className="set-row" key={setting.key}>
            <span className="set-label">{setting.label}</span>
            <div className="set-slider">
              <input
                type="range"
                min={setting.min}
                max={setting.max}
                step={1}
                value={n}
                disabled={disabled}
                aria-label={setting.label}
                onChange={(event) => onChange(setting.key, Number(event.target.value))}
              />
              <output>
                {n}
                {setting.unit ? ` ${setting.unit}` : "s"}
              </output>
            </div>
          </div>
        );
      })}
    </div>
  );
}
