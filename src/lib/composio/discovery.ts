import { listActiveAccounts, pickAccount } from "./accounts";
import { composioUserId, getComposio } from "./client";

/**
 * Read-only Instagram Business Discovery via Composio proxyExecute.
 * Uses Meta's official field expansion on the connected IG user:
 *   GET /{ig-user-id}?fields=business_discovery.username(<handle>){...}
 * Never publishes, comments, or writes. Does not print tokens.
 */

export type DiscoveryPost = {
  id: string;
  caption: string;
  mediaType: string;
  permalink: string | null;
  timestamp: string | null;
  likeCount: number | null;
  commentsCount: number | null;
  viewCount: number | null;
  mediaUrl: string | null;
};

export type DiscoveryProfile = {
  username: string;
  name: string | null;
  biography: string | null;
  website: string | null;
  followersCount: number | null;
  mediaCount: number | null;
  profilePictureUrl: string | null;
};

export type DiscoveryResult =
  | {
      ok: true;
      profile: DiscoveryProfile;
      posts: DiscoveryPost[];
      rawStatus: number;
    }
  | {
      ok: false;
      error: string;
      rawStatus: number | null;
      code?: string;
    };

function sanitizeHandle(raw: string) {
  return raw
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, "")
    .slice(0, 30);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function parsePosts(media: unknown): DiscoveryPost[] {
  const root = asRecord(media);
  const data = Array.isArray(root?.data) ? root!.data : Array.isArray(media) ? media : [];
  const posts: DiscoveryPost[] = [];
  for (const item of data) {
    const row = asRecord(item);
    if (!row) continue;
    const id = str(row.id);
    if (!id) continue;
    posts.push({
      id,
      caption: str(row.caption) ?? "",
      mediaType: str(row.media_type) ?? "UNKNOWN",
      permalink: str(row.permalink),
      timestamp: str(row.timestamp),
      likeCount: num(row.like_count),
      commentsCount: num(row.comments_count),
      viewCount: num(row.view_count),
      mediaUrl: str(row.media_url),
    });
  }
  return posts;
}

function parseDiscoveryPayload(data: unknown, handle: string): DiscoveryResult {
  const root = asRecord(data);
  if (!root) {
    return { ok: false, error: "Instagram returned an empty response.", rawStatus: null, code: "empty" };
  }

  const errObj = asRecord(root.error);
  if (errObj) {
    const message = str(errObj.message) || "Instagram rejected the lookup.";
    const code = errObj.code != null ? String(errObj.code) : undefined;
    return { ok: false, error: message, rawStatus: null, code };
  }

  const discovery = asRecord(root.business_discovery);
  if (!discovery) {
    const nested = asRecord(root.data);
    const nestedDiscovery = nested ? asRecord(nested.business_discovery) : null;
    if (nestedDiscovery) {
      return parseDiscoveryPayload(nested, handle);
    }
    return {
      ok: false,
      error:
        "No business_discovery data came back. That usually means the connected Instagram login cannot use Business Discovery (it needs Instagram API with Facebook Login on a Business or Creator account), or the username is not a public Business/Creator account.",
      rawStatus: null,
      code: "missing_discovery",
    };
  }

  const profile: DiscoveryProfile = {
    username: str(discovery.username) ?? handle,
    name: str(discovery.name),
    biography: str(discovery.biography),
    website: str(discovery.website),
    followersCount: num(discovery.followers_count),
    mediaCount: num(discovery.media_count),
    profilePictureUrl: str(discovery.profile_picture_url),
  };

  return {
    ok: true,
    profile,
    posts: parsePosts(discovery.media),
    rawStatus: 200,
  };
}

function explainHttp(status: number, data: unknown): string {
  const root = asRecord(data);
  const err = root ? asRecord(root.error) : null;
  const message = err ? str(err.message) : null;
  if (message) return message;
  if (status === 400) {
    return "Instagram rejected the request (400). The username may not be a Business/Creator account, or this connection lacks the business_discovery permission.";
  }
  if (status === 401 || status === 403) {
    return "Instagram did not authorize this lookup. Reconnect Instagram through Facebook Login, and make sure the account is Business or Creator.";
  }
  if (status === 404) {
    return "Instagram could not find that user, or Business Discovery is not available on this connection.";
  }
  return "Instagram answered with HTTP " + status + ".";
}

/**
 * Fetch another public IG Business/Creator profile + recent media for the given username.
 * Read-only. Does not follow, comment, or publish.
 */
