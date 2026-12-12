import fs from "node:fs";
import { aspectSize, isAspect, isKind, isPreset, isStyle, type Kind } from "./creative";
import {
  deletePost,
  getAssetRow,
  getPost,
  insertAsset,
  insertPost,
  listAssets,
  listDemoConnections,
  listPosts,
  markTarget,
  replacePlatforms,
  setPostStatus,
  toAsset,
  updatePostFields,
  upsertConnection,
} from "./db";
import { getMediaProvider } from "./media/registry";
import { defaultModelFor, findModel, modelAcceptsImages, sanitizeSettings } from "./media/models";
import { resolvePromptText, uniqueTagIds } from "./prompt-tags";
import type { AssetSource } from "./types";
import { getStudioSettings } from "./settings";
import { appUrl, publishingMode } from "./mode";
import { mediaDir, mediaFile } from "./paths";
import {
  captionLimit,
  isPlatform,
  platformById,
  platformSupports,
  PLATFORMS,
  type PlatformId,
} from "./platforms";
import { publishDuePosts, publishPostById } from "./scheduler";
import { listActiveAccounts, removeConnectedAccount, startConnectLink } from "./composio/accounts";
import { resolveAuthConfigId } from "./composio/auth-configs";
import type { Bootstrap, ConnectionDTO } from "./types";

function cleanCaption(value: unknown) {
  if (typeof value !== "string") throw new Error("Write a caption.");
  const caption = value.trim();
  if (!caption) throw new Error("Write a caption.");
  return caption;
}

async function connectedPlatforms() {
  const connections = await listConnections();
  return new Set(connections.filter((item) => item.status === "connected").map((item) => item.platform));
}

function assertPlatforms(platforms: PlatformId[], kind: Kind, connected: Set<PlatformId>) {
  if (!platforms.length) throw new Error("Choose at least one account.");
  for (const platform of platforms) {
    const info = platformById(platform);
    if (!platformSupports(platform, kind)) {
      throw new Error(`${info.label} does not take ${kind === "video" ? "video" : "images"}.`);
    }
    if (!connected.has(platform)) throw new Error(`Connect ${info.label} first.`);
  }
  const limit = captionLimit(platforms);
  return limit;
}

export async function listConnections(): Promise<ConnectionDTO[]> {
  if (publishingMode() === "demo") {
    const rows = listDemoConnections();
    return PLATFORMS.map((platform) => {
      const row = rows.find((item) => item.platform === platform.id);
      return {
        platform: platform.id,
        status: row?.status === "connected" ? "connected" : "disconnected",
        displayName: row?.display_name ?? null,
        handle: row?.handle ?? null,
        authReady: true,
      };
    });
  }
  let accounts: Awaited<ReturnType<typeof listActiveAccounts>> = [];
  try {
    accounts = await listActiveAccounts();
  } catch {
    // A wrong or unreachable Composio key should not break the whole app.
    accounts = [];
  }
  return PLATFORMS.map((platform) => {
    const matches = accounts
      .filter((item) => item.toolkit === platform.toolkit)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const match = matches[0];
    return {
      platform: platform.id,
      status: match ? "connected" : "disconnected",
      displayName: match?.alias ?? null,
      handle: match?.alias ?? null,
      // Lumen finds or creates the Composio sign-in setup itself when Connect is tapped.
      authReady: true,
    };
  });
}

export async function bootstrap(): Promise<Bootstrap> {
  await publishDuePosts("browser reload");
  const provider = await getMediaProvider();
  return {
    assets: listAssets(),
    posts: listPosts(),
    connections: await listConnections(),
    mode: {
      generation: provider.mode,
      publishing: publishingMode(),
      generator: provider.id,
    },
    settings: getStudioSettings(),
  };
}

