import { publishLive, type PublishAsset } from "./composio/publish";
import {
  claimPost,
  duePosts,
  getAssetRow,
  getPost,
  markTarget,
  setPostStatus,
  stuckPublishingPosts,
} from "./db";
import { mediaFile } from "./paths";
import { publishingMode } from "./mode";
import { platformById, type PlatformId } from "./platforms";
import type { PostStatus } from "./types";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function deliver(platform: PlatformId, postId: string, caption: string, asset: PublishAsset) {
  if (publishingMode() === "demo") {
    await sleep(220);
    return `demo_${platform}_${postId.slice(0, 8)}`;
  }
  return publishLive(platform, { postId, caption, asset });
}

/** Thrown when another publish run (browser reload, background timer, tick) already took this post. */
export class PostNotClaimedError extends Error {}

/** In-flight publishes in this Node process — skipped by stuck recovery. */
const publishingNow = new Set<string>();

export function isPublishingInProcess(id: string) {
  return publishingNow.has(id);
}

/**
 * After a crash or restart, posts can stay marked "publishing" forever.
 * Turn them into a clear failed state so Retry works, without touching
 * targets that already got an external id (already posted).
 */
export function recoverStuckPublishingPosts(activeIds: Set<string> = publishingNow) {
  const stuck = stuckPublishingPosts().filter((post) => !activeIds.has(post.id));
  const recovered: string[] = [];
  for (const post of stuck) {
    for (const target of post.targets) {
      if (target.status === "published" || target.externalId) {
        if (target.status !== "published") {
          markTarget(post.id, target.platform, "published", target.externalId, null);
        }
        continue;
      }
      markTarget(post.id, target.platform, "failed", null, "Publishing stopped before it finished.");
    }
    const refreshed = getPost(post.id);
    const targets = refreshed?.targets ?? post.targets;
    const allDone = targets.length > 0 && targets.every((t) => t.status === "published" || Boolean(t.externalId));
    if (allDone) {
      setPostStatus(post.id, "published", null, post.publishedAt ?? new Date().toISOString());
    } else {
      setPostStatus(
        post.id,
        "failed",
        "Publishing stopped before it finished. Check Instagram before you retry — it may already be there.",
        null,
      );
    }
    recovered.push(post.id);
  }
  return recovered;
}

export async function publishPostById(id: string, reason: "due" | "now") {
  const existing = getPost(id);
  if (!existing) throw new Error("That post is no longer on the calendar.");
  if (existing.status === "published") return existing;
  if (existing.status === "publishing" && publishingNow.has(id)) {
    throw new PostNotClaimedError("This post is already going out.");
  }
  if (existing.status === "publishing" && !publishingNow.has(id)) {
    recoverStuckPublishingPosts();
  }
  const refreshed = getPost(id);
  if (!refreshed) throw new Error("That post is no longer on the calendar.");
  if (refreshed.status === "published") return refreshed;
  const from: PostStatus[] = reason === "due" ? ["scheduled"] : ["scheduled", "failed"];
  // Atomic claim: UPDATE ... WHERE status IN (...) succeeds for exactly one caller,
  // even when the browser reload and the background timer run at the same moment.
  if (!claimPost(id, from)) throw new PostNotClaimedError("This post can no longer be published.");
  publishingNow.add(id);
  try {
    return await publishClaimedPost(id, refreshed);
  } finally {
    publishingNow.delete(id);
  }
}