export async function fetchBusinessDiscovery(username: string): Promise<DiscoveryResult> {
  const handle = sanitizeHandle(username);
  if (!handle || handle.length < 2) {
    return { ok: false, error: "Enter a valid Instagram username.", rawStatus: null, code: "bad_username" };
  }

  const composio = await getComposio();
  if (!composio) {
    return {
      ok: false,
      error: "Composio is not set up. Add your Composio key in Settings → Connections.",
      rawStatus: null,
      code: "no_composio",
    };
  }

  let accountId: string;
  try {
    const accounts = await listActiveAccounts();
    accountId = pickAccount(accounts, "instagram", "COMPOSIO_ACCOUNT_ID_INSTAGRAM").id;
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "No active Instagram account is connected in Composio.",
      rawStatus: null,
      code: "no_account",
    };
  }

  const igUserId = process.env.COMPOSIO_INSTAGRAM_IG_USER_ID?.trim() || "me";

  // This Composio Instagram connection uses Instagram Login, whose API host is
  // graph.instagram.com (the connection's base URL). A relative path is resolved
  // against that base URL by Composio. graph.facebook.com belongs to the
  // Facebook Login flow and rejects an Instagram Login token with
  // "Invalid OAuth access token - Cannot parse access token", so it is not used.
  const selfEndpoint = "/" + encodeURIComponent(igUserId);

  type ProxyOutcome =
    | { kind: "response"; status: number; data: unknown }
    | { kind: "thrown"; message: string };

  async function proxyGet(endpoint: string, fields: string): Promise<ProxyOutcome> {
    try {
      const response = await composio!.tools.proxyExecute({
        endpoint,
        method: "GET",
        connectedAccountId: accountId,
        userId: composioUserId(),
        parameters: [{ in: "query", name: "fields", value: fields }],
      });
      return {
        kind: "response",
        status: typeof response.status === "number" ? response.status : 0,
        data: response.data,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Proxy request failed.";
      const safe = /api key|credential|token|bearer/i.test(message)
        ? "Composio could not complete the Instagram lookup. Check the Instagram connection in Accounts."
        : message;
      return { kind: "thrown", message: safe };
    }
  }

  function errorMessage(data: unknown): string | null {
    const root = asRecord(data);
    const err = root ? asRecord(root.error) : null;
    return err ? str(err.message) : null;
  }

  // 1. Confirm the connection itself works by reading the connected account.
  const self = await proxyGet(selfEndpoint, "id,username");
  if (self.kind === "thrown") {
    return { ok: false, error: self.message, rawStatus: null, code: "proxy_error" };
  }
  const selfOk =
    self.status >= 200 && self.status < 300 && !!asRecord(self.data) && !asRecord(asRecord(self.data)!.error);
  if (!selfOk) {
    const detail = errorMessage(self.data) || "HTTP " + self.status;
    return {
      ok: false,
      error:
        "The connected Instagram account could not be read (" +
        detail +
        "). The Instagram connection itself may need attention in Accounts.",
      rawStatus: self.status,
      code: "self_unreadable",
    };
  }
  const selfUsername = str(asRecord(self.data)!.username);

  // 2. Ask for Business Discovery on the same host.
  const fields =
    "business_discovery.username(" +
    handle +
    "){username,name,biography,website,followers_count,media_count,profile_picture_url,media.limit(12){id,caption,media_type,media_url,permalink,timestamp,like_count,comments_count}}";
  const lookup = await proxyGet(selfEndpoint, fields);
  if (lookup.kind === "thrown") {
    return { ok: false, error: lookup.message, rawStatus: null, code: "proxy_error" };
  }
  const status = lookup.status;
  const message = errorMessage(lookup.data) ?? "";
  if (status >= 200 && status < 300 && !message) {
    const parsed = parseDiscoveryPayload(lookup.data, handle);
    return parsed.ok ? { ...parsed, rawStatus: status } : { ...parsed, rawStatus: status };
  }

  if (/nonexisting field \(business_discovery\)/i.test(message)) {
    return {
      ok: false,
      error:
        "Your Instagram connection works" +
        (selfUsername ? " (@" + selfUsername + ")" : "") +
        ", but it uses Instagram Login, and Instagram does not offer Business Discovery there. " +
        "Reading another store's public posts needs the Instagram API with Facebook Login, so @" +
        handle +
        " cannot be read through this connection. No posts were loaded.",
      rawStatus: status,
      code: "business_discovery_unsupported",
    };
  }

  return {
    ok: false,
    error:
      "Could not read @" +
      handle +
      ": " +
      (message || explainHttp(status, lookup.data)) +
      " Your own Instagram connection was checked first and works.",
    rawStatus: status,
    code: "http_" + status,
  };
}

/** One-shot capability probe using a well-known public Business account. Not saved as a target. */
export async function probeBusinessDiscoveryCapability(): Promise<DiscoveryResult> {
  return fetchBusinessDiscovery("natgeo");
}
