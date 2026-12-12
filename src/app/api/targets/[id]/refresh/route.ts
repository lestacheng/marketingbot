import { jsonError } from "@/lib/http";
import { fetchBusinessDiscovery } from "@/lib/composio/discovery";
import { seedIdeasFromInsights } from "@/lib/approvals";
import { getWatchTarget, saveWatchFetch } from "@/lib/watch-targets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_request: Request, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const current = getWatchTarget(id);
    if (!current) return Response.json({ error: "That watched store is gone." }, { status: 404 });

    const result = await fetchBusinessDiscovery(current.username);
    if (!result.ok) {
      const target = saveWatchFetch(id, { ok: false, error: result.error });
      return Response.json({ target, ok: false, error: result.error });
    }

    const target = saveWatchFetch(id, {
      ok: true,
      profile: result.profile,
      posts: result.posts,
    });

    // Prepare post-idea suggestions for the approval queue. Nothing is generated or published.
    if (target?.insights?.suggestedIdeas?.length) {
      seedIdeasFromInsights(id, target.insights.suggestedIdeas);
    }

    return Response.json({ target, ok: true });
  } catch (error) {
    return jsonError(error, 500);
  }
}
