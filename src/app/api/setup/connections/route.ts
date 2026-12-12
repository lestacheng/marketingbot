import {
  cleanKey,
  connectionsStatus,
  parseHiggsfieldPair,
  removeSavedComposioKey,
  removeSavedHiggsfieldKey,
  saveComposioKey,
  saveHiggsfieldKey,
} from "@/lib/credentials";
import { jsonError } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(connectionsStatus());
  } catch (error) {
    return jsonError(error);
  }
}

/** Save or remove a key saved in the app. Responses only contain masked hints. */
export async function PUT(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const provider = body.provider;
    const remove = body.remove === true;

    if (provider === "higgsfield") {
      if (remove) {
        removeSavedHiggsfieldKey();
      } else {
        const creds = parseHiggsfieldPair(body.keyId, body.keySecret);
        if (!creds) {
          throw new Error(
            "Paste both the key ID and the secret. If Higgsfield showed them as one line with a colon (key-id:key-secret), paste that whole line into either box.",
          );
        }
        saveHiggsfieldKey(creds);
      }
    } else if (provider === "composio") {
      if (remove) {
        removeSavedComposioKey();
      } else {
        const key = cleanKey(body.apiKey);
        if (!key) throw new Error("Paste your Composio API key first.");
        if (/\s/.test(key)) throw new Error("That Composio key has a space in it. Copy it again from app.composio.dev.");
        saveComposioKey(key);
      }
    } else {
      throw new Error("Unknown connection.");
    }
    return Response.json(connectionsStatus());
  } catch (error) {
    return jsonError(error);
  }
}
