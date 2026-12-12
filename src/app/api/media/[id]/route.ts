import fs from "node:fs";
import { jsonError } from "@/lib/http";
import { getAssetRow } from "@/lib/db";
import { removeAsset } from "@/lib/assets";
import { mediaFile } from "@/lib/paths";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[\w-]+$/.test(id)) return new Response("Not found", { status: 404 });
  const asset = getAssetRow(id);
  if (!asset) return new Response("Not found", { status: 404 });
  const file = mediaFile(asset.id, asset.ext);
  if (!fs.existsSync(file)) return new Response("Not found", { status: 404 });
  const bytes = fs.readFileSync(file);
  const url = new URL(request.url);
  const asDownload = url.searchParams.get("download") === "1" || url.searchParams.get("download") === "true";
  const filename = (asset.prompt || "lumen").slice(0, 40).replace(/[^\w\-]+/g, "_") + "." + asset.ext;
  const base: Record<string, string> = {
    "Content-Type": asset.mime,
    "Cache-Control": asDownload ? "no-store" : "public, max-age=31536000, immutable",
    "Accept-Ranges": "bytes",
  };
  if (asDownload) {
    base["Content-Disposition"] = 'attachment; filename="' + filename + '"';
  }

  const range = request.headers.get("range");
  const match = range ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null;
  if (!asDownload && match && (match[1] || match[2])) {
    const size = bytes.length;
    let start = match[1] ? Number(match[1]) : size - Number(match[2]);
    let end = match[1] && match[2] ? Number(match[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(size - 1, end);
    if (start > end) {
      return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + size } });
    }
    return new Response(new Uint8Array(bytes.subarray(start, end + 1)), {
      status: 206,
      headers: {
        ...base,
        "Content-Range": "bytes " + start + "-" + end + "/" + size,
        "Content-Length": String(end - start + 1),
      },
    });
  }

  return new Response(new Uint8Array(bytes), { headers: base });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    if (!/^[\w-]+$/.test(id)) throw new Error("That item is no longer in the library.");
    const url = new URL(request.url);
    let confirm = url.searchParams.get("confirm") === "1" || url.searchParams.get("confirm") === "true";
    try {
      const body = (await request.json()) as { confirm?: boolean };
      if (body?.confirm === true) confirm = true;
    } catch {
      // no JSON body is fine
    }
    try {
      return Response.json(removeAsset(id, confirm));
    } catch (error) {
      const err = error as Error & { code?: string; preview?: unknown };
      if (err.code === "NEEDS_CONFIRM") {
        return Response.json({ error: err.message, needsConfirm: true, preview: err.preview }, { status: 409 });
      }
      throw error;
    }
  } catch (error) {
    return jsonError(error);
  }
}
