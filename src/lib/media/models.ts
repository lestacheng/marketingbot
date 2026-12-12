import type { AspectId, Kind } from "../creative";

/**
 * Higgsfield models Lumen can call, with the settings each one accepts.
 * Settings and allowed values come from each model's Higgsfield API docs
 * (https://docs.higgsfield.ai). Some image models also accept reference
 * photos for editing (see refs).
 */

export type ModelSetting =
  | {
      key: string;
      label: string;
      type: "choice";
      options: { value: string; label: string }[];
      default: string;
    }
  | {
      key: string;
      label: string;
      type: "toggle";
      default: boolean;
      onValue?: string;
      offValue?: string;
    }
  | {
      key: string;
      label: string;
      type: "number";
      min: number;
      max: number;
      default: number;
      unit?: string;
    };

/** How a model accepts reference photos for editing. */
export type ImageRefs = {
  /** Maximum reference images. */
  maxImages: number;
  /** Minimum when the user is editing (0 = optional for dual generate/edit models). */
  minImages: number;
  /** JSON field name in the Higgsfield request body. */
  field: "image_urls" | "image_url";
  /** Use this endpoint when images are attached (defaults to endpoint). */
  editEndpoint?: string;
  /** Ideogram-style strength of the input image (1-100). */
  supportsImageWeight?: boolean;
};

export type MediaModel = {
  id: string;
  label: string;
  maker: string;
  kind: Kind;
  /** Higgsfield API endpoint path. */
  endpoint: string;
  blurb: string;
  aspects: AspectId[];
  settings: ModelSetting[];
  /** Present when the model can take reference images for editing. */
  refs?: ImageRefs;
  /** Only listed in Edit mode (needs at least one photo). */
  editOnly?: boolean;
};

const ALL_ASPECTS: AspectId[] = ["1:1", "4:5", "3:4", "9:16", "16:9"];

function choices(values: string[]) {
  return values.map((value) => ({ value, label: value }));
}

const resolution = (values: string[], fallback: string): ModelSetting => ({
  key: "resolution",
  label: "Resolution",
  type: "choice",
  options: choices(values),
  default: fallback,
});

const enhancePrompt = (fallback: boolean): ModelSetting => ({
  key: "enhance_prompt",
  label: "Enhance prompt",
  type: "toggle",
  default: fallback,
});

const audio = (fallback: boolean): ModelSetting => ({
  key: "generate_audio",
  label: "Sound",
  type: "toggle",
  default: fallback,
});

const duration = (min: number, max: number, fallback: number): ModelSetting => ({
  key: "duration",
  label: "Length",
  type: "number",
  min,
  max,
  default: fallback,
  unit: "s",
});

