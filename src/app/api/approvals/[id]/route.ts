import { jsonError } from "@/lib/http";
import { decideApproval, getApproval } from "@/lib/approvals";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const approval = getApproval(id);
    if (!approval) return Response.json({ error: "That suggestion is gone." }, { status: 404 });
    return Response.json({ approval });
  } catch (error) {
    return jsonError(error, 500);
  }
}

export async function POST(request: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const body = await request.json();
    const approval = decideApproval(id, body?.decision);
    return Response.json({ approval });
  } catch (error) {
    return jsonError(error);
  }
}
