import { jsonError } from "@/lib/http";
import { generateAsset } from "@/lib/studio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    return Response.json(await generateAsset(body));
  } catch (error) {
    return jsonError(error);
  }
}
