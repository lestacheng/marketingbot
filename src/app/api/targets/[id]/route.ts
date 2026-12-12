import { jsonError } from "@/lib/http";
import { getWatchTarget, removeWatchTarget } from "@/lib/watch-targets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const target = getWatchTarget(id);
    if (!target) return Response.json({ error: "That watched store is gone." }, { status: 404 });
    return Response.json({ target });
  } catch (error) {
    return jsonError(error, 500);
  }
}

export async function DELETE(_request: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const ok = removeWatchTarget(id);
    if (!ok) return Response.json({ error: "That watched store is gone." }, { status: 404 });
    return Response.json({ deleted: true });
  } catch (error) {
    return jsonError(error, 500);
  }
}