export async function generateAsset(input: {
  prompt?: unknown;
  kind?: unknown;
  aspectRatio?: unknown;
  style?: unknown;
  preset?: unknown;
  model?: unknown;
  settings?: unknown;
  imageAssetIds?: unknown;
  edit?: unknown;
}) {
  const rawPrompt = typeof input.prompt === "string" ? input.prompt.trim() : "";
  if (rawPrompt.length < 3) throw new Error("Describe the image or clip in a few words.");
  if (typeof input.kind !== "string" || !isKind(input.kind)) throw new Error("Choose image or video.");
  if (typeof input.aspectRatio !== "string" || !isAspect(input.aspectRatio)) throw new Error("Choose an aspect ratio.");
  if (typeof input.style !== "string" || !isStyle(input.style)) throw new Error("Choose a style.");
  if (typeof input.preset !== "string" || !isPreset(input.preset)) throw new Error("Choose a preset.");
  const edit = input.edit === true;

  const explicitIds = Array.isArray(input.imageAssetIds)
    ? input.imageAssetIds.filter((id): id is string => typeof id === "string" && /^[\w-]+$/.test(id))
    : [];
  const taggedIds = uniqueTagIds(rawPrompt);
  const mergedIds = [...new Set([...explicitIds, ...taggedIds])];

  const known = new Set<string>();
  const imageAssetIds: string[] = [];
  const missing: string[] = [];
  for (const id of mergedIds) {
    const row = getAssetRow(id);
    if (!row) {
      missing.push(id);
      continue;
    }
    if (!row.mime.startsWith("image/")) {
      throw new Error("Only photos can be tagged for editing. Remove any video tags and try again.");
    }
    known.add(id);
    imageAssetIds.push(id);
  }
  if (missing.length) {
    throw new Error(
      missing.length === 1
        ? "One tagged photo is no longer in the library. Remove that tag and try again."
        : missing.length + " tagged photos are no longer in the library. Remove those tags and try again.",
    );
  }

  const { cleanPrompt } = resolvePromptText(rawPrompt, known);
  const prompt = cleanPrompt.length >= 3 ? cleanPrompt : rawPrompt.replace(/@\{[0-9a-fA-F-]{36}\}/g, "").trim();
  if (prompt.length < 3) throw new Error("Describe the image or clip in a few words.");

  const provider = await getMediaProvider();
  const saved = getStudioSettings();
  const requested = typeof input.model === "string" ? findModel(input.model) : undefined;
  const model =
    requested && requested.kind === input.kind
      ? requested
      : findModel(input.kind === "video" ? saved.videoModel : saved.imageModel) ??
        defaultModelFor(input.kind, { edit });

  if (imageAssetIds.length && !modelAcceptsImages(model)) {
    throw new Error(
      model.label +
        " only works from text. Remove the tagged photos, or switch to an edit model like Qwen Image 3 Edit or Grok Imagine 2.0.",
    );
  }
  if ((edit || model.editOnly) && imageAssetIds.length === 0) {
    throw new Error("Add a photo to edit — upload one, pick from the library, or type @ in the prompt.");
  }
  if (model.refs && imageAssetIds.length > model.refs.maxImages) {
    throw new Error(
      model.label +
        " can use up to " +
        model.refs.maxImages +
        " photo" +
        (model.refs.maxImages === 1 ? "" : "s") +
        ". Remove some and try again.",
    );
  }

  const settings = sanitizeSettings(model, input.settings ?? saved.models[model.id]);
  const output = await provider.generate({
    prompt,
    kind: input.kind,
    aspectRatio: input.aspectRatio,
    style: input.style,
    preset: input.preset,
    model: model.id,
    settings,
    imageAssetIds,
    edit,
  });
  const id = crypto.randomUUID();
  fs.mkdirSync(mediaDir, { recursive: true });
  fs.writeFileSync(mediaFile(id, output.ext), output.bytes);
  const size = aspectSize(input.aspectRatio);
  const source: AssetSource = imageAssetIds.length || edit ? "edited" : "generated";
  insertAsset({
    id,
    kind: input.kind,
    prompt: rawPrompt,
    style: input.style,
    aspect_ratio: input.aspectRatio,
    preset: input.preset,
    width: output.width || size.width,
    height: output.height || size.height,
    duration_seconds: output.durationSeconds ?? null,
    ext: output.ext,
    mime: output.mime,
    provider: provider.id,
    source,
    created_at: new Date().toISOString(),
  });
  const row = getAssetRow(id);
  if (!row) throw new Error("The new media could not be saved.");
  return toAsset(row);
}

