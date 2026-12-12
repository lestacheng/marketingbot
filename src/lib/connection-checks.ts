import { resolveComposio, resolveHiggsfield, type HiggsfieldCreds } from "./credentials";

/**
 * Connection checks for Settings -> Connections. These only read; they never
 * generate media (no Higgsfield credits used) and never publish anything.
 */

export type CheckResult = {
  ok: boolean;
  state: "connected" | "failed" | "missing";
  message: string;
};

const HIGGSFIELD_API = "https://api.higgsfield.ai";
const COMPOSIO_API = "https://backend.composio.dev";
// A request id that does not exist. Higgsfield answers 404 for a valid key and
// 401 for a bad one, so this checks the key without starting a generation.
const NO_SUCH_REQUEST = "00000000-0000-4000-8000-000000000000";

export async function checkHiggsfield(creds: HiggsfieldCreds | null): Promise<CheckResult> {
  if (!creds) {
    return { ok: false, state: "missing", message: "No Higgsfield key yet. Paste your key ID and secret, then tap Save." };
  }
  try {
    const response = await fetch(HIGGSFIELD_API + "/requests/" + NO_SUCH_REQUEST + "/status", {
      headers: { Authorization: "Key " + creds.id + ":" + creds.secret, Accept: "application/json" },
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
    if (response.status === 401 || response.status === 403) {
      return {
        ok: false,
        state: "failed",
        message: "Higgsfield did not accept this key. Copy the key ID and secret again from console.higgsfield.ai and try again.",
      };
    }
    if (response.status === 404 || response.ok) {
      return { ok: true, state: "connected", message: "Connected to Higgsfield. Your key works." };
    }
    if (response.status === 429) {
      return { ok: false, state: "failed", message: "Higgsfield is busy right now. Try the test again in a minute." };
    }
    return { ok: false, state: "failed", message: "Higgsfield answered with an unexpected error (" + response.status + "). Try again later." };
  } catch {
    return { ok: false, state: "failed", message: "Could not reach Higgsfield. Check your internet connection and try again." };
  }
}

export async function checkComposio(key: string | null): Promise<CheckResult> {
  if (!key) {
    return { ok: false, state: "missing", message: "No Composio key yet. Paste your Composio API key, then tap Save." };
  }
  try {
    const response = await fetch(COMPOSIO_API + "/api/v3/connected_accounts?limit=1", {
      headers: { "x-api-key": key, Accept: "application/json" },
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
    if (response.ok) {
      return { ok: true, state: "connected", message: "Connected to Composio. Your key works." };
    }
    if (response.status === 401 || response.status === 403) {
      return {
        ok: false,
        state: "failed",
        message: "Composio did not accept this key. Copy the API key again from app.composio.dev and try again.",
      };
    }
    if (response.status === 429) {
      return { ok: false, state: "failed", message: "Composio is busy right now. Try the test again in a minute." };
    }
    return { ok: false, state: "failed", message: "Composio answered with an unexpected error (" + response.status + "). Try again later." };
  } catch {
    return { ok: false, state: "failed", message: "Could not reach Composio. Check your internet connection and try again." };
  }
}

export function currentHiggsfield() {
  return resolveHiggsfield()?.creds ?? null;
}

export function currentComposio() {
  return resolveComposio()?.key ?? null;
}
