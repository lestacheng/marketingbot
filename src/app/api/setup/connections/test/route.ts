import { checkComposio, checkHiggsfield, currentComposio, currentHiggsfield } from "@/lib/connection-checks";
import { cleanKey, parseHiggsfieldPair } from "@/lib/credentials";
import { jsonError } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Tests the key typed in the form if there is one, otherwise the saved key.
 * Read-only: nothing is generated or published.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    if (body.provider === "higgsfield") {
      const typed = cleanKey(body.keyId) || cleanKey(body.keySecret);
      if (typed) {
        const creds = parseHiggsfieldPair(body.keyId, body.keySecret);
        if (!creds) {
          return Response.json({
            ok: false,
            state: "failed",
            message:
              "Paste both the key ID and the secret. If Higgsfield showed them as one line with a colon (key-id:key-secret), paste that whole line into either box.",
          });
        }
        return Response.json(await checkHiggsfield(creds));
      }
      return Response.json(await checkHiggsfield(currentHiggsfield()));
    }
    if (body.provider === "composio") {
      const typed = cleanKey(body.apiKey);
      return Response.json(await checkComposio(typed || currentComposio()));
    }
    throw new Error("Unknown connection.");
  } catch (error) {
    return jsonError(error);
  }
}
