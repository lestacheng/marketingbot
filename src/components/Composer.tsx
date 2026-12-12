"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ASPECTS, STYLES, type AspectId, type Kind, type StyleId } from "@/lib/creative";
import {
  DEFAULT_EDIT_MODEL,
  DEFAULT_IMAGE_MODEL,
  DEFAULT_VIDEO_MODEL,
  defaultSettings,
  findModel,
  modelAcceptsImages,
  type MediaModel,
  type ModelSettings,
  type SettingValue,
} from "@/lib/media/models";
import { uniqueTagIds } from "@/lib/prompt-tags";
import type { AssetDTO } from "@/lib/types";
import { GeneratingPreview } from "./GeneratingPreview";
import { MediaThumb } from "./MediaThumb";
import { ModelIcon } from "./ModelIcon";
import { ModelPicker } from "./ModelPicker";
import { PromptTagEditor } from "./PromptTagEditor";
import { api, modeLabel, useStudio } from "./studio-context";

type ChipId = "model" | "aspect" | "style" | string;
type Mode = "image" | "video" | "edit";

function ChipPopover({
  open,
  onClose,
  children,
  align = "left",
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  align?: "left" | "right";
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    function onPointer(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose();
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onPointer);
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div ref={ref} className={align === "right" ? "chip-pop align-right" : "chip-pop"} role="dialog">
      {children}
    </div>
  );
}

function settingChipLabel(model: MediaModel, values: ModelSettings, key: string) {
  const setting = model.settings.find((s) => s.key === key);
  if (!setting) return key;
  const value = values[key] ?? setting.default;
  if (setting.type === "toggle") return value ? setting.label : "No " + setting.label.toLowerCase();
  if (setting.type === "number") return String(value) + (setting.unit ? setting.unit : "s");
  if (setting.type === "choice") {
    const opt = setting.options.find((o) => o.value === value);
    return opt?.label ?? String(value);
  }
  return String(value);
}

