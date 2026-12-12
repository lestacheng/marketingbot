import { jsonError } from "@/lib/http";
import { addWatchTarget, listWatchTargets } from "@/lib/watch-targets";
import { listApprovals } from "@/lib/approvals";
import { probeBusinessDiscoveryCapability } from "@/lib/composio/discovery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const probe = url.searchParams.get("probe") === "1";
    const targets = listWatchTargets();
    const approvals = listApprovals();
    let capability: { ok: boolean; message: string } | null = null;
    if (probe) {
      const result = await probeBusinessDiscoveryCapability();
      capability = result.ok
        ? {
            ok: true,
            message:
              "Business Discovery works on this Instagram connection (checked with a public sample account, not saved to your list).",
          }
        : {
            ok: false,
            message: result.error,
          };
    }
    return Response.json({ targets, approvals, capability });
  } catch (error) {
    return jsonError(error, 500);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const target = addWatchTarget(body);
    return Response.json({ target });
  } catch (error) {
    return jsonError(error);
  }
}
