import fs from "node:fs";
import os from "node:os";
import type Sharp from "sharp";
import path from "node:path";
import type { Kind } from "../creative";
import { publicMediaUrl } from "../mode";
import type { PlatformId } from "../platforms";
import { platformById } from "../platforms";
import { listActiveAccounts, pickAccount } from "./accounts";
import { composioUserId, getComposio } from "./client";

/**
 * What Composio expects for a file input (parameters marked FileUploadable in a
 * tool's schema, e.g. Instagram's image_file). A plain local path is rejected
 * with "Input should be a valid dictionary or instance of FileUploadable".
 * composio.files.upload() stages the local file and returns this descriptor.
 */
export type StagedFile = { name: string; mimetype: string; s3key: string };

/** Upload a local media file to Composio and get the FileUploadable descriptor for it. */
export async function stageLocalFile(filePath: string, toolSlug: string, toolkitSlug: string): Promise<StagedFile> {
  const composio = await getComposio();
  if (!composio) throw new Error("Composio is not set up. Add your Composio key in Settings.");
  if (!fs.existsSync(filePath)) throw new Error("The media file is missing.");
  let uploaded: Partial<StagedFile>;
  try {
    uploaded = await composio.files.upload({ file: filePath, toolSlug, toolkitSlug });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/api key|credential|unauthori/i.test(message)) {
      throw new Error("Composio did not accept the saved API key. Check it in Settings, Connections.");
    }
    throw new Error("Could not upload the media file to Composio. Check your connection and try again.");
  }
  if (!uploaded?.name || !uploaded?.mimetype || !uploaded?.s3key) {
    throw new Error("Composio did not return an uploaded file. Try again.");
  }
  return { name: uploaded.name, mimetype: uploaded.mimetype, s3key: uploaded.s3key };
}

// Instagram feed images: JPEG only, up to 8 MB, aspect ratio 4:5 to 1.91:1,
// width 320 to 1440 px (Meta's IG User Media reference).
const IG_MIN_RATIO = 4 / 5;
const IG_MAX_RATIO = 1.91;
const IG_MAX_WIDTH = 1440;
const IG_MIN_WIDTH = 320;
const IG_MAX_BYTES = 8 * 1024 * 1024;

export type PreparedImage = {
  filePath: string;
  width: number;
  height: number;
  bytes: number;
  padded: boolean;
  cleanup: () => void;
};

/**
 * Make a temporary copy of an image that Instagram's publishing API accepts,
 * without changing the stored original: convert PNG/WEBP to JPEG, and if the
 * picture is taller than 4:5 (or wider than 1.91:1) add a soft blurred border
 * instead of cropping it. Also keeps the width within 320-1440 px and the file
 * under 8 MB.
 */
// Webpack (Next dev server) rewrites a createRequire() call whose argument is not a
// string literal into undefined ("module.createRequire failed parsing argument."),
// which caused "requireFromHere is not a function". Getting Node's module builtin
// through process.getBuiltinModule() is not touched by webpack.
function loadSharp(): typeof Sharp {
  const nodeModule = process.getBuiltinModule("node:module");
  return nodeModule.createRequire(path.join(process.cwd(), "package.json"))("sharp") as typeof Sharp;
}