const UPLOAD_MAX_BYTES = 12 * 1024 * 1024;
const UPLOAD_TYPES: Record<string, { ext: string; kind: Kind }> = {
  "image/jpeg": { ext: "jpg", kind: "image" },
  "image/jpg": { ext: "jpg", kind: "image" },
  "image/png": { ext: "png", kind: "image" },
  "image/webp": { ext: "webp", kind: "image" },
  "image/gif": { ext: "gif", kind: "image" },
  "video/mp4": { ext: "mp4", kind: "video" },
  "video/quicktime": { ext: "mov", kind: "video" },
  "video/webm": { ext: "webm", kind: "video" },
};

/** Save an uploaded photo or clip into the library so it can be reused and tagged. */
export async function uploadLibraryAsset(input: {
  bytes: Buffer;
  mime: string;
  filename?: string;
  prompt?: string;
}) {
  const mime = (input.mime || "").split(";")[0].trim().toLowerCase();
  const meta = UPLOAD_TYPES[mime];
  if (!meta) {
    throw new Error("Upload a JPG, PNG, WebP, GIF, MP4, MOV, or WEBM file.");
  }
  if (!input.bytes?.length) throw new Error("That file looks empty.");
  if (input.bytes.length > UPLOAD_MAX_BYTES) {
    throw new Error("That file is too large. Keep uploads under 12 MB.");
  }
  const label =
    (typeof input.prompt === "string" && input.prompt.trim()) ||
    (typeof input.filename === "string" && input.filename.trim()) ||
    (meta.kind === "video" ? "Uploaded video" : "Uploaded photo");
  const id = crypto.randomUUID();
  fs.mkdirSync(mediaDir, { recursive: true });
  fs.writeFileSync(mediaFile(id, meta.ext), input.bytes);
  insertAsset({
    id,
    kind: meta.kind,
    prompt: label.slice(0, 200),
    style: "natural",
    aspect_ratio: "1:1",
    preset: meta.kind === "video" ? "motion" : "still",
    width: 0,
    height: 0,
    duration_seconds: null,
    ext: meta.ext,
    mime: mime === "image/jpg" ? "image/jpeg" : mime,
    provider: "upload",
    source: "uploaded",
    created_at: new Date().toISOString(),
  });
  const row = getAssetRow(id);
  if (!row) throw new Error("The upload could not be saved.");
  return toAsset(row);
}

function readPlatforms(value: unknown) {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string" || !isPlatform(item))) {
    throw new Error("Choose at least one account.");
  }
  return [...new Set(value)] as PlatformId[];
}

export async function createScheduledPost(input: {
  assetId?: unknown;
  caption?: unknown;
  scheduledAt?: unknown;
  platforms?: unknown;
  publishNow?: unknown;
}) {
  if (typeof input.assetId !== "string") throw new Error("Choose a piece of media.");
  const asset = getAssetRow(input.assetId);
  if (!asset) throw new Error("That media is no longer in the library.");
  const caption = cleanCaption(input.caption);
  const platforms = readPlatforms(input.platforms);
  const connected = await connectedPlatforms();
  const limit = assertPlatforms(platforms, asset.kind, connected);
  if (caption.length > limit) {
    throw new Error(`Shorten the caption to ${limit} characters for the accounts you picked.`);
  }
  const publishNow = input.publishNow === true;
  let scheduledAt = new Date().toISOString();
  if (!publishNow) {
    if (typeof input.scheduledAt !== "string") throw new Error("Choose a date and time.");
    const when = new Date(input.scheduledAt);
    if (Number.isNaN(when.getTime())) throw new Error("Choose a valid date and time.");
    scheduledAt = when.toISOString();
  }
  const id = crypto.randomUUID();
  const immediate = publishNow || new Date(scheduledAt).getTime() <= Date.now();
  insertPost({
    id,
    assetId: asset.id,
    caption,
    scheduledAt: immediate ? new Date().toISOString() : scheduledAt,
    status: "scheduled",
    createdAt: new Date().toISOString(),
    platforms,
  });
  if (immediate) return publishPostById(id, "now");
  const post = getPost(id);
  if (!post) throw new Error("The post could not be saved.");
  return post;
}

export async function publishExisting(id: string) {
  return publishPostById(id, "now");
}

/**
 * Move a scheduled post to another day/time (calendar drag). Only the time
 * changes: caption and accounts stay as they are, and nothing is published.
 * Unlike saving from the post sheet, a time in the past is refused instead of
 * publishing straight away.
 */
