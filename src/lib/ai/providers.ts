/**
 * AI assistant providers for Settings -> Connections -> "AI assistant".
 *
 * Each provider is called with its own official REST API:
 * - OpenAI-style (OpenAI, xAI, DeepSeek, Mistral, Groq, OpenRouter, custom):
 *     list  GET  {base}/models            Authorization: Bearer <key>
 *     chat  POST {base}/chat/completions
 * - Anthropic: list GET https://api.anthropic.com/v1/models (x-api-key + anthropic-version),
 *     chat POST /v1/messages
 * - Google Gemini: list GET /v1beta/models (x-goog-api-key), chat POST /v1beta/models/{model}:generateContent
 * - xAI: /v1/language-models lists only chat / image-understanding models (with modalities).
 * - OpenRouter: /api/v1/models is public, so the key itself is checked with GET /api/v1/key.
 *
 * API keys are only sent to the provider. They are never logged and never returned to the browser.
 */

export const AI_PROVIDER_IDS = [
  "openai",
  "anthropic",
  "gemini",
  "xai",
  "deepseek",
  "mistral",
  "groq",
  "openrouter",
  "custom",
] as const;

export type AiProviderId = (typeof AI_PROVIDER_IDS)[number];

export type AiProviderInfo = {
  id: AiProviderId;
  label: string;
  /** Where the user gets a key. */
  keyUrl: string;
  keyUrlLabel: string;
  needsBaseUrl: boolean;
  keyOptional: boolean;
};

export const AI_PROVIDERS: AiProviderInfo[] = [
  { id: "openai", label: "OpenAI (ChatGPT models)", keyUrl: "https://platform.openai.com/api-keys", keyUrlLabel: "platform.openai.com", needsBaseUrl: false, keyOptional: false },
  { id: "anthropic", label: "Anthropic (Claude)", keyUrl: "https://console.anthropic.com/settings/keys", keyUrlLabel: "console.anthropic.com", needsBaseUrl: false, keyOptional: false },
  { id: "gemini", label: "Google Gemini", keyUrl: "https://aistudio.google.com/apikey", keyUrlLabel: "aistudio.google.com", needsBaseUrl: false, keyOptional: false },
  { id: "xai", label: "xAI (Grok)", keyUrl: "https://console.x.ai", keyUrlLabel: "console.x.ai", needsBaseUrl: false, keyOptional: false },
  { id: "deepseek", label: "DeepSeek", keyUrl: "https://platform.deepseek.com/api_keys", keyUrlLabel: "platform.deepseek.com", needsBaseUrl: false, keyOptional: false },
  { id: "mistral", label: "Mistral", keyUrl: "https://console.mistral.ai/api-keys", keyUrlLabel: "console.mistral.ai", needsBaseUrl: false, keyOptional: false },
  { id: "groq", label: "Groq", keyUrl: "https://console.groq.com/keys", keyUrlLabel: "console.groq.com", needsBaseUrl: false, keyOptional: false },
  { id: "openrouter", label: "OpenRouter (many models, one key)", keyUrl: "https://openrouter.ai/settings/keys", keyUrlLabel: "openrouter.ai", needsBaseUrl: false, keyOptional: false },
  { id: "custom", label: "Other (OpenAI-compatible)", keyUrl: "", keyUrlLabel: "", needsBaseUrl: true, keyOptional: true },
];

export function isAiProvider(value: unknown): value is AiProviderId {
  return typeof value === "string" && (AI_PROVIDER_IDS as readonly string[]).includes(value);
}

export function providerInfo(id: AiProviderId) {
  return AI_PROVIDERS.find((p) => p.id === id)!;
}

export function providerLabel(id: AiProviderId) {
  if (id === "custom") return "Your AI service";
  return providerInfo(id).label.replace(/\s*\(.*\)$/, "");
}

export type AiModel = { id: string; label: string };

export class AiError extends Error {
  status: number | null;
  constructor(message: string, status: number | null = null) {
    super(message);
    this.status = status;
  }
}

type Target = { provider: AiProviderId; apiKey: string; baseUrl?: string | null };

const BASES: Partial<Record<AiProviderId, string>> = {
  openai: "https://api.openai.com/v1",
  xai: "https://api.x.ai/v1",
  deepseek: "https://api.deepseek.com",
  mistral: "https://api.mistral.ai/v1",
  groq: "https://api.groq.com/openai/v1",
  openrouter: "https://openrouter.ai/api/v1",
};

