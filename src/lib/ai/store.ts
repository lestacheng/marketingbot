import { getDb } from "../db";
import { cleanKey, maskKey } from "../credentials";
import { AI_PROVIDERS, isAiProvider, normalizeBaseUrl, type AiProviderId } from "./providers";

/**
 * The AI assistant connection saved from Settings -> Connections.
 * Stored in the same local SQLite "connection_keys" record as the Higgsfield and
 * Composio keys (data/lumen.db), so it survives restarts. Other keys in that
 * record are left exactly as they are. The full key never leaves the server.
 */

export type SavedAi = {
  provider: AiProviderId;
  apiKey: string;
  model: string;
  baseUrl?: string;
};

const KEY = "connection_keys";

function readAll(): Record<string, unknown> {
  const row = getDb().prepare("SELECT value FROM meta WHERE key = ?").get(KEY) as { value: string } | undefined;
  if (!row) return {};
  try {
    const parsed = JSON.parse(row.value) as Record<string, unknown>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeAll(next: Record<string, unknown>) {
  getDb()
    .prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .run(KEY, JSON.stringify(next));
}

export function savedAi(): SavedAi | null {
  const raw = readAll().ai as Partial<SavedAi> | undefined;
  if (!raw || !isAiProvider(raw.provider) || typeof raw.model !== "string" || !raw.model) return null;
  const apiKey = cleanKey(raw.apiKey);
  const baseUrl = raw.provider === "custom" ? normalizeBaseUrl(raw.baseUrl) ?? undefined : undefined;
  if (raw.provider === "custom" && !baseUrl) return null;
  if (!apiKey && raw.provider !== "custom") return null;
  return { provider: raw.provider, apiKey, model: raw.model, baseUrl };
}

export function saveAi(next: SavedAi) {
  const all = readAll();
  const ai: SavedAi = { provider: next.provider, apiKey: next.apiKey, model: next.model };
  if (next.provider === "custom" && next.baseUrl) ai.baseUrl = next.baseUrl;
  writeAll({ ...all, ai });
}

export function removeAi() {
  const all = readAll();
  delete all.ai;
  writeAll(all);
}

export type AiStatus = {
  configured: boolean;
  provider: AiProviderId | null;
  model: string | null;
  baseUrl: string | null;
  keyHint: string | null;
  providers: typeof AI_PROVIDERS;
};

export function aiStatus(): AiStatus {
  const saved = savedAi();
  return {
    configured: Boolean(saved),
    provider: saved?.provider ?? null,
    model: saved?.model ?? null,
    baseUrl: saved?.baseUrl ?? null,
    keyHint: saved?.apiKey ? maskKey(saved.apiKey) : null,
    providers: AI_PROVIDERS,
  };
}
