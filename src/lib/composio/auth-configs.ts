import { rememberAuthConfig, savedAuthConfig } from "../credentials";
import { getComposio } from "./client";

/**
 * Finds the Composio auth config to use for a network, so users do not have to
 * copy auth config ids by hand:
 * 1. the env var (COMPOSIO_AUTH_CONFIG_<NETWORK>), if set
 * 2. one Lumen remembered earlier
 * 3. an existing enabled auth config for that network in the Composio account
 * 4. a new Composio-managed auth config, which Lumen then remembers
 */
export async function resolveAuthConfigId(toolkit: string, authEnv: string): Promise<string> {
  const fromEnv = process.env[authEnv]?.trim();
  if (fromEnv) return fromEnv;
  const remembered = savedAuthConfig(toolkit);
  if (remembered) return remembered;

  const composio = await getComposio();
  if (!composio) throw new Error("Add your Composio API key first.");

  const existing = await composio.authConfigs.list({ toolkit, limit: 50 });
  const usable = existing.items.filter((item) => item.status === "ENABLED" && item.toolkit.slug.toLowerCase() === toolkit);
  if (usable[0]) {
    rememberAuthConfig(toolkit, usable[0].id);
    return usable[0].id;
  }

  const created = await composio.authConfigs.create(toolkit, {
    type: "use_composio_managed_auth",
    name: "Lumen " + toolkit,
  });
  if (!created.id) throw new Error("Composio did not return a sign-in setup for this network.");
  rememberAuthConfig(toolkit, created.id);
  return created.id;
}
