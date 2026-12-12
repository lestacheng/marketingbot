import { jsonError } from "@/lib/http";
import { uploadLibraryAsset } from "@/lib/studio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      if (!(file instanceof File)) throw new Error("Choose a photo or video to upload.");
      const bytes = Buffer.from(await file.arrayBuffer());
      const prompt = typeof form.get("prompt") === "string" ? String(form.get("prompt")) : undefined;
      return Response.json(
        await uploadLibraryAsset({ bytes, mime: file.type || "application/octet-stream", filename: file.name, prompt }),
      );
    }
    const body = (await request.json()) as { dataUrl?: string; filename?: string; prompt?: string; mime?: string };
    if (typeof body.dataUrl !== "string" || !body.dataUrl.startsWith("data:")) {
      throw new Error("Choose a photo or video to upload.");
    }
    const match = /^data:([^;]+);base64,(.+)$/s.exec(body.dataUrl);
    if (!match) throw new Error("That file could not be read. Try another format.");
    const bytes = Buffer.from(match[2], "base64");
    return Response.json(
      await uploadLibraryAsset({
        bytes,
        mime: body.mime || match[1],
        filename: body.filename,
        prompt: body.prompt,
      }),
    );
  } catch (error) {
    return jsonError(error);
  }
}