/** Accepts "https://host", "https://host/v1", or a full ".../chat/completions" URL. */
export function normalizeBaseUrl(raw: unknown): string | null {
  let value = (typeof raw === "string" ? raw : "").trim().replace(/\/+$/, "");
  if (!value) return null;
  if (!/^https?:\/\//i.test(value)) value = "https://" + value;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  let path = url.pathname.replace(/\/+$/, "");
  path = path.replace(/\/(chat\/completions|models)$/, "");
  if (!path) path = "/v1";
  return url.origin + path;
}

function baseFor(target: Target) {
  if (target.provider === "custom") {
    const base = normalizeBaseUrl(target.baseUrl);
    if (!base) throw new AiError("Enter the web address (base URL) of your AI service, for example https://example.com/v1.");
    return base;
  }
  return BASES[target.provider] ?? "";
}

function redact(text: string, key: string) {
  let out = text;
  if (key && key.length >= 6) out = out.split(key).join("***");
  return out.replace(/\s+/g, " ").trim().slice(0, 220);
}

function providerMessage(body: unknown): string {
  if (!body || typeof body !== "object") return typeof body === "string" ? body : "";
  const obj = body as Record<string, unknown>;
  const err = obj.error;
  if (typeof err === "string") return err;
  if (err && typeof err === "object" && typeof (err as Record<string, unknown>).message === "string") {
    return (err as Record<string, string>).message;
  }
  if (typeof obj.message === "string") return obj.message;
  if (typeof obj.detail === "string") return obj.detail;
  return "";
}

function explain(provider: AiProviderId, status: number, detail: string, key: string) {
  const name = providerLabel(provider);
  const lower = detail.toLowerCase();
  const region = lower.includes("country") || lower.includes("region") || lower.includes("territory") || lower.includes("location");
  if (region) {
    return name + " refused the request from this network's location (" + status + "). " + name +
      " may not be available in your country or region. You can try another provider, or a service you can reach through \"Other\".";
  }
  if (status === 403 && (lower === "forbidden" || lower.includes("not allowed") || !lower)) {
    return name + " refused this request (403). This can happen if the API key is not allowed, or if " + name +
      " is not available from your network's location. Check the key, or try another provider.";
  }
  if (status === 401 || (status === 400 && (lower.includes("api key") || lower.includes("api_key"))) || (status === 403 && lower.includes("key"))) {
    return name + " did not accept this API key. Copy the key again from " + (providerInfo(provider).keyUrlLabel || "your AI service") + " and try again.";
  }
  if (status === 403) {
    return name + " refused this key (" + (redact(detail, key) || "403") + "). Check that the key is active and allowed to use these models.";
  }
  if (status === 402 || lower.includes("insufficient") || lower.includes("quota") || lower.includes("credit") || lower.includes("balance")) {
    return name + " says this account has no credit or has reached its limit. Check your billing on the " + name + " website.";
  }
  if (status === 404) {
    return name + " could not find that address or model (404)." + (provider === "custom" ? " Check the base URL." : "");
  }
  if (status === 429) {
    return name + " is busy or the rate limit was reached. Wait a minute and try again. If it keeps happening, check your " + name + " credit.";
  }
  if (status >= 500) return name + " had a problem on its side (" + status + "). Try again later.";
  return name + " answered with an error (" + status + ")" + (detail ? ": " + redact(detail, key) : ".");
}

async function call(target: Target, url: string, init: RequestInit & { timeoutMs?: number } = {}) {
  const headers: Record<string, string> = { Accept: "application/json", ...((init.headers as Record<string, string>) ?? {}) };
  if (target.provider === "anthropic") {
    headers["x-api-key"] = target.apiKey;
    headers["anthropic-version"] = "2023-06-01";
  } else if (target.provider === "gemini") {
    headers["x-goog-api-key"] = target.apiKey;
  } else if (target.apiKey) {
    headers.Authorization = "Bearer " + target.apiKey;
  }
  if (target.provider === "openrouter") {
    headers["HTTP-Referer"] = "http://localhost:3000";
    headers["X-Title"] = "Lumen";
  }
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers,
      signal: AbortSignal.timeout(init.timeoutMs ?? 20000),
      cache: "no-store",
    });
  } catch (error) {
    const name = providerLabel(target.provider);
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    throw new AiError(
      timedOut
        ? name + " took too long to answer. Try again in a moment."
        : "Could not reach " + name + ". Check your internet connection" + (target.provider === "custom" ? " and the base URL" : "") + " and try again.",
    );
  }
  const text = await response.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (!response.ok) {
    throw new AiError(explain(target.provider, response.status, providerMessage(body), target.apiKey), response.status);
  }
  return body;
}

