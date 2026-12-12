import { composioUserId, getComposio } from "./client";

export type ActiveAccount = {
  id: string;
  toolkit: string;
  alias: string | null;
  updatedAt: string;
};

export async function listActiveAccounts() {
  const composio = await getComposio();
  if (!composio) return [] as ActiveAccount[];
  const items: ActiveAccount[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 10; page += 1) {
    const response = await composio.connectedAccounts.list({
      userIds: [composioUserId()],
      statuses: ["ACTIVE"],
      limit: 100,
      cursor,
    });
    for (const item of response.items) {
      if (item.isDisabled) continue;
      items.push({
        id: item.id,
        toolkit: item.toolkit.slug.toLowerCase(),
        alias: item.alias ?? null,
        updatedAt: item.updatedAt,
      });
    }
    if (!response.nextCursor) break;
    cursor = response.nextCursor;
  }
  return items;
}

export function pickAccount(accounts: ActiveAccount[], toolkit: string, accountEnv: string) {
  const pinned = process.env[accountEnv]?.trim();
  const matches = accounts
    .filter((item) => item.toolkit === toolkit)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  if (pinned) {
    const match = matches.find((item) => item.id === pinned);
    if (!match) {
      throw new Error(`${accountEnv} does not match an active ${toolkit} account for this user.`);
    }
    return match;
  }
  if (!matches[0]) throw new Error("No active connected account.");
  return matches[0];
}

export async function startConnectLink(authConfigId: string, callbackUrl: string) {
  const composio = await getComposio();
  if (!composio) throw new Error("Composio is not configured.");
  const request = await composio.connectedAccounts.link(composioUserId(), authConfigId, {
    callbackUrl,
  });
  if (!request.redirectUrl) throw new Error("Composio did not return a connect link.");
  return request.redirectUrl;
}

export async function removeConnectedAccount(id: string) {
  const composio = await getComposio();
  if (!composio) return;
  await composio.connectedAccounts.delete(id);
}
