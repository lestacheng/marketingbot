import type { Composio } from "@composio/core";
import { resolveComposio } from "../credentials";

let client: Composio | null = null;
let clientKey: string | null = null;

export function composioUserId() {
  return process.env.COMPOSIO_USER_ID?.trim() || "lumen-studio";
}

export async function getComposio() {
  const apiKey = resolveComposio()?.key;
  if (!apiKey) return null;
  if (!client || clientKey !== apiKey) {
    clientKey = apiKey;
    const { Composio } = await import("@composio/core");
    client = new Composio({ apiKey });
  }
  return client;
}