export const MEDIA_MODELS: MediaModel[] = [
  {
    id: "soul-2",
    label: "Soul 2",
    maker: "Higgsfield",
    kind: "image",
    endpoint: "higgsfield-ai/soul/v2/standard",
    blurb: "Realistic portraits, fashion and editorial photos.",
    aspects: ["1:1", "3:4", "9:16", "16:9"],
    settings: [resolution(["720p", "1080p"], "720p"), enhancePrompt(true)],
  },
  {
    id: "soul-standard",
    label: "Soul Standard",
    maker: "Higgsfield",
    kind: "image",
    endpoint: "higgsfield-ai/soul/standard",
    blurb: "Fashion and lifestyle photos with style presets.",
    aspects: ["1:1", "3:4", "9:16", "16:9"],
    settings: [resolution(["720p", "1080p"], "720p"), enhancePrompt(true)],
  },
  {
    id: "gpt-image-2",
    label: "GPT Image 2",
    maker: "OpenAI · Marketing Studio",
    kind: "image",
    endpoint: "marketing-studio/image",
    blurb: "Campaign images up to 4K. Can also edit up to 16 photos.",
    aspects: ["1:1", "3:4", "9:16", "16:9"],
    settings: [
      {
        key: "quality",
        label: "Quality",
        type: "choice",
        options: choices(["low", "medium", "high"]),
        default: "high",
      },
      resolution(["1k", "2k", "4k"], "2k"),
      enhancePrompt(false),
    ],
    refs: { maxImages: 16, minImages: 0, field: "image_urls" },
  },
  {
    id: "seedream-5-pro",
    label: "Seedream 5.0 Pro",
    maker: "ByteDance",
    kind: "image",
    endpoint: "bytedance/seedream/v5.0/pro/text-to-image",
    blurb: "Product visuals, posters and illustrations.",
    aspects: ["1:1", "3:4", "9:16", "16:9"],
    settings: [resolution(["1k", "1.5k", "2k"], "2k")],
  },
  {
    id: "kling-image-4",
    label: "Kling Image 4.0",
    maker: "Kling",
    kind: "image",
    endpoint: "kling-image/v4.0/text-to-image",
    blurb: "Detailed realistic scenes and text-rich designs, up to 8K.",
    aspects: ["1:1", "3:4", "9:16", "16:9"],
    settings: [resolution(["2k", "4k", "8k"], "2k")],
  },
  {
    id: "ideogram-4",
    label: "Ideogram 4.0",
    maker: "Ideogram",
    kind: "image",
    endpoint: "ideogram/v4.0",
    blurb: "Posters and graphic layouts with clean text. Can remix one photo.",
    aspects: ALL_ASPECTS,
    settings: [
      {
        key: "rendering_speed",
        label: "Rendering",
        type: "choice",
        options: [
          { value: "TURBO", label: "Turbo" },
          { value: "DEFAULT", label: "Default" },
          { value: "QUALITY", label: "Quality" },
        ],
        default: "DEFAULT",
      },
      {
        key: "image_weight",
        label: "Keep original",
        type: "number",
        min: 1,
        max: 100,
        default: 50,
      },
    ],
    refs: { maxImages: 1, minImages: 0, field: "image_url", supportsImageWeight: true },
  },
  {
    id: "grok-imagine-2",
    label: "Grok Imagine 2.0",
    maker: "xAI",
    kind: "image",
    endpoint: "xai/grok-imagine-image-2.0",
    blurb: "Images with precise edits. Up to 10 reference photos.",
    aspects: ["1:1", "3:4", "9:16", "16:9"],
    settings: [
      {
        key: "quality",
        label: "Quality",
        type: "choice",
        options: choices(["low", "medium"]),
        default: "medium",
      },
      resolution(["1k", "2k"], "1k"),
    ],
    refs: { maxImages: 10, minImages: 0, field: "image_urls" },
  },
  {
    id: "recraft-4",
    label: "Recraft 4.1",
    maker: "Recraft",
    kind: "image",
    endpoint: "recraft/v4.1/text-to-image",
    blurb: "Illustrations and brand visuals.",
    aspects: ALL_ASPECTS,
    settings: [
      resolution(["1k"], "1k"),
      {
        key: "output_format",
        label: "File format",
        type: "choice",
        options: [
          { value: "jpg", label: "JPG" },
          { value: "png", label: "PNG" },
          { value: "webp", label: "WEBP" },
        ],
        default: "jpg",
      },
    ],
  },
  {
    id: "qwen-image-3",
    label: "Qwen Image 3",
    maker: "Alibaba",
    kind: "image",
    endpoint: "alibaba/qwen-image-3/text-to-image",
    blurb: "Images from English or Chinese prompts, up to 2K.",
    aspects: ["1:1", "3:4", "9:16", "16:9"],
    settings: [resolution(["1k", "2k"], "1k")],
  },
  {
    id: "qwen-image-3-edit",
    label: "Qwen Image 3 Edit",
    maker: "Alibaba",
    kind: "image",
    endpoint: "alibaba/qwen-image-3/edit",
    blurb: "Edit 1 to 3 photos with English or Chinese instructions.",
    aspects: ["1:1", "3:4", "9:16", "16:9"],
    settings: [resolution(["1k", "2k"], "1k")],
    refs: { maxImages: 3, minImages: 1, field: "image_urls" },
    editOnly: true,
  },
  {
    id: "z-image-turbo",
    label: "Z-Image Turbo",
    maker: "Alibaba",
    kind: "image",
    endpoint: "z-image/turbo",
    blurb: "Fast images with clear text, up to 2K.",
    aspects: ["1:1", "3:4", "9:16", "16:9"],
    settings: [resolution(["1k", "2k"], "1k")],
  },
  {
    id: "seedance-2",
    label: "Seedance 2.0",
    maker: "ByteDance",
    kind: "video",
    endpoint: "bytedance/seedance-2.0/text-to-video",
    blurb: "Short clips from text, 4 to 15 seconds, with sound.",
    aspects: ["1:1", "3:4", "9:16", "16:9"],
    settings: [duration(4, 15, 5), resolution(["480p", "720p", "1080p", "4k"], "720p"), audio(true)],
  },
  {
    id: "seedance-2-5",
    label: "Seedance 2.5",
    maker: "ByteDance",
    kind: "video",
    endpoint: "bytedance/seedance-2.5/text-to-video",
    blurb: "Clips up to 30 seconds, with sound.",
    aspects: ["1:1", "3:4", "9:16", "16:9"],
    settings: [duration(4, 30, 5), resolution(["480p", "720p", "1080p"], "720p"), audio(true)],
  },
  {
    id: "kling-3",
    label: "Kling 3.0",
    maker: "Kling",
    kind: "video",
    endpoint: "kling-video/v3.0/std/text-to-video",
    blurb: "Cinematic clips, 3 to 15 seconds.",
    aspects: ["1:1", "9:16", "16:9"],
    settings: [
      duration(3, 15, 5),
      { key: "sound", label: "Sound", type: "toggle", default: true, onValue: "on", offValue: "off" },
    ],
  },
  {
    id: "kling-4",
    label: "Kling 4.0",
    maker: "Kling",
    kind: "video",
    endpoint: "kling-video/v4.0/text-to-video",
    blurb: "Cinematic clips, 3 to 30 seconds, up to 1080p.",
    aspects: ["1:1", "9:16", "16:9"],
    settings: [duration(3, 30, 10), resolution(["720p", "1080p"], "1080p")],
  },
];

