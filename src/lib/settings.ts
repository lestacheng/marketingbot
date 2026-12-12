import { getDb } from "./db";
import {
  DEFAULT_MODE,
  DEFAULT_THEME,
  sanitizeAppearance,
  type AppearanceSettings,
} from "./appearance";
import {
  DEFAULT_CAPTION_STYLE,
  sanitizeCaptionStyle,
  type CaptionStylePrefs,
} from "./caption-style";
import {
  DEFAULT_IMAGE_MODEL,
  DEFAULT_VIDEO_MODEL,
  defaultSettings,
  findModel,
  MEDIA_MODELS,
  sanitizeSettings,
  type ModelSettings,
} from "./media/models";

export type StudioSettings = {
  imageModel: string;
  videoModel: string;
  /** Saved settings per model id. */
  models: Record<string, ModelSettings>;
  appearance: AppearanceSettings;
  captionStyle: CaptionStylePrefs;
  /** Instagram username shown in the preview when Composio does not supply one. */
  instagramHandle: string;
};

const KEY = "studio_settings";

function readRaw(): Partial<StudioSettings> {
  const row = getDb().prepare("SELECT value FROM meta WHERE key = ?").get(KEY) as { value: string } | undefined;
  if (!row) return {};
  try {
    return JSON.parse(row.value) as Partial<StudioSettings>;
  } catch {
    return {};
  }
}

function normalize(raw: Partial<StudioSettings>): StudioSettings {
  const image = findModel(raw.imageModel);
  const video = findModel(raw.videoModel);
  const models: Record<string, ModelSettings> = {};
  for (const model of MEDIA_MODELS) {
    models[model.id] = sanitizeSettings(model, raw.models?.[model.id] ?? defaultSettings(model));
  }
  const handle =
    typeof raw.instagramHandle === "string"
      ? raw.instagramHandle.trim().replace(/^@+/, "").slice(0, 64)
      : "";
  return {
    imageModel: image && image.kind === "image" ? image.id : DEFAULT_IMAGE_MODEL,
    videoModel: video && video.kind === "video" ? video.id : DEFAULT_VIDEO_MODEL,
    models,
    appearance: sanitizeAppearance(raw.appearance ?? { mode: DEFAULT_MODE, theme: DEFAULT_THEME }),
    captionStyle: sanitizeCaptionStyle(raw.captionStyle ?? DEFAULT_CAPTION_STYLE),
    instagramHandle: handle,
  };
}

export function getStudioSettings(): StudioSettings {
  return normalize(readRaw());
}

export function saveStudioSettings(input: unknown): StudioSettings {
  const current = getStudioSettings();
  const body = (input && typeof input === "object" ? input : {}) as Partial<StudioSettings> & {
    appearance?: unknown;
    captionStyle?: unknown;
    instagramHandle?: unknown;
  };
  const merged: Partial<StudioSettings> = {
    imageModel: typeof body.imageModel === "string" ? body.imageModel : current.imageModel,
    videoModel: typeof body.videoModel === "string" ? body.videoModel : current.videoModel,
    models: { ...current.models, ...(body.models && typeof body.models === "object" ? body.models : {}) },
    appearance:
      body.appearance !== undefined
        ? sanitizeAppearance({ ...current.appearance, ...(body.appearance as object) })
        : current.appearance,
    captionStyle:
      body.captionStyle !== undefined
        ? sanitizeCaptionStyle({ ...current.captionStyle, ...(body.captionStyle as object) })
        : current.captionStyle,
    instagramHandle:
      body.instagramHandle !== undefined
        ? typeof body.instagramHandle === "string"
          ? body.instagramHandle
          : current.instagramHandle
        : current.instagramHandle,
  };
  const next = normalize(merged);
  getDb()
    .prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .run(KEY, JSON.stringify(next));
  return next;
}
