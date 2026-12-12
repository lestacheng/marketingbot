import fs from "node:fs";
import { resolveHiggsfield } from "../../credentials";
import { getAssetRow } from "../../db";
import { mediaFile } from "../../paths";
import {
  defaultModelFor,
  findModel,
  modelAcceptsImages,
  modelAspect,
  modelEndpoint,
  sanitizeSettings,
  settingsToBody,
} from "../models";
import type { GenerateInput, GenerateOutput, MediaProvider } from "../types";

/**
 * Real generation through the Higgsfield API (https://api.higgsfield.ai).
 * Supports text-to-image/video and image editing with uploaded reference photos.
 * Credentials: HF_API_KEY_ID + HF_API_KEY_SECRET from https://console.higgsfield.ai
 */

const API_BASE = "https://api.higgsfield.ai";

type Credentials = { id: string; secret: string };

export function higgsfieldCredentials(): Credentials | null {
  return resolveHiggsfield()?.creds ?? null;
}

const STYLE_WORDS: Record<string, string> = {
  cinematic: "cinematic lighting, film still",
  editorial: "editorial magazine photograph",
  product: "clean studio product photography",
  neon: "neon lights, vivid colors",
  natural: "natural daylight, realistic",
  mono: "black and white, monochrome",
};

const PRESET_WORDS: Record<string, string> = {
  still: "",
  motion: "dynamic sense of motion",
  portrait: "portrait of a person, beautiful light",
  product: "hero product shot on a styled set",
};

function buildPrompt(input: GenerateInput) {
  const extras = [STYLE_WORDS[input.style], PRESET_WORDS[input.preset]].filter(Boolean);
  return extras.length ? input.prompt + ". " + extras.join(", ") + "." : input.prompt;
}

type SubmitResponse = {
  status?: string;
  request_id?: string;
  status_url?: string;
};

type StatusResponse = {
  status?: string;
  error?: unknown;
  detail?: unknown;
  images?: { url?: string }[];
  video?: { url?: string };
};