export function Composer() {
  const { data, reload, toast } = useStudio();
  const [mode, setMode] = useState<Mode>("image");
  const [prompt, setPrompt] = useState("");
  const [style, setStyle] = useState<StyleId>("cinematic");
  const [aspect, setAspect] = useState<AspectId>("4:5");
  const [busy, setBusy] = useState(false);
  const [promptBusy, setPromptBusy] = useState(false);
  const [promptNote, setPromptNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refIds, setRefIds] = useState<string[]>([]);
  const [libOpen, setLibOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const studioMode = data?.mode;
  const saved = data?.settings;
  const [imageModel, setImageModel] = useState(DEFAULT_IMAGE_MODEL);
  const [videoModel, setVideoModel] = useState(DEFAULT_VIDEO_MODEL);
  const [editModel, setEditModel] = useState(DEFAULT_EDIT_MODEL);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [openChip, setOpenChip] = useState<ChipId | null>(null);
  const [localModels, setLocalModels] = useState<Record<string, ModelSettings>>({});

  useEffect(() => {
    if (!saved) return;
    setImageModel(saved.imageModel);
    setVideoModel(saved.videoModel);
    setLocalModels(saved.models ?? {});
  }, [saved?.imageModel, saved?.videoModel, saved?.models]);

  const kind: Kind = mode === "video" ? "video" : "image";
  const editing = mode === "edit";
  const modelId = editing ? editModel : kind === "video" ? videoModel : imageModel;
  const model = findModel(modelId) ?? findModel(editing ? DEFAULT_EDIT_MODEL : kind === "video" ? DEFAULT_VIDEO_MODEL : DEFAULT_IMAGE_MODEL)!;
  const modelValues: ModelSettings = localModels[model.id] ?? saved?.models?.[model.id] ?? defaultSettings(model);

  const tagged = uniqueTagIds(prompt);
  const allRefIds = useMemo(() => [...new Set([...refIds, ...tagged])], [refIds, tagged]);
  const maxImages = model.refs?.maxImages;

  async function chooseModel(id: string) {
    if (editing) setEditModel(id);
    else if (kind === "video") setVideoModel(id);
    else setImageModel(id);
    if (!editing) {
      try {
        await api("/api/settings", {
          method: "PUT",
          body: JSON.stringify(kind === "video" ? { videoModel: id } : { imageModel: id }),
        });
        await reload();
      } catch {
        toast("Could not remember that model.");
      }
    }
  }

  async function saveModelSetting(key: string, value: SettingValue) {
    const next = { ...modelValues, [key]: value };
    setLocalModels((prev) => ({ ...prev, [model.id]: next }));
    try {
      await api("/api/settings", {
        method: "PUT",
        body: JSON.stringify({ models: { [model.id]: next } }),
      });
      await reload();
    } catch {
      toast("Could not save that setting.");
    }
  }

  async function improvePrompt() {
    if (prompt.trim().length < 3) {
      setError("Write a short description first, then tap Improve prompt.");
      return;
    }
    setPromptBusy(true);
    setPromptNote(null);
    setError(null);
    try {
      const result = await api<{ prompt: string; note?: string }>("/api/prompt-help", {
        method: "POST",
        body: JSON.stringify({ prompt, kind, style, aspectRatio: aspect }),
      });
      setPrompt(result.prompt);
      setPromptNote(result.note ?? "Prompt improved. Nothing was generated yet.");
      toast("Prompt improved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not improve the prompt.");
    } finally {
      setPromptBusy(false);
    }
  }

  async function uploadRef(file: File) {
    const form = new FormData();
    form.append("file", file);
    const response = await fetch("/api/assets/upload", { method: "POST", body: form });
    const body = (await response.json().catch(() => ({}))) as AssetDTO & { error?: string };
    if (!response.ok) throw new Error(body.error || "Could not upload that file.");
    await reload();
    setRefIds((prev) => [...new Set([...prev, body.id])]);
    toast("Photo saved to your library.");
    return body;
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (editing && allRefIds.length === 0) {
        throw new Error("Add a photo to edit — upload one, pick from the library, or type @ in the prompt.");
      }
      if (allRefIds.length && !modelAcceptsImages(model) && !editing) {
        throw new Error(
          model.label +
            " only works from text. Remove the tagged photos, or switch to Edit image.",
        );
      }
      await api("/api/generate", {
        method: "POST",
        body: JSON.stringify({
          prompt,
          kind,
          aspectRatio: aspect,
          style,
          preset: kind === "video" ? "motion" : "still",
          model: model.id,
          settings: modelValues,
          imageAssetIds: allRefIds,
          edit: editing,
        }),
      });
      await reload();
      toast(
        editing
          ? "Edited image added to your library."
          : kind === "video"
            ? "Clip added to your library."
            : "Image added to your library.",
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not generate.");
    } finally {
      setBusy(false);
    }
  }

  function toggleChip(id: ChipId) {
    setOpenChip((cur) => (cur === id ? null : id));
  }

  const styleMeta = STYLES.find((s) => s.id === style)!;
  const libraryImages = (data?.assets ?? []).filter((a) => a.kind === "image");
  const refAssets = allRefIds
    .map((id) => data?.assets.find((a) => a.id === id))
    .filter((a): a is AssetDTO => Boolean(a));

  const visibleSettings = model.settings.filter((setting) => {
    if (setting.key === "image_weight") return editing || allRefIds.length > 0;
    return true;
  });

  return (
    <form className="composer-body" onSubmit={onSubmit}>
      <div className="studio-head">
        <h1>Create</h1>
        {studioMode ? (
          <span className={studioMode.generation === "live" ? "pill live" : "pill"}>{modeLabel(studioMode)}</span>
        ) : null}
        <div className="seg" role="group" aria-label="Format">
          {(
            [
              ["image", "Image"],
              ["video", "Video"],
              ["edit", "Edit"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={mode === id}
              onClick={() => {
                setMode(id);
                setError(null);
                if (id === "edit" && !findModel(editModel)?.refs) setEditModel(DEFAULT_EDIT_MODEL);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {editing ? (
        <div className="ref-tray" data-testid="edit-refs">
          <div className="ref-tray-head">
            <p>Photos to edit</p>
            <span>{allRefIds.length}{typeof maxImages === "number" ? " / " + maxImages : ""}</span>
          </div>
          <div className="ref-tray-list">
            {refAssets.map((asset) => (
              <div key={asset.id} className="ref-tray-item">
                <MediaThumb asset={asset} />
                <button
                  type="button"
                  className="ref-tray-remove"
                  aria-label="Remove photo"
                  onClick={() => {
                    setRefIds((prev) => prev.filter((id) => id !== asset.id));
                    const re = new RegExp("@\\{" + asset.id + "\\}", "g");
                    setPrompt((p) => p.replace(re, "").replace(/[ \t]{2,}/g, " ").trim());
                  }}
                >
                  ×
                </button>
              </div>
            ))}
            <button
              type="button"
              className="ref-tray-add"
              onClick={() => fileRef.current?.click()}
            >
              Upload
            </button>
            <button type="button" className="ref-tray-add" onClick={() => setLibOpen(true)}>
              Library
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              void uploadRef(file).catch((reason) =>
                setError(reason instanceof Error ? reason.message : "Could not upload."),
              );
            }}
          />
        </div>
      ) : null}

      <PromptTagEditor
        value={prompt}
        onChange={setPrompt}
        assets={libraryImages}
        disabled={busy || promptBusy}
        maxImages={maxImages}
        placeholder={
          editing
            ? "Describe the change you want. Type @ to tag a photo."
            : "Describe the scene you imagine. Type @ to tag a library photo."
        }
      />

      <div className="prompt-help-row">
        <button
          type="button"
          className="chip-btn"
          disabled={busy || promptBusy}
          data-testid="improve-prompt"
          onClick={() => void improvePrompt()}
        >
          {promptBusy ? "Improving…" : "Improve prompt"}
        </button>
        {promptNote ? <p className="caption-note">{promptNote}</p> : null}
      </div>

      <div className="chip-bar" role="toolbar" aria-label="Generation options">
        <div className="chip-wrap">
          <button
            type="button"
            className="opt-chip model-chip"
            aria-haspopup="dialog"
            aria-expanded={pickerOpen}
            aria-label={"Model: " + model.label + ". Change model"}
            onClick={() => {
              setOpenChip(null);
              setPickerOpen(true);
            }}
            data-testid="model-picker"
          >
            <ModelIcon modelId={model.id} size="sm" />
            <span>{model.label}</span>
            <Chevron />
          </button>
        </div>

        <div className="chip-wrap">
          <button
            type="button"
            className="opt-chip"
            aria-expanded={openChip === "aspect"}
            onClick={() => toggleChip("aspect")}
          >
            <span>{aspect}</span>
            <Chevron />
          </button>
          <ChipPopover open={openChip === "aspect"} onClose={() => setOpenChip(null)}>
            <p className="chip-pop-title">Aspect ratio</p>
            <div className="chip-pop-choices">
              {ASPECTS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={aspect === item.id ? "on" : undefined}
                  onClick={() => {
                    setAspect(item.id);
                    setOpenChip(null);
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </ChipPopover>
        </div>

        <div className="chip-wrap">
          <button
            type="button"
            className="opt-chip"
            aria-expanded={openChip === "style"}
            onClick={() => toggleChip("style")}
          >
            <i className="style-dot" style={{ background: styleMeta.swatch }} />
            <span>{styleMeta.label}</span>
            <Chevron />
          </button>
          <ChipPopover open={openChip === "style"} onClose={() => setOpenChip(null)}>
            <p className="chip-pop-title">Style</p>
            <div className="chip-pop-styles">
              {STYLES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={style === item.id ? "on" : undefined}
                  onClick={() => {
                    setStyle(item.id);
                    setOpenChip(null);
                  }}
                >
                  <i style={{ background: item.swatch }} />
                  {item.label}
                </button>
              ))}
            </div>
          </ChipPopover>
        </div>

        {visibleSettings.map((setting) => {
          const chipKey = "set:" + setting.key;
          const label = settingChipLabel(model, modelValues, setting.key);
          return (
            <div className="chip-wrap" key={setting.key}>
              <button
                type="button"
                className="opt-chip"
                aria-expanded={openChip === chipKey}
                onClick={() => toggleChip(chipKey)}
              >
                <span>{label}</span>
                <Chevron />
              </button>
              <ChipPopover open={openChip === chipKey} onClose={() => setOpenChip(null)}>
                <p className="chip-pop-title">{setting.label}</p>
                {setting.type === "choice" ? (
                  <div className="chip-pop-choices">
                    {setting.options.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        className={(modelValues[setting.key] ?? setting.default) === option.value ? "on" : undefined}
                        onClick={() => {
                          void saveModelSetting(setting.key, option.value);
                          setOpenChip(null);
                        }}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                ) : null}
                {setting.type === "toggle" ? (
                  <div className="chip-pop-choices">
                    <button
                      type="button"
                      className={modelValues[setting.key] ? "on" : undefined}
                      onClick={() => {
                        void saveModelSetting(setting.key, true);
                        setOpenChip(null);
                      }}
                    >
                      On
                    </button>
                    <button
                      type="button"
                      className={!modelValues[setting.key] ? "on" : undefined}
                      onClick={() => {
                        void saveModelSetting(setting.key, false);
                        setOpenChip(null);
                      }}
                    >
                      Off
                    </button>
                  </div>
                ) : null}
                {setting.type === "number" ? (
                  <div className="chip-pop-slider">
                    <input
                      type="range"
                      min={setting.min}
                      max={setting.max}
                      step={1}
                      value={Number(modelValues[setting.key] ?? setting.default)}
                      aria-label={setting.label}
                      onChange={(event) => void saveModelSetting(setting.key, Number(event.target.value))}
                    />
                    <output>
                      {Number(modelValues[setting.key] ?? setting.default)}
                      {setting.unit ? " " + setting.unit : setting.key === "image_weight" ? "" : "s"}
                    </output>
                  </div>
                ) : null}
              </ChipPopover>
            </div>
          );
        })}
      </div>

      {busy ? (
        <GeneratingPreview
          label={
            editing
              ? "Editing your photo…"
              : kind === "video"
                ? "Making your clip…"
                : "Making your image…"
          }
          aspect={aspect}
        />
      ) : null}

      <button className="gen-btn gen-btn-block" type="submit" disabled={busy} data-testid="generate">
        {busy
          ? editing
            ? "Editing…"
            : "Generating…"
          : editing
            ? "Edit image"
            : "Generate"}
      </button>

      {error ? <p className="hint" style={{ marginTop: 8 }}>{error}</p> : null}
      {pickerOpen ? (
        <ModelPicker
          kind={kind}
          selected={model.id}
          edit={editing}
          onSelect={chooseModel}
          onClose={() => setPickerOpen(false)}
        />
      ) : null}
      {libOpen ? (
        <div className="sheet-backdrop" onClick={() => setLibOpen(false)}>
          <div
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Pick a library photo"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="grabber" />
            <div className="sheet-top">
              <h2>Library photos</h2>
              <button type="button" className="text-btn" onClick={() => setLibOpen(false)}>
                Done
              </button>
            </div>
            <div className="ref-lib-grid">
              {libraryImages.length ? (
                libraryImages.map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    className="ref-lib-item"
                    onClick={() => {
                      setRefIds((prev) => [...new Set([...prev, asset.id])]);
                      setLibOpen(false);
                    }}
                  >
                    <MediaThumb asset={asset} />
                  </button>
                ))
              ) : (
                <p className="empty">No photos in the library yet. Upload one first.</p>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </form>
  );
}

function Chevron() {
  return (
    <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
      <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
