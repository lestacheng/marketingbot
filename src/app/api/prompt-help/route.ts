import { helpPrompt, type PromptHelpInput } from "@/lib/prompt-help";
import { jsonError } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Improve a generation prompt. Does not call Higgsfield or create media. */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<PromptHelpInput>;
    const prompt = typeof body.prompt === "string" ? body.prompt : "";
    if (prompt.trim().length < 3) {
      throw new Error("Write a short description first, then tap Improve prompt.");
    }
    const result = await helpPrompt({
      prompt,
      kind: body.kind === "video" ? "video" : body.kind === "image" ? "image" : undefined,
      style: typeof body.style === "string" ? body.style : undefined,
      aspectRatio: typeof body.aspectRatio === "string" ? body.aspectRatio : undefined,
    });
    return Response.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
