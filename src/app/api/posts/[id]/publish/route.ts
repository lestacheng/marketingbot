import { jsonError } from "@/lib/http";
import { publishExisting } from "@/lib/studio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    return Response.json(await publishExisting(id));
  } catch (error) {
    return jsonError(error);
  }
}