type UploadUrlResponse = {
  public_url?: string;
  upload_url?: string;
  content_type?: string;
  upload_headers?: Record<string, string>;
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function friendlyError(status: number, body: unknown): Error {
  const text = typeof body === "object" && body ? JSON.stringify(body) : String(body ?? "");
  if (status === 401) {
    return new Error("Higgsfield did not accept the API key. Check the key in Settings → Connections.");
  }
  if (status === 402 || /credit|balance|insufficient/i.test(text)) {
    return new Error("Your Higgsfield API balance is too low. Add credit in the Higgsfield Console.");
  }
  if (status === 429) return new Error("Higgsfield is busy right now. Try again in a minute.");
  return new Error("Higgsfield could not generate this (error " + status + ").");
}

async function readJson(response: Response) {
  return (await response.json().catch(() => ({}))) as Record<string, unknown>;
}

async function submit(model: string, body: Record<string, unknown>, auth: string) {
  const response = await fetch(API_BASE + "/" + model, {
    method: "POST",
    headers: {
      Authorization: auth,
      "Content-Type": "application/json",
      Accept: "application/json",
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: JSON.stringify(body),
  });
  const json = (await readJson(response)) as SubmitResponse;
  if (!response.ok) throw friendlyError(response.status, json);
  const statusUrl =
    json.status_url || (json.request_id ? API_BASE + "/requests/" + json.request_id + "/status" : "");
  if (!statusUrl) throw new Error("Higgsfield did not return a request to check.");
  return statusUrl;
}

async function waitForResult(statusUrl: string, auth: string, timeoutMs: number): Promise<StatusResponse> {
  const start = Date.now();
  let delay = 2000;
  while (Date.now() - start < timeoutMs) {
    let response: Response | null = null;
    try {
      response = await fetch(statusUrl, { headers: { Authorization: auth, Accept: "application/json" } });
    } catch {
      // Network hiccup: try again after the delay.
    }
    if (response) {
      const json = (await readJson(response)) as StatusResponse;
      if (response.status === 401 || response.status === 404) throw friendlyError(response.status, json);
      if (response.ok) {
        const status = json.status;
        if (status === "completed") return json;
        if (status === "nsfw") throw new Error("Higgsfield safety check blocked this prompt. Try different words.");
        if (status === "failed") throw new Error("Higgsfield could not generate this. Try again or change the prompt.");
        if (status === "canceled") throw new Error("This generation was canceled on Higgsfield.");
      }
    }
    await sleep(delay);
    delay = Math.min(10000, Math.round(delay * 1.4));
  }
  throw new Error("Higgsfield is taking longer than usual. Try again in a moment.");
}

/** Upload a local file to Higgsfield temporary storage; returns a public HTTPS URL. */
export async function uploadFileToHiggsfield(
  bytes: Buffer,
  contentType: string,
  auth: string,
): Promise<string> {
  const response = await fetch(API_BASE + "/files/generate-upload-url", {
    method: "POST",
    headers: {
      Authorization: auth,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ content_type: contentType }),
  });
  const json = (await readJson(response)) as UploadUrlResponse;
  if (!response.ok) throw friendlyError(response.status, json);
  if (!json.upload_url || !json.public_url) {
    throw new Error("Higgsfield did not return an upload link for your photo.");
  }
  const headers: Record<string, string> = { ...(json.upload_headers ?? {}) };
  if (!headers["Content-Type"] && !headers["content-type"]) {
    headers["Content-Type"] = json.content_type || contentType;
  }
  const put = await fetch(json.upload_url, {
    method: "PUT",
    headers,
    body: new Uint8Array(bytes),
  });
  if (!put.ok) {
    throw new Error("Could not upload the photo to Higgsfield. Try again.");
  }
  return json.public_url;
}

async function resolveImageUrls(assetIds: string[], auth: string): Promise<string[]> {
  const urls: string[] = [];
  for (const id of assetIds) {
    const row = getAssetRow(id);
    if (!row) throw new Error("One of the tagged photos is no longer in the library.");
    if (!row.mime.startsWith("image/")) {
      throw new Error("Only photos can be used as references. Videos are not supported for editing.");
    }
    if (row.mime === "image/svg+xml") {
      throw new Error("Sample artwork cannot be sent to Higgsfield. Upload a JPG, PNG, or WebP photo instead.");
    }
    const file = mediaFile(row.id, row.ext);
    if (!fs.existsSync(file)) throw new Error("A tagged photo file is missing from disk.");
    const bytes = fs.readFileSync(file);
    const mime =
      row.mime === "image/jpg"
        ? "image/jpeg"
        : row.mime === "image/jpeg" || row.mime === "image/png" || row.mime === "image/webp" || row.mime === "image/gif"
          ? row.mime
          : "image/jpeg";
    urls.push(await uploadFileToHiggsfield(bytes, mime, auth));
  }
  return urls;
}

/** Build the JSON body for a model without submitting (for dry tests). */
export function buildHiggsfieldBody(
  input: GenerateInput,
  imageUrls: string[],
): { endpoint: string; body: Record<string, unknown>; modelId: string } {
  const chosen = findModel(input.model);
  const model =
    chosen && chosen.kind === input.kind
      ? chosen
      : defaultModelFor(input.kind, { edit: Boolean(input.edit) });
  const settings = sanitizeSettings(model, input.settings);
  const aspect = modelAspect(model, input.aspectRatio);
  const prompt = buildPrompt(input);
  const hasImages = imageUrls.length > 0;

  if (hasImages && !modelAcceptsImages(model)) {
    throw new Error(
      model.label +
        " only works from text. Remove the tagged photos, or switch to an edit model like Qwen Image 3 Edit or Grok Imagine 2.0.",
    );
  }
  if (model.refs) {
    if (imageUrls.length > model.refs.maxImages) {
      throw new Error(
        model.label +
          " can use up to " +
          model.refs.maxImages +
          " photo" +
          (model.refs.maxImages === 1 ? "" : "s") +
          ". Remove some tagged images and try again.",
      );
    }
    const minNeeded = input.edit || model.editOnly ? Math.max(1, model.refs.minImages) : model.refs.minImages;
    if (imageUrls.length < minNeeded) {
      throw new Error(
        "Add at least " +
          minNeeded +
          " photo" +
          (minNeeded === 1 ? "" : "s") +
          " to edit with " +
          model.label +
          ".",
      );
    }
  } else if (input.edit || (input.imageAssetIds && input.imageAssetIds.length)) {
    throw new Error(model.label + " only works from text. Switch to an edit model like Qwen Image 3 Edit.");
  }

  const body: Record<string, unknown> = {
    prompt,
    aspect_ratio: aspect,
    ...settingsToBody(model, settings),
  };

  if (hasImages && model.id === "gpt-image-2") {
    body.enhance_prompt = false;
  }

  if (hasImages && model.refs) {
    if (model.refs.field === "image_url") {
      body.image_url = imageUrls[0];
      if (model.refs.supportsImageWeight && typeof settings.image_weight === "number") {
        body.image_weight = settings.image_weight;
      }
    } else {
      body.image_urls = imageUrls;
    }
  }

  if (!hasImages && "image_weight" in body) delete body.image_weight;

  return { endpoint: modelEndpoint(model, hasImages), body, modelId: model.id };
}

function sniffType(bytes: Buffer, header: string | null): { ext: string; mime: string } {
  if (bytes.length > 12 && bytes.subarray(4, 8).toString("ascii") === "ftyp") {
    return { ext: "mp4", mime: "video/mp4" };
  }
  if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50) return { ext: "png", mime: "image/png" };
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8) return { ext: "jpg", mime: "image/jpeg" };
  if (bytes.length > 12 && bytes.subarray(8, 12).toString("ascii") === "WEBP") return { ext: "webp", mime: "image/webp" };
  const mime = (header || "").split(";")[0].trim();
  if (mime === "video/quicktime") return { ext: "mov", mime };
  if (mime.startsWith("video/")) return { ext: "mp4", mime };
  if (mime === "image/png") return { ext: "png", mime };
  if (mime === "image/webp") return { ext: "webp", mime };
  return { ext: "jpg", mime: "image/jpeg" };
}

