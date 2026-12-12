import { jsonError } from "@/lib/http";
import { getStudioSettings, saveStudioSettings } from "@/lib/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(getStudioSettings());
  } catch (error) {
    return jsonError(error);
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    return Response.json(saveStudioSettings(body));
  } catch (error) {
    return jsonError(error);
  }
}
