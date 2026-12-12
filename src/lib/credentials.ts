import { getDb } from "./db";

/**
 * API keys saved from Settings -> Connections.
 *
 * They live in the local SQLite database (data/lumen.db, bind-mounted into the
 * Docker container), so they survive restarts. A key saved in the app wins over
 * the same key in .env.local; when nothing is saved in the app, .env.local is
 * used exactly as before. Full secrets never leave the server: the UI only
 * receives a masked hint (last 4 characters).
 */

export type KeySource = "app" | "env" | null;

export type HiggsfieldCreds = { id: string; secret: string };

type SavedKeys = {
  higgsfield?: HiggsfieldCreds;
  composio?: string;
  /** Auth config ids Lumen created or found in Composio, per toolkit. */
  composioAuthConfigs?: Record<string, string>;
};

const KEY = "connection_keys";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readSaved(): SavedKeys {
  const row = getDb().prepare("SELECT value FROM meta WHERE key = ?").get(KEY) as { value: string } | undefined;
  if (!row) return {};
  try {
    const parsed = JSON.parse(row.value) as SavedKeys;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeSaved(next: SavedKeys) {
  getDb()
    .prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .run(KEY, JSON.stringify(next));
}

export function cleanKey(value: unknown) {
  return (typeof value === "string" ? value : "").trim().replace(/^["']|["']$/g, "").replace(/^Key\s+/i, "").trim();
}

/**
 * Accepts the Higgsfield key the way people paste it: separate ID + secret,
 * or the combined "key-id:key-secret" pasted into either box.
 */
export function parseHiggsfieldPair(idRaw: unknown, secretRaw: unknown, combinedRaw?: unknown): HiggsfieldCreds | null {
  const candidates = [cleanKey(combinedRaw)];
  const id = cleanKey(idRaw);
  const secret = cleanKey(secretRaw);
  for (const value of [secret, id]) {
    const colon = value.indexOf(":");
    if (colon > 0 && UUID.test(value.slice(0, colon))) candidates.unshift(value);
  }
  for (const combined of candidates) {
    const colon = combined.indexOf(":");
    if (colon > 0) {
      const a = combined.slice(0, colon).trim();
      const b = combined.slice(colon + 1).trim();
      if (a && b) return { id: a, secret: b };
    }
  }
  if (id && secret && !id.includes(":") && !secret.includes(":")) return { id, secret };
  return null;
}

function envHiggsfield(): HiggsfieldCreds | null {
  return parseHiggsfieldPair(process.env.HF_API_KEY_ID, process.env.HF_API_KEY_SECRET, process.env.HF_CREDENTIALS);
}

function savedHiggsfield(): HiggsfieldCreds | null {
  const saved = readSaved().higgsfield;
  if (saved && typeof saved.id === "string" && typeof saved.secret === "string" && saved.id && saved.secret) {
    return { id: saved.id, secret: saved.secret };
  }
  return null;
}

export function resolveHiggsfield(): { creds: HiggsfieldCreds; source: "app" | "env" } | null {
  const saved = savedHiggsfield();
  if (saved) return { creds: saved, source: "app" };
  const env = envHiggsfield();
  if (env) return { creds: env, source: "env" };
  return null;
}

export function saveHiggsfieldKey(creds: HiggsfieldCreds) {
  const saved = readSaved();
  writeSaved({ ...saved, higgsfield: creds });
}

export function removeSavedHiggsfieldKey() {
  const saved = readSaved();
  delete saved.higgsfield;
  writeSaved(saved);
}

function envComposio() {
  return cleanKey(process.env.COMPOSIO_API_KEY) || null;
}

export function resolveComposio(): { key: string; source: "app" | "env" } | null {
  const saved = cleanKey(readSaved().composio);
  if (saved) return { key: saved, source: "app" };
  const env = envComposio();
  if (env) return { key: env, source: "env" };
  return null;
}

export function saveComposioKey(key: string) {
  const saved = readSaved();
  writeSaved({ ...saved, composio: key });
}

export function removeSavedComposioKey() {
  const saved = readSaved();
  delete saved.composio;
  writeSaved(saved);
}

export function savedAuthConfig(toolkit: string) {
  return readSaved().composioAuthConfigs?.[toolkit]?.trim() || null;
}

export function rememberAuthConfig(toolkit: string, id: string) {
  const saved = readSaved();
  writeSaved({ ...saved, composioAuthConfigs: { ...(saved.composioAuthConfigs ?? {}), [toolkit]: id } });
}

/** "••••1234" — never more than the last 4 characters. */
export function maskKey(value: string | null | undefined) {
  if (!value) return null;
  const tail = value.length > 4 ? value.slice(-4) : "";
  return "••••" + tail;
}

export type ProviderKeyStatus = {
  configured: boolean;
  source: KeySource;
  savedInApp: boolean;
  envAvailable: boolean;
};

export type ConnectionsStatus = {
  higgsfield: ProviderKeyStatus & { idHint: string | null; secretHint: string | null };
  composio: ProviderKeyStatus & { keyHint: string | null };
};

export function connectionsStatus(): ConnectionsStatus {
  const hf = resolveHiggsfield();
  const comp = resolveComposio();
  return {
    higgsfield: {
      configured: Boolean(hf),
      source: hf?.source ?? null,
      savedInApp: Boolean(savedHiggsfield()),
      envAvailable: Boolean(envHiggsfield()),
      idHint: maskKey(hf?.creds.id),
      secretHint: maskKey(hf?.creds.secret),
    },
    composio: {
      configured: Boolean(comp),
      source: comp?.source ?? null,
      savedInApp: Boolean(cleanKey(readSaved().composio)),
      envAvailable: Boolean(envComposio()),
      keyHint: maskKey(comp?.key),
    },
  };
}