export async function reschedulePost(id: string, scheduledAtInput: unknown) {
  const post = getPost(id);
  if (!post) throw new Error("That post is no longer on the calendar.");
  if (post.status === "published" || post.status === "publishing") {
    throw new Error("This post has already gone out, so it can't be moved.");
  }
  if (post.status !== "scheduled") {
    throw new Error("Only scheduled posts can be dragged to another day.");
  }
  if (typeof scheduledAtInput !== "string") throw new Error("Choose a date and time.");
  const when = new Date(scheduledAtInput);
  if (Number.isNaN(when.getTime())) throw new Error("Choose a valid date and time.");
  if (when.getTime() <= Date.now() + 30_000) {
    throw new Error("That time has already passed, so the post stayed where it was.");
  }
  updatePostFields(id, { scheduledAt: when.toISOString() });
  const updated = getPost(id);
  if (!updated) throw new Error("That post is no longer on the calendar.");
  return updated;
}

export async function updateScheduledPost(
  id: string,
  input: { caption?: unknown; scheduledAt?: unknown; platforms?: unknown; publishNow?: unknown },
) {
  const post = getPost(id);
  if (!post) throw new Error("That post is no longer on the calendar.");
  if (post.status === "published" || post.status === "publishing") {
    throw new Error("This post has already gone out.");
  }
  const caption = input.caption === undefined ? post.caption : cleanCaption(input.caption);
  const platforms =
    input.platforms === undefined ? post.targets.map((target) => target.platform) : readPlatforms(input.platforms);
  const connected = await connectedPlatforms();
  const limit = assertPlatforms(platforms, post.asset.kind, connected);
  if (caption.length > limit) {
    throw new Error(`Shorten the caption to ${limit} characters for the accounts you picked.`);
  }
  let scheduledAt = post.scheduledAt;
  if (typeof input.scheduledAt === "string") {
    const when = new Date(input.scheduledAt);
    if (Number.isNaN(when.getTime())) throw new Error("Choose a valid date and time.");
    scheduledAt = when.toISOString();
  }
  const nextKey = platforms.slice().sort().join(",");
  const prevKey = post.targets
    .map((target) => target.platform)
    .slice()
    .sort()
    .join(",");
  if (nextKey !== prevKey) {
    if (post.targets.some((target) => target.status === "published")) {
      throw new Error("Some accounts already received this post, so the account list stays as it is.");
    }
    replacePlatforms(id, platforms);
  }
  updatePostFields(id, { caption, scheduledAt, error: null });
  if (input.publishNow === true || new Date(scheduledAt).getTime() <= Date.now()) {
    return publishPostById(id, "now");
  }
  // A post that failed earlier and is now moved to a future time should wait for
  // that time. The scheduler only picks up posts marked "scheduled", so put it
  // (and its failed accounts) back in line and clear the old error.
  if (post.status === "failed") {
    setPostStatus(id, "scheduled", null, null);
    for (const target of post.targets) {
      if (target.status === "failed") markTarget(id, target.platform, "pending", null, null);
    }
  }
  const updated = getPost(id);
  if (!updated) throw new Error("That post is no longer on the calendar.");
  return updated;
}

export async function removeScheduledPost(id: string) {
  if (!deletePost(id)) throw new Error("That post is no longer on the calendar.");
}

export async function changeConnection(platform: PlatformId, action: "connect" | "disconnect") {
  if (publishingMode() === "demo") {
    if (action === "connect") {
      upsertConnection({
        platform,
        status: "connected",
        displayName: "Demo account",
        handle: "@demo",
      });
    } else {
      upsertConnection({ platform, status: "disconnected", displayName: null, handle: null });
    }
    return { ok: true as const };
  }
  const info = platformById(platform);
  const accounts = await listActiveAccounts();
  if (action === "disconnect") {
    const matches = accounts
      .filter((item) => item.toolkit === info.toolkit)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    if (matches[0]) await removeConnectedAccount(matches[0].id);
    return { ok: true as const };
  }
  let authConfigId: string;
  try {
    authConfigId = await resolveAuthConfigId(info.toolkit, info.authEnv);
  } catch {
    throw new Error(`Could not prepare the ${info.label} sign-in in Composio. Check the Composio key in Settings, or set ${info.authEnv}.`);
  }
  const redirectUrl = await startConnectLink(authConfigId, `${appUrl()}/connections?connected=${platform}`);
  return { ok: true as const, redirectUrl };
}
