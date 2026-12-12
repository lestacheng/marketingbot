"use client";

import { useEffect, useState } from "react";
import type { Kind } from "@/lib/creative";
import {
  DEFAULT_IMAGE_MODEL,
  DEFAULT_VIDEO_MODEL,
  defaultSettings,
  findModel,
  modelsFor,
  type ModelSettings,
  type SettingValue,
} from "@/lib/media/models";
import type { Bootstrap } from "@/lib/types";
import { AppearanceSettings } from "./AppearanceSettings";
import { ConnectionSettings } from "./ConnectionSettings";
import { ModelIcon } from "./ModelIcon";
import { ModelSettingsFields } from "./ModelSettingsFields";
import { api, modeLabel, useStudio } from "./studio-context";

type Saved = Bootstrap["settings"];


function IgHandleField() {
  const { data, reload, toast } = useStudio();
  const [value, setValue] = useState(data?.settings.instagramHandle ?? "");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setValue(data?.settings.instagramHandle ?? "");
  }, [data?.settings.instagramHandle]);
  async function save() {
    setSaving(true);
    try {
      const clean = value.trim().replace(/^@+/, "").slice(0, 64);
      await api("/api/settings", { method: "PUT", body: JSON.stringify({ instagramHandle: clean }) });
      setValue(clean);
      await reload();
      toast(clean ? "Instagram preview name saved." : "Cleared the preview name.");
    } catch {
      toast("Could not save that name.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="ig-handle-edit">
      <label>
        Username
        <input
          type="text"
          value={value}
          placeholder="your_username"
          aria-label="Instagram username for preview"
          onChange={(event) => setValue(event.target.value)}
        />
      </label>
      <button type="button" className="chip-btn" disabled={saving} onClick={() => void save()}>
        {saving ? "Saving…" : "Save"}
      </button>
    </div>
  );
}

export function SettingsScreen() {
  const { data, reload, toast } = useStudio();
  const [saved, setSaved] = useState<Saved | null>(data?.settings ?? null);
  const [tab, setTab] = useState<Kind>("image");
  const [editing, setEditing] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data?.settings) setSaved(data.settings);
  }, [data?.settings]);

  async function save(patch: Partial<Saved>) {
    setSaving(true);
    try {
      const next = await api<Saved>("/api/settings", { method: "PUT", body: JSON.stringify(patch) });
      setSaved(next);
      await reload();
    } catch {
      toast("Could not save those settings.");
    } finally {
      setSaving(false);
    }
  }

  const imageModel = findModel(saved?.imageModel) ?? findModel(DEFAULT_IMAGE_MODEL)!;
  const videoModel = findModel(saved?.videoModel) ?? findModel(DEFAULT_VIDEO_MODEL)!;
  const current = tab === "video" ? videoModel : imageModel;
  const shown = findModel(editing) && findModel(editing)!.kind === tab ? findModel(editing)! : current;
  const values: ModelSettings = saved?.models?.[shown.id] ?? defaultSettings(shown);
  const mode = data?.mode;

  function changeSetting(key: string, value: SettingValue) {
    const next = { ...values, [key]: value };
    setSaved((prev) => {
      if (prev) return { ...prev, models: { ...prev.models, [shown.id]: next } };
      return {
        imageModel: imageModel.id,
        videoModel: videoModel.id,
        models: { [shown.id]: next },
        appearance: { mode: "system" as const, theme: "cinema" as const },
        captionStyle: data?.settings.captionStyle ?? { language: "en" as const, tone: "warm" as const, length: "medium" as const, brandVoice: "" },
        instagramHandle: data?.settings.instagramHandle ?? "",
      };
    });
    void save({ models: { [shown.id]: next } });
  }

  return (
    <main className="page settings-page">
      <p className="page-kicker">Lumen</p>
      <h1>Settings</h1>
      <p className="lede">Pick how Lumen looks, connect Higgsfield, Composio and your AI assistant, then choose the default model for images and clips.</p>

      <h2 className="set-section-title">Appearance</h2>
      <AppearanceSettings />

      <section className="set-card" data-testid="ig-handle-settings">
        <div className="set-card-head">
          <h2>Instagram preview name</h2>
        </div>
        <p className="set-note">
          Used in the Instagram preview when your connected account does not share a username. Nothing is posted.
        </p>
        <IgHandleField />
      </section>

      <ConnectionSettings />

      <section className="set-card">
        <div className="set-card-head">
          <h2>AI generator</h2>
          {mode ? <span className={mode.generation === "live" ? "pill live" : "pill"}>{modeLabel(mode)}</span> : null}
        </div>
        <p className="set-note">
          {!mode
            ? "Checking the connection."
            : mode.generator === "higgsfield" && mode.generation === "live"
              ? "Connected to Higgsfield. Each generation uses your Higgsfield API balance."
              : "Preview mode. Add your Higgsfield API key under Connections above to make real media."}
        </p>
      </section>

      <section className="set-card">
        <div className="set-card-head">
          <h2>Models</h2>
          <div className="seg" role="group" aria-label="Model type">
            {(["image", "video"] as const).map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={tab === item}
                onClick={() => {
                  setTab(item);
                  setEditing(null);
                }}
              >
                {item === "image" ? "Image" : "Video"}
              </button>
            ))}
          </div>
        </div>
        <p className="set-note">
          Tap a model to see its settings. The one marked Default is what the composer starts with, and you can switch models in the composer too.
        </p>
        <div className="model-list">
          {modelsFor(tab).map((model) => {
            const isDefault = model.id === current.id;
            const isShown = model.id === shown.id;
            return (
              <div key={model.id} className="model-block">
                <button
                  type="button"
                  aria-expanded={isShown}
                  className={isDefault ? "model-row active" : "model-row"}
                  disabled={saving}
                  onClick={() => setEditing(model.id)}
                >
                  <ModelIcon modelId={model.id} />
                  <span className="model-text">
                    <strong>{model.label}</strong>
                    <em>{model.maker}</em>
                    <span>{model.blurb}</span>
                  </span>
                  {isDefault ? <span className="default-tag">Default</span> : null}
                </button>
                {isShown ? (
                  <div className="model-inline-settings">
                    <div className="set-card-head">
                      <h3>{model.label} settings</h3>
                      {isDefault ? (
                        <span className="set-maker">{model.maker}</span>
                      ) : (
                        <button
                          type="button"
                          className="text-btn"
                          disabled={saving}
                          onClick={() => void save(tab === "video" ? { videoModel: model.id } : { imageModel: model.id })}
                        >
                          Make default
                        </button>
                      )}
                    </div>
                    <ModelSettingsFields model={model} values={values} onChange={changeSetting} disabled={saving} />
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      <section className="set-card">
        <div className="set-card-head">
          <h2>Not in this list</h2>
        </div>
        <p className="set-note">
          Nano Banana is in the Higgsfield app, but Higgsfield does not offer it through the developer API that Lumen uses.
          GPT Image 2 is here, through Higgsfield&apos;s Marketing Studio.
        </p>
      </section>
    </main>
  );
}