export const DEFAULT_IMAGE_MODEL = "soul-2";
export const DEFAULT_VIDEO_MODEL = "seedance-2";
export const DEFAULT_EDIT_MODEL = "qwen-image-3-edit";

export function modelsFor(kind: Kind, opts?: { edit?: boolean }) {
  return MEDIA_MODELS.filter((model) => {
    if (model.kind !== kind) return false;
    if (opts?.edit) return Boolean(model.refs && model.refs.maxImages > 0);
    return !model.editOnly;
  });
}

export function modelAcceptsImages(model: MediaModel) {
  return Boolean(model.refs && model.refs.maxImages > 0);
}

export function modelEndpoint(model: MediaModel, hasImages: boolean) {
  if (hasImages && model.refs?.editEndpoint) return model.refs.editEndpoint;
  return model.endpoint;
}

export function findModel(id: string | undefined | null) {
  return MEDIA_MODELS.find((model) => model.id === id);
}

export function defaultModelFor(kind: Kind, opts?: { edit?: boolean }) {
  if (opts?.edit && kind === "image") return findModel(DEFAULT_EDIT_MODEL)!;
  return findModel(kind === "video" ? DEFAULT_VIDEO_MODEL : DEFAULT_IMAGE_MODEL)!;
}

/** Closest aspect the model accepts. 4:5 falls back to 3:4 on most models. */
export function modelAspect(model: MediaModel, aspect: AspectId): AspectId {
  if (model.aspects.includes(aspect)) return aspect;
  if (aspect === "4:5" && model.aspects.includes("3:4")) return "3:4";
  return model.aspects[0];
}

export type SettingValue = string | number | boolean;
export type ModelSettings = Record<string, SettingValue>;

export function defaultSettings(model: MediaModel): ModelSettings {
  const out: ModelSettings = {};
  for (const setting of model.settings) out[setting.key] = setting.default;
  return out;
}

/** Keep only settings the model has, with allowed values. */
export function sanitizeSettings(model: MediaModel, input: unknown): ModelSettings {
  const out = defaultSettings(model);
  if (!input || typeof input !== "object") return out;
  const raw = input as Record<string, unknown>;
  for (const setting of model.settings) {
    const value = raw[setting.key];
    if (value === undefined) continue;
    if (setting.type === "choice" && typeof value === "string" && setting.options.some((o) => o.value === value)) {
      out[setting.key] = value;
    } else if (setting.type === "toggle" && typeof value === "boolean") {
      out[setting.key] = value;
    } else if (setting.type === "number") {
      const n = typeof value === "number" ? value : Number(value);
      if (Number.isFinite(n)) out[setting.key] = Math.min(setting.max, Math.max(setting.min, Math.round(n)));
    }
  }
  return out;
}

/** Turn stored settings into the JSON body fields the model expects. */
export function settingsToBody(model: MediaModel, settings: ModelSettings): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  for (const setting of model.settings) {
    const value = settings[setting.key];
    if (value === undefined) continue;
    if (setting.type === "toggle" && (setting.onValue || setting.offValue)) {
      body[setting.key] = value ? (setting.onValue ?? true) : (setting.offValue ?? false);
    } else {
      body[setting.key] = value;
    }
  }
  return body;
}
