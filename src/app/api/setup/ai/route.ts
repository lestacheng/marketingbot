import { cleanKey } from "@/lib/credentials";
import { jsonError } from "@/lib/http";
import { aiStatus, removeAi, saveAi, savedAi } from "@/lib/ai/store";
import { isAiProvider, listModels, normalizeBaseUrl, providerInfo, providerLabel, type AiModel } from "@/lib/ai/providers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(aiStatus());
  } catch (error) {
    return jsonError(error);
  }
}

type Body = Record<string, unknown>;

/**
 * Works out which key and address to use: the ones typed in the form, or the
 * saved ones when the form is left empty and the provider has not changed.
 */
function resolveTarget(body: Body) {
  if (!isAiProvider(body.provider)) throw new Error("Choose an AI provider first.");
  const provider = body.provider;
  const saved = savedAi();
  const sameProvider = saved?.provider === provider;
  const typedKey = cleanKey(body.apiKey);
  const baseUrl = provider === "custom" ? normalizeBaseUrl(body.baseUrl) ?? (sameProvider ? saved?.baseUrl ?? null : null) : null;
  if (provider === "custom" && !baseUrl) {
    throw new Error("Enter the web address (base URL) of your AI service, for example https://example.com/v1.");
  }
  const sameBase = provider !== "custom" || baseUrl === saved?.baseUrl;
  const apiKey = typedKey || (sameProvider && sameBase ? saved?.apiKey ?? "" : "");
  if (!apiKey && !providerInfo(provider).keyOptional) throw new Error("Paste your API key first.");
  if (/\s/.test(apiKey)) throw new Error("That API key has a space in it. Copy it again and try again.");
  return { provider, apiKey, baseUrl, typedKey };
}

/** Tests the key and returns the chat models it can use. Read-only. */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as Body;
    let target;
    try {
      target = resolveTarget(body);
    } catch (error) {
      return Response.json({ ok: false, message: error instanceof Error ? error.message : "Could not test.", models: [] });
    }
    try {
      const models: AiModel[] = await listModels(target);
      const name = providerLabel(target.provider);
      if (!models.length) {
        return Response.json({
          ok: true,
          message: "Connected to " + name + ", but it did not list any text models. Type the model name yourself below.",
          models,
        });
      }
      return Response.json({
        ok: true,
        message: "Connected to " + name + ". Found " + models.length + " model" + (models.length === 1 ? "" : "s") + ". Choose one below, then tap Save.",
        models,
      });
    } catch (error) {
      return Response.json({ ok: false, message: error instanceof Error ? error.message : "Could not test the connection.", models: [] });
    }
  } catch (error) {
    return jsonError(error);
  }
}

/** Saves or removes the AI assistant connection. The response only has a masked key hint. */
export async function PUT(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as Body;
    if (body.remove === true) {
      removeAi();
      return Response.json(aiStatus());
    }
    const target = resolveTarget(body);
    const model = typeof body.model === "string" ? body.model.trim() : "";
    if (!model) throw new Error("Choose a model first. Tap Test connection to find the models.");
    if (model.length > 200) throw new Error("That model name is too long.");
    saveAi({ provider: target.provider, apiKey: target.apiKey, model, baseUrl: target.baseUrl ?? undefined });
    return Response.json(aiStatus());
  } catch (error) {
    return jsonError(error);
  }
}