async function publishClaimedPost(id: string, existing: NonNullable<ReturnType<typeof getPost>>) {
  const row = getAssetRow(existing.assetId);
  if (!row) {
    setPostStatus(id, "failed", "The media file is missing.", null);
    throw new Error("The media file is missing.");
  }

  const errors: string[] = [];
  for (const target of existing.targets) {
    if (target.status === "published") continue;
    try {
      markTarget(id, target.platform, "publishing", null, null);
      const externalId = await deliver(target.platform, id, existing.caption, {
        id: row.id,
        kind: row.kind,
        ext: row.ext,
        filePath: mediaFile(row.id, row.ext),
      });
      markTarget(id, target.platform, "published", externalId, null);
    } catch (error) {
      const text = error instanceof Error ? error.message : "Publish failed.";
      errors.push(`${platformById(target.platform).label}: ${text}`);
      markTarget(id, target.platform, "failed", null, text);
    }
  }

  const updated = getPost(id);
  const targets = updated?.targets ?? [];
  const allPublished = targets.length > 0 && targets.every((target) => target.status === "published");
  setPostStatus(
    id,
    allPublished ? "published" : "failed",
    errors.length ? errors.join(" ") : null,
    allPublished ? new Date().toISOString() : null,
  );
  const result = getPost(id);
  if (!result) throw new Error("That post is no longer on the calendar.");
  return result;
}

export type PublishSource = "background timer" | "browser reload" | "scheduler tick";

function label(id: string) {
  return id.slice(0, 8);
}

function when(iso: string) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleString("en-GB", { timeZone: "Asia/Hong_Kong", hour12: false }) + " HKT";
}

/** Remove anything that looks like a key or token before writing an error to the log. */
function safeError(text: string | null | undefined) {
  if (!text) return "unknown error";
  return text
    .replace(/(bearer\s+)[\w.\-]+/gi, "$1***")
    .replace(/((?:api[_-]?key|token|secret|authorization)["']?\s*[:=]\s*["']?)[^\s"',}]+/gi, "$1***")
    .replace(/\b[A-Za-z0-9_\-]{32,}\b/g, "***")
    .replace(/\s+/g, " ")
    .slice(0, 400);
}

type DueRun = { checked: number; published: string[]; failed: string[]; skipped: string[]; recovered: string[] };

const globalForScheduler = globalThis as unknown as { __lumenDueRun?: Promise<DueRun> };

/**
 * Publish every scheduled post whose time has come. Called by the open app
 * (browser reload), by POST /api/scheduler/tick, and by the background timer.
 * If a run is already in progress in this server, callers share that run instead
 * of starting a second one; the per-post claim in publishPostById is the final guard.
 */
export function publishDuePosts(source: PublishSource = "scheduler tick"): Promise<DueRun> {
  if (globalForScheduler.__lumenDueRun) return globalForScheduler.__lumenDueRun;
  const run = runDuePosts(source).finally(() => {
    globalForScheduler.__lumenDueRun = undefined;
  });
  globalForScheduler.__lumenDueRun = run;
  return run;
}

async function runDuePosts(source: PublishSource): Promise<DueRun> {
  const recovered = recoverStuckPublishingPosts();
  if (recovered.length) {
    console.warn("[scheduler] (" + source + ") recovered " + recovered.length + " stuck publishing post(s).");
  }
  const due = duePosts(new Date().toISOString());
  const published: string[] = [];
  const failed: string[] = [];
  const skipped: string[] = [];
  for (const item of due) {
    const id = item.id;
    try {
      const post = await publishPostById(id, "due");
      const platforms = post.targets.map((target) => target.platform).join(", ");
      if (post.status === "published") {
        published.push(id);
        console.log(
          "[scheduler] (" +
            source +
            ") published post " +
            label(id) +
            " to " +
            platforms +
            " (was scheduled for " +
            when(item.scheduled_at) +
            ").",
        );
      } else {
        failed.push(id);
        console.warn("[scheduler] (" + source + ") post " + label(id) + " failed: " + safeError(post.error));
      }
    } catch (error) {
      if (error instanceof PostNotClaimedError) {
        skipped.push(id);
        continue;
      }
      failed.push(id);
      console.warn(
        "[scheduler] (" +
          source +
          ") post " +
          label(id) +
          " failed: " +
          safeError(error instanceof Error ? error.message : String(error)),
      );
    }
  }
  return { checked: due.length, published, failed, skipped, recovered };
}
