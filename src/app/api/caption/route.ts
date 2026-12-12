import { type CaptionHelpInput } from "@/lib/caption-help";
import { helpCaption } from "@/lib/ai-caption";
import { jsonError } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Caption help. Uses the AI assistant saved in Settings -> Connections when there
 * is one; otherwise (or if the AI call fails) the on-device writer.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<CaptionHelpInput>;
    if (body.action !== "write" && body.action !== "improve") {
      throw new Error("Choose Write caption or Improve.");
    }
    const prompt = typeof body.prompt === "string" ? body.prompt : "";
    const caption = typeof body.caption === "string" ? body.caption : "";
    if (body.action === "write" && prompt.trim().length < 3 && caption.trim().length < 3) {
      throw new Error("Add a short description of the image first.");
    }
    if (body.action === "improve" && caption.trim().length < 1 && prompt.trim().length < 3) {
      throw new Error("Write a little text first, then tap Improve.");
    }
    const result = await helpCaption({
      action: body.action,
      prompt,
      caption,
      style: typeof body.style === "string" ? body.style : undefined,
      kind: body.kind === "video" ? "video" : body.kind === "image" ? "image" : undefined,
      captionStyle: body.captionStyle && typeof body.captionStyle === "object" ? body.captionStyle : undefined,
    });
    return Response.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
