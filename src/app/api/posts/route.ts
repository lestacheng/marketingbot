import { jsonError } from "@/lib/http";
import { createScheduledPost } from "@/lib/studio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    return Response.json(await createScheduledPost(body));
  } catch (error) {
    return jsonError(error);
  }
}