const NON_CHAT = /(^|[\/:_-])(embed|embedding|embeddings|whisper|tts|speech|audio|transcri\w*|moderation|rerank\w*|ocr|realtime|live|dall-e|dalle|imagen|image|veo|sora|video|guard|safety|lyria|robotics|computer-use|aqa|davinci|babbage|curie|ada|instruct-?\d|voxtral|vox|search-preview|deep-research)([\/:_.-]|$)/i;

function looksLikeChat(id: string) {
  return !NON_CHAT.test(id);
}

function uniqModels(models: AiModel[]) {
  const seen = new Set<string>();
  const out: AiModel[] = [];
  for (const m of models) {
    if (!m.id || seen.has(m.id)) continue;
    seen.add(m.id);
    out.push(m);
  }
  return out.sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: "base" }));
}

function arr(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? (value.filter((v) => v && typeof v === "object") as Record<string, unknown>[]) : [];
}

function str(value: unknown) {
  return typeof value === "string" ? value : "";
}

/** Turns a provider's model-list response into chat/text models. Exported so it can be tested with sample responses. */
export function parseModels(provider: AiProviderId, body: unknown): AiModel[] {
  const obj = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (provider === "gemini") {
    return uniqModels(
      arr(obj.models)
        .filter((m) => {
          const methods = Array.isArray(m.supportedGenerationMethods) ? (m.supportedGenerationMethods as unknown[]) : [];
          return methods.includes("generateContent");
        })
        .map((m) => ({ id: str(m.name).replace(/^models\//, ""), label: str(m.displayName) || str(m.name).replace(/^models\//, "") }))
        .filter((m) => /^gemini/i.test(m.id) && looksLikeChat(m.id)),
    );
  }
  if (provider === "xai") {
    const list = arr(obj.models).length ? arr(obj.models) : arr(obj.data);
    const out: AiModel[] = [];
    for (const m of list) {
      const outputs = Array.isArray(m.output_modalities) ? (m.output_modalities as unknown[]) : null;
      if (outputs && !outputs.includes("text")) continue;
      const id = str(m.id);
      if (!looksLikeChat(id)) continue;
      out.push({ id, label: id });
    }
    return uniqModels(out);
  }
  if (provider === "anthropic") {
    return uniqModels(arr(obj.data).map((m) => ({ id: str(m.id), label: str(m.display_name) || str(m.id) })));
  }
  if (provider === "mistral") {
    return uniqModels(
      arr(obj.data)
        .filter((m) => {
          const caps = m.capabilities as Record<string, unknown> | undefined;
          if (m.archived === true) return false;
          if (caps && typeof caps.completion_chat === "boolean") return caps.completion_chat;
          return looksLikeChat(str(m.id));
        })
        .map((m) => ({ id: str(m.id), label: str(m.name) && str(m.name) !== str(m.id) ? str(m.name) : str(m.id) })),
    );
  }
  if (provider === "openrouter") {
    return uniqModels(
      arr(obj.data)
        .filter((m) => {
          const arch = m.architecture as Record<string, unknown> | undefined;
          const outs = Array.isArray(arch?.output_modalities) ? (arch!.output_modalities as unknown[]) : ["text"];
          return outs.length === 1 && outs[0] === "text";
        })
        .map((m) => ({ id: str(m.id), label: str(m.name) || str(m.id) }))
        .filter((m) => looksLikeChat(m.id)),
    );
  }
  if (provider === "deepseek") {
    return uniqModels(
      arr(obj.data)
        .filter((m) => {
          const outs = Array.isArray(m.output_modalities) ? (m.output_modalities as unknown[]) : null;
          return (!outs || outs.includes("text")) && looksLikeChat(str(m.id));
        })
        .map((m) => ({ id: str(m.id), label: str(m.name) || str(m.id) })),
    );
  }
  // OpenAI, Groq, custom: OpenAI list format { data: [{ id }] }
  const list = arr(obj.data).length ? arr(obj.data) : arr(obj.models);
  const all = list.map((m) => ({ id: str(m.id) || str(m.name), label: str(m.id) || str(m.name) }));
  const chat = all.filter((m) => looksLikeChat(m.id));
  if (provider === "openai") {
    const gpt = chat.filter((m) => /^(gpt-|chatgpt-|o\d|ft:gpt|ft:o\d)/i.test(m.id));
    return uniqModels(gpt.length ? gpt : chat);
  }
  return uniqModels(chat.length ? chat : all);
}

/** Checks the key and returns the chat models it can use. Read-only; costs nothing. */
export async function listModels(target: Target): Promise<AiModel[]> {
  const p = target.provider;
  if (p === "anthropic") {
    const body = await call(target, "https://api.anthropic.com/v1/models?limit=1000");
    return parseModels(p, body);
  }
  if (p === "gemini") {
    const all: Record<string, unknown>[] = [];
    let token = "";
    for (let page = 0; page < 5; page++) {
      const body = (await call(
        target,
        "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000" + (token ? "&pageToken=" + encodeURIComponent(token) : ""),
      )) as Record<string, unknown> | null;
      all.push(...arr(body?.models));
      token = str(body?.nextPageToken);
      if (!token) break;
    }
    return parseModels(p, { models: all });
  }
  if (p === "xai") {
    try {
      return parseModels(p, await call(target, "https://api.x.ai/v1/language-models"));
    } catch (error) {
      if (error instanceof AiError && (error.status === 404 || error.status === 405)) {
        return parseModels(p, await call(target, "https://api.x.ai/v1/models"));
      }
      throw error;
    }
  }
  if (p === "openrouter") {
    // The model list is public, so check the key itself first.
    await call(target, "https://openrouter.ai/api/v1/key");
    return parseModels(p, await call(target, "https://openrouter.ai/api/v1/models"));
  }
  const base = baseFor(target);
  return parseModels(p, await call(target, base + "/models"));
}

export type ChatRequest = { system: string; user: string; maxTokens?: number };

function textFromOpenAi(body: unknown) {
  const obj = (body ?? {}) as Record<string, unknown>;
  const choice = arr(obj.choices)[0];
  const message = choice?.message as Record<string, unknown> | undefined;
  const content = message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((part) => str((part as Record<string, unknown>)?.text)).join("");
  return "";
}

/** Sends one prompt and returns the reply text. */
export async function chat(target: Target, model: string, req: ChatRequest): Promise<string> {
  const maxTokens = req.maxTokens ?? 1200;
  if (target.provider === "anthropic") {
    const body = (await call(target, "https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model, max_tokens: maxTokens, system: req.system, messages: [{ role: "user", content: req.user }] }),
      timeoutMs: 45000,
    })) as Record<string, unknown> | null;
    return arr(body?.content)
      .filter((part) => part.type === "text")
      .map((part) => str(part.text))
      .join("")
      .trim();
  }
  if (target.provider === "gemini") {
    const id = model.replace(/^models\//, "");
    const body = (await call(
      target,
      "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(id) + ":generateContent",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: req.system }] },
          contents: [{ role: "user", parts: [{ text: req.user }] }],
          generationConfig: { responseMimeType: "application/json", maxOutputTokens: Math.max(maxTokens, 2048) },
        }),
        timeoutMs: 45000,
      },
    )) as Record<string, unknown> | null;
    const candidate = arr(body?.candidates)[0];
    const content = candidate?.content as Record<string, unknown> | undefined;
    return arr(content?.parts)
      .filter((part) => !part.thought)
      .map((part) => str(part.text))
      .join("")
      .trim();
  }
  const base = baseFor(target);
  const payload: Record<string, unknown> = {
    model,
    messages: [
      { role: "system", content: req.system },
      { role: "user", content: req.user },
    ],
  };
  // Newer OpenAI models reject max_tokens and want max_completion_tokens.
  if (target.provider === "openai") payload.max_completion_tokens = Math.max(maxTokens, 2000);
  else payload.max_tokens = maxTokens;
  const body = await call(target, base + "/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    timeoutMs: 45000,
  });
  return textFromOpenAi(body).trim();
}
