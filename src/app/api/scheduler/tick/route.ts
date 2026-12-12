import { jsonError } from "@/lib/http";
import { publishDuePosts } from "@/lib/scheduler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    return Response.json(await publishDuePosts(
      request.headers.get("x-lumen-scheduler") === "background" ? "background timer" : "scheduler tick",
    ));
  } catch (error) {
    return jsonError(error, 500);
  }
}