export async function prepareInstagramImage(filePath: string): Promise<PreparedImage> {
  // Loaded with require, not import: any ESM import of sharp (top-level or dynamic)
  // makes this module, and the scheduler and studio modules that lead to it, async
  // webpack modules, and /api/bootstrap then fails in dev ("bootstrap is not a function").
  const sharp = loadSharp();
  const meta = await sharp(filePath, { failOn: "none" }).rotate().metadata();
  const swapped = (meta.orientation ?? 1) >= 5;
  const width = (swapped ? meta.height : meta.width) ?? 0;
  const height = (swapped ? meta.width : meta.height) ?? 0;
  if (!width || !height) throw new Error("Could not read the image file.");

  const ratio = width / height;
  let canvasW = width;
  let canvasH = height;
  if (ratio < IG_MIN_RATIO) canvasW = Math.round(height * IG_MIN_RATIO);
  else if (ratio > IG_MAX_RATIO) canvasH = Math.round(width / IG_MAX_RATIO);
  const padded = canvasW !== width || canvasH !== height;

  let scale = 1;
  if (canvasW > IG_MAX_WIDTH) scale = IG_MAX_WIDTH / canvasW;
  else if (canvasW < IG_MIN_WIDTH) scale = IG_MIN_WIDTH / canvasW;
  const outW = Math.round(canvasW * scale);
  const outH = Math.round(canvasH * scale);
  const fgW = Math.max(1, Math.round(width * scale));
  const fgH = Math.max(1, Math.round(height * scale));

  const foreground = await sharp(filePath, { failOn: "none" })
    .rotate()
    .resize(fgW, fgH, { fit: "fill" })
    .flatten({ background: "#ffffff" })
    .toColourspace("srgb")
    .toBuffer();

  let pipeline = sharp(foreground);
  if (padded) {
    const background = await sharp(filePath, { failOn: "none" })
      .rotate()
      .resize(outW, outH, { fit: "cover" })
      .blur(40)
      .modulate({ brightness: 0.85 })
      .flatten({ background: "#ffffff" })
      .toColourspace("srgb")
      .toBuffer();
    pipeline = sharp(background).composite([{ input: foreground, gravity: "centre" }]);
  }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lumen-ig-"));
  const outPath = path.join(dir, "instagram.jpg");
  let info = await pipeline.clone().jpeg({ quality: 90, mozjpeg: true }).toFile(outPath);
  for (const quality of [82, 74, 66]) {
    if (info.size <= IG_MAX_BYTES) break;
    info = await pipeline.clone().jpeg({ quality, mozjpeg: true }).toFile(outPath);
  }
  return {
    filePath: outPath,
    width: info.width,
    height: info.height,
    bytes: info.size,
    padded,
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

const RASTER = new Set(["jpg", "jpeg", "png", "webp"]);
const TIKTOK_PHOTO = new Set(["jpg", "jpeg", "webp"]);
const VIDEO = new Set(["mp4", "mov", "webm"]);

export type PublishAsset = {
  id: string;
  kind: Kind;
  ext: string;
  filePath: string;
};

type Job = {
  postId: string;
  caption: string;
  asset: PublishAsset;
};

function requireEnv(name: string, hint: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Set ${name}. ${hint}`);
  return value;
}

function titleFrom(caption: string, max = 100) {
  const line = caption.split("\n")[0]?.trim() || "Untitled";
  return line.slice(0, max);
}

function tagsFrom(caption: string) {
  const found = [...caption.matchAll(/#([\p{L}\p{N}_]+)/gu)].map((match) => match[1]).slice(0, 8);
  return found.length ? found : ["lumen"];
}

function findId(value: unknown): string | null {
  const keys = ["id", "post_id", "media_id", "publish_id", "video_id", "creation_id", "tweet_id"];
  const queue: unknown[] = [value];
  const seen = new Set<unknown>();
  while (queue.length) {
    const current = queue.shift();
    if (!current || typeof current !== "object") continue;
    if (seen.has(current)) continue;
    seen.add(current);
    if (Array.isArray(current)) {
      queue.push(...current);
      continue;
    }
    const record = current as Record<string, unknown>;
    for (const key of keys) {
      const item = record[key];
      if (typeof item === "string" && item.trim()) return item;
      if (typeof item === "number") return String(item);
    }
    queue.push(...Object.values(record));
  }
  return null;
}

async function execute(slug: string, args: Record<string, unknown>, accountId: string) {
  const composio = await getComposio();
  if (!composio) throw new Error("Composio is not configured.");
  const result = await composio.tools.execute(slug, {
    userId: composioUserId(),
    connectedAccountId: accountId,
    arguments: args,
    dangerouslySkipVersionCheck: true,
  });
  if (!result.successful) {
    throw new Error(result.error || `${slug} failed.`);
  }
  return result.data;
}

function hosted(asset: PublishAsset, allowed: Set<string>) {
  if (!allowed.has(asset.ext.toLowerCase())) return null;
  return publicMediaUrl(asset.id);
}

async function publishInstagram(job: Job, accountId: string) {
  const igUserId = process.env.COMPOSIO_INSTAGRAM_IG_USER_ID?.trim() || "me";
  const caption = job.caption.replaceAll("#", "%23");
  const args: Record<string, unknown> = { ig_user_id: igUserId, caption };
  let prepared: PreparedImage | null = null;
  try {
    if (job.asset.kind === "video") {
      args.media_type = "REELS";
      args.share_to_feed = true;
      const url = hosted(job.asset, VIDEO);
      if (url) args.video_url = url;
      else if (VIDEO.has(job.asset.ext)) {
        args.video_file = await stageLocalFile(job.asset.filePath, "INSTAGRAM_POST_IG_USER_MEDIA", "instagram");
      } else {
        throw new Error("Instagram Reels need an MP4, MOV, or WEBM file, or a public video URL (MEDIA_PUBLIC_BASE_URL).");
      }
    } else {
      const url = hosted(job.asset, new Set(["jpg", "jpeg"]));
      if (url) args.image_url = url;
      else if (RASTER.has(job.asset.ext)) {
        prepared = await prepareInstagramImage(job.asset.filePath);
        args.image_file = await stageLocalFile(prepared.filePath, "INSTAGRAM_POST_IG_USER_MEDIA", "instagram");
      } else {
        throw new Error("Instagram needs a JPEG, PNG, or WEBP image. Demo artwork is SVG, so use a real media provider.");
      }
    }
    const container = await execute("INSTAGRAM_POST_IG_USER_MEDIA", args, accountId);
    const creationId = findId(container);
    if (!creationId) throw new Error("Instagram did not return a media container id.");
    const published = await execute(
      "INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH",
      {
        ig_user_id: igUserId,
        creation_id: creationId,
        max_wait_seconds: job.asset.kind === "video" ? 120 : 20,
      },
      accountId,
    );
    return findId(published) || creationId;
  } finally {
    prepared?.cleanup();
  }
}

async function publishFacebook(job: Job, accountId: string) {
  const pageId = requireEnv(
    "COMPOSIO_FACEBOOK_PAGE_ID",
    "Facebook posts go to a Page. Use the numeric Page id from List Managed Pages.",
  );
  if (job.asset.kind === "video") {
    const url = hosted(job.asset, VIDEO);
    const args: Record<string, unknown> = {
      page_id: pageId,
      title: titleFrom(job.caption, 100),
      description: job.caption,
      published: true,
    };
    if (url) args.file_url = url;
    else if (VIDEO.has(job.asset.ext)) args.video = await stageLocalFile(job.asset.filePath, "FACEBOOK_CREATE_VIDEO_POST", "facebook");
    else throw new Error("Facebook video posts need an MP4 or a public video URL.");
    const data = await execute("FACEBOOK_CREATE_VIDEO_POST", args, accountId);
    return findId(data) || "facebook-video";
  }
  const url = hosted(job.asset, RASTER);
  const args: Record<string, unknown> = {
    page_id: pageId,
    message: job.caption,
    published: true,
  };
  if (url) args.url = url;
  else if (RASTER.has(job.asset.ext)) args.photo = await stageLocalFile(job.asset.filePath, "FACEBOOK_CREATE_PHOTO_POST", "facebook");
  else throw new Error("Facebook photo posts need a JPEG, PNG, or WEBP. Demo artwork is SVG.");
  const data = await execute("FACEBOOK_CREATE_PHOTO_POST", args, accountId);
  return findId(data) || "facebook-photo";
}

async function publishTikTok(job: Job, accountId: string) {
  const privacy = process.env.COMPOSIO_TIKTOK_PRIVACY?.trim() || "SELF_ONLY";
  if (job.asset.kind === "video") {
    const url = hosted(job.asset, VIDEO);
    if (url) {
      const data = await execute(
        "TIKTOK_PUBLISH_VIDEO",
        { video_url: url, caption: job.caption, privacy_level: privacy, is_aigc: true },
        accountId,
      );
      return findId(data) || "tiktok-video";
    }
    if (!VIDEO.has(job.asset.ext)) {
      throw new Error("TikTok video posts need an MP4, or a public video URL via MEDIA_PUBLIC_BASE_URL.");
    }
    const data = await execute(
      "TIKTOK_UPLOAD_VIDEO",
      {
        file_to_upload: await stageLocalFile(job.asset.filePath, "TIKTOK_UPLOAD_VIDEO", "tiktok"),
        caption: job.caption,
        publish: true,
        privacy_level: privacy,
        is_aigc: true,
      },
      accountId,
    );
    return findId(data) || "tiktok-upload";
  }
  const url = hosted(job.asset, TIKTOK_PHOTO);
  if (!url) {
    throw new Error(
      "TikTok photo posts need a public JPEG or WEBP URL on a domain you verified with TikTok. Set MEDIA_PUBLIC_BASE_URL and use a real image provider.",
    );
  }
  const data = await execute(
    "TIKTOK_POST_PHOTO",
    {
      photo_images: [url],
      photo_cover_index: 0,
      post_mode: "DIRECT_POST",
      description: job.caption,
      title: titleFrom(job.caption, 90),
      privacy_level: privacy,
    },
    accountId,
  );
  return findId(data) || "tiktok-photo";
}

async function publishLinkedIn(job: Job, accountId: string) {
  const author = requireEnv(
    "COMPOSIO_LINKEDIN_AUTHOR_URN",
    "Use urn:li:person:… from LinkedIn's profile info action.",
  );
  if (job.asset.kind === "video") {
    throw new Error(
      "LinkedIn video posts need an uploaded video URN before LINKEDIN_CREATE_VIDEO_POST. This studio publishes LinkedIn image and text posts.",
    );
  }
  if (!RASTER.has(job.asset.ext)) {
    throw new Error("LinkedIn image posts need a JPEG, PNG, or WEBP. Demo artwork is SVG.");
  }
  const data = await execute(
    "LINKEDIN_CREATE_LINKED_IN_POST",
    {
      author,
      commentary: job.caption,
      visibility: "PUBLIC",
      lifecycleState: "PUBLISHED",
      images: [await stageLocalFile(job.asset.filePath, "LINKEDIN_CREATE_LINKED_IN_POST", "linkedin")],
    },
    accountId,
  );
  return findId(data) || "linkedin-post";
}

async function publishX(job: Job, accountId: string) {
  if (job.caption.length > 280) throw new Error("X posts must be 280 characters or fewer.");
  const uploadSlug = job.asset.kind === "video" ? "TWITTER_UPLOAD_LARGE_MEDIA" : "TWITTER_UPLOAD_MEDIA";
  const allowed = job.asset.kind === "video" ? VIDEO : RASTER;
  if (!allowed.has(job.asset.ext)) {
    throw new Error("X needs a JPEG, PNG, WEBP, or a video file. Demo artwork is SVG.");
  }
  const uploaded = await execute(
    uploadSlug,
    {
      media: await stageLocalFile(job.asset.filePath, uploadSlug, "twitter"),
      media_category: job.asset.kind === "video" ? "tweet_video" : "tweet_image",
    },
    accountId,
  );
  const mediaId = findId(uploaded);
  if (!mediaId) throw new Error("X accepted the upload but did not return a media id.");
  const data = await execute(
    "TWITTER_CREATION_OF_A_POST",
    { text: job.caption, media_media_ids: [mediaId] },
    accountId,
  );
  return findId(data) || mediaId;
}

async function publishThreads(job: Job, accountId: string) {
  const url =
    job.asset.kind === "video" ? hosted(job.asset, VIDEO) : hosted(job.asset, RASTER);
  if (!url) {
    throw new Error("Threads fetches media from a public URL. Set MEDIA_PUBLIC_BASE_URL and use a JPEG, PNG, or MP4.");
  }
  const args: Record<string, unknown> = {
    text: job.caption,
    media_type: job.asset.kind === "video" ? "VIDEO" : "IMAGE",
  };
  if (job.asset.kind === "video") args.video_url = url;
  else args.image_url = url;
  const data = await execute("THREADS_CREATE_POST", args, accountId);
  return findId(data) || "threads-post";
}

async function publishYouTube(job: Job, accountId: string) {
  if (job.asset.kind !== "video" || !VIDEO.has(job.asset.ext)) {
    throw new Error("YouTube uploads need an MP4, MOV, or WEBM file.");
  }
  const privacy = process.env.COMPOSIO_YOUTUBE_PRIVACY?.trim() || "unlisted";
  const data = await execute(
    "YOUTUBE_UPLOAD_VIDEO",
    {
      title: titleFrom(job.caption, 100),
      description: job.caption,
      tags: tagsFrom(job.caption),
      categoryId: process.env.COMPOSIO_YOUTUBE_CATEGORY_ID?.trim() || "22",
      privacyStatus: privacy === "public" || privacy === "private" ? privacy : "unlisted",
      videoFilePath: await stageLocalFile(job.asset.filePath, "YOUTUBE_UPLOAD_VIDEO", "youtube"),
    },
    accountId,
  );
  return findId(data) || "youtube-video";
}

const publishers: Record<PlatformId, (job: Job, accountId: string) => Promise<string>> = {
  instagram: publishInstagram,
  facebook: publishFacebook,
  tiktok: publishTikTok,
  linkedin: publishLinkedIn,
  x: publishX,
  threads: publishThreads,
  youtube: publishYouTube,
};

export async function publishLive(platform: PlatformId, job: Job) {
  const info = platformById(platform);
  const accounts = await listActiveAccounts();
  let account;
  try {
    account = pickAccount(accounts, info.toolkit, info.accountEnv);
  } catch {
    throw new Error(`${info.label} is not connected.`);
  }
  return publishers[platform](job, account.id);
}
