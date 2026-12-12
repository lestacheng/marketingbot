import { jsonError } from "@/lib/http";
import { bootstrap } from "@/lib/studio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await bootstrap());
  } catch (error) {
    return jsonError(error, 500);
  }
}
