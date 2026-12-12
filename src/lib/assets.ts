import fs from "node:fs";
import { deleteAsset, getAssetRow, postsForAsset } from "./db";
import { mediaFile } from "./paths";

export function previewDeleteAsset(id: string) {
  const row = getAssetRow(id);
  if (!row) throw new Error("That item is no longer in the library.");
  const posts = postsForAsset(id);
  return {
    id,
    prompt: row.prompt,
    ext: row.ext,
    mime: row.mime,
    postCount: posts.length,
    scheduledCount: posts.filter((p) => p.status === "scheduled" || p.status === "failed" || p.status === "publishing").length,
    publishedCount: posts.filter((p) => p.status === "published").length,
  };
}

/**
 * Removes a library item. If calendar posts use it, pass confirm=true after the
 * UI has shown the warning. Published posts are removed from Lumen's calendar
 * only — live posts on social networks are left alone.
 */
export function removeAsset(id: string, confirm: boolean) {
  const preview = previewDeleteAsset(id);
  if (!confirm && preview.postCount > 0) {
    const bits: string[] = [];
    if (preview.scheduledCount) bits.push(preview.scheduledCount + " still on the calendar");
    if (preview.publishedCount) bits.push(preview.publishedCount + " already published (calendar history only)");
    const detail = bits.length ? " It is used by " + bits.join(" and ") + "." : "";
    const err = new Error(
      "This item is on the calendar." +
        detail +
        " Confirm to delete it and remove those posts from Lumen. Nothing is deleted on Instagram or Facebook.",
    ) as Error & { code?: string; preview?: typeof preview };
    err.code = "NEEDS_CONFIRM";
    err.preview = preview;
    throw err;
  }
  const file = mediaFile(id, preview.ext);
  const result = deleteAsset(id);
  if (fs.existsSync(file)) {
    try {
      fs.unlinkSync(file);
    } catch {
      // DB row is gone; orphaned file is harmless.
    }
  }
  return { ...result, prompt: preview.prompt };
}
