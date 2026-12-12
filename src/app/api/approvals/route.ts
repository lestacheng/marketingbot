import { jsonError } from "@/lib/http";
import { createApproval, listApprovals } from "@/lib/approvals";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const statusParam = url.searchParams.get("status");
    const targetId = url.searchParams.get("targetId") ?? undefined;
    const status =
      statusParam === "pending" ||
      statusParam === "approved" ||
      statusParam === "rejected" ||
      statusParam === "cancelled"
        ? statusParam
        : undefined;
    return Response.json({ approvals: listApprovals({ status, targetId }) });
  } catch (error) {
    return jsonError(error, 500);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const item = createApproval(body);
    return Response.json({ approval: item });
  } catch (error) {
    return jsonError(error);
  }
}