function imageSize(bytes: Buffer): { width: number; height: number } | null {
  if (bytes.length > 24 && bytes[0] === 0x89 && bytes.subarray(1, 4).toString("ascii") === "PNG") {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = bytes[offset + 1];
      const length = bytes.readUInt16BE(offset + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: bytes.readUInt16BE(offset + 5), width: bytes.readUInt16BE(offset + 7) };
      }
      offset += 2 + length;
    }
  }
  if (
    bytes.length > 30 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    const chunk = bytes.subarray(12, 16).toString("ascii");
    if (chunk === "VP8X") {
      return { width: 1 + bytes.readUIntLE(24, 3), height: 1 + bytes.readUIntLE(27, 3) };
    }
  }
  return null;
}

export const higgsfieldProvider: MediaProvider = {
  id: "higgsfield",
  mode: "live",
  async generate(input) {
    const creds = higgsfieldCredentials();
    if (!creds) {
      throw new Error("Add your Higgsfield API key in Settings → Connections.");
    }
    const auth = "Key " + creds.id + ":" + creds.secret;
    const isVideo = input.kind === "video";
    const assetIds = [...new Set(input.imageAssetIds ?? [])];
    const imageUrls = assetIds.length ? await resolveImageUrls(assetIds, auth) : [];
    const built = buildHiggsfieldBody(input, imageUrls);
    const settings = sanitizeSettings(
      findModel(built.modelId) ?? defaultModelFor(input.kind, { edit: Boolean(input.edit) }),
      input.settings,
    );

    const statusUrl = await submit(built.endpoint, built.body, auth);
    const result = await waitForResult(statusUrl, auth, isVideo ? 8 * 60_000 : 3 * 60_000);
    const url = isVideo ? result.video?.url : result.images?.[0]?.url;
    if (!url) throw new Error("Higgsfield finished but did not return a file.");

    const file = await fetch(url);
    if (!file.ok) throw new Error("Could not download the file from Higgsfield.");
    const bytes = Buffer.from(await file.arrayBuffer());
    const type = sniffType(bytes, file.headers.get("content-type"));
    const size = isVideo ? null : imageSize(bytes);

    const output: GenerateOutput = {
      bytes,
      ext: type.ext,
      mime: type.mime,
      width: size?.width ?? 0,
      height: size?.height ?? 0,
      durationSeconds: isVideo ? (typeof settings.duration === "number" ? settings.duration : 5) : undefined,
    };
    return output;
  },
};
