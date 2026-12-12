import { jsonError } from "@/lib/http";
import { isPlatform } from "@/lib/platforms";
import { changeConnection } from "@/lib/studio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ platform: string }> }) {
  try {
    const { platform } = await context.params;
    if (!isPlatform(platform)) throw new Error("Unknown network.");
    const body = (await request.json()) as { action?: string };
    if (body.action !== "connect" && body.action !== "disconnect") {
      throw new Error("Choose connect or disconnect.");
    }
    return Response.json(await changeConnection(platform, body.action));
  } catch (error) {
    return jsonError(error);
  }
}
