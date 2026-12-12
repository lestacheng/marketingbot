import { getDb } from "./db";
import type { DiscoveryPost, DiscoveryProfile } from "./composio/discovery";

export type WatchTargetDTO = {
  id: string;
  platform: "instagram";
  username: string;
  displayName: string | null;
  note: string;
  lastError: string | null;
  lastFetchedAt: string | null;
  profile: DiscoveryProfile | null;
  posts: DiscoveryPost[];
  insights: TargetInsights | null;
  createdAt: string;
};

export type TargetInsights = {
  postCount: number;
  postsPerWeek: number | null;
  avgLikes: number | null;
  avgComments: number | null;
  topHashtags: { tag: string; count: number }[];
  themes: string[];
  suggestedIdeas: string[];
  summary: string;
};

type WatchRow = {
  id: string;
  platform: string;
  username: string;
  display_name: string | null;
  note: string | null;
  last_error: string | null;
  last_fetched_at: string | null;
  profile_json: string | null;
  posts_json: string | null;
  insights_json: string | null;
  created_at: string;
};

function ensureTables() {
  getDb().exec(`
    CREATE TABLE IF NOT EXISTS watch_targets (
      id TEXT PRIMARY KEY,
      platform TEXT NOT NULL DEFAULT 'instagram',
      username TEXT NOT NULL,
      display_name TEXT,
      note TEXT,
      last_error TEXT,
      last_fetched_at TEXT,
      profile_json TEXT,
      posts_json TEXT,
      insights_json TEXT,
      created_at TEXT NOT NULL,
      UNIQUE(platform, username)
    );
  `);
}

function parseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function toDTO(row: WatchRow): WatchTargetDTO {
  return {
    id: row.id,
    platform: "instagram",
    username: row.username,
    displayName: row.display_name,
    note: row.note ?? "",
    lastError: row.last_error,
    lastFetchedAt: row.last_fetched_at,
    profile: parseJson<DiscoveryProfile | null>(row.profile_json, null),
    posts: parseJson<DiscoveryPost[]>(row.posts_json, []),
    insights: parseJson<TargetInsights | null>(row.insights_json, null),
    createdAt: row.created_at,
  };
}

export function sanitizeWatchUsername(raw: unknown) {
  if (typeof raw !== "string") throw new Error("Enter an Instagram username.");
  const handle = raw
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, "")
    .slice(0, 30);
  if (handle.length < 2) throw new Error("Enter a valid Instagram username.");
  return handle;
}

export function listWatchTargets(): WatchTargetDTO[] {
  ensureTables();
  const rows = getDb()
    .prepare(`SELECT * FROM watch_targets ORDER BY created_at DESC`)
    .all() as WatchRow[];
  return rows.map(toDTO);
}

export function getWatchTarget(id: string): WatchTargetDTO | null {
  ensureTables();
  const row = getDb().prepare(`SELECT * FROM watch_targets WHERE id = ?`).get(id) as
    | WatchRow
    | undefined;
  return row ? toDTO(row) : null;
}

export function addWatchTarget(input: { username: unknown; note?: unknown }) {
  ensureTables();
  const username = sanitizeWatchUsername(input.username);
  const note = typeof input.note === "string" ? input.note.trim().slice(0, 280) : "";
  const existing = getDb()
    .prepare(`SELECT id FROM watch_targets WHERE platform = 'instagram' AND username = ?`)
    .get(username) as { id: string } | undefined;
  if (existing) throw new Error("@" + username + " is already on your watch list.");
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO watch_targets (id, platform, username, display_name, note, last_error, last_fetched_at, profile_json, posts_json, insights_json, created_at)
       VALUES (?, 'instagram', ?, NULL, ?, NULL, NULL, NULL, NULL, NULL, ?)`,
    )
    .run(id, username, note, createdAt);
  return getWatchTarget(id)!;
}

/** Removes a watched store only. Never deletes library assets or scheduled/published posts. */
export function removeWatchTarget(id: string) {
  ensureTables();
  const result = getDb().prepare(`DELETE FROM watch_targets WHERE id = ?`).run(id);
  try {
    getDb().prepare(`UPDATE approval_items SET target_id = NULL WHERE target_id = ?`).run(id);
  } catch {
    // approval table created lazily
  }
  return result.changes === 1;
}

export function computeInsights(profile: DiscoveryProfile | null, posts: DiscoveryPost[]): TargetInsights {
  const postCount = posts.length;
  const likes = posts.map((p) => p.likeCount).filter((n): n is number => n != null);
  const comments = posts.map((p) => p.commentsCount).filter((n): n is number => n != null);
  const avgLikes = likes.length ? Math.round(likes.reduce((a, b) => a + b, 0) / likes.length) : null;
  const avgComments = comments.length
    ? Math.round((comments.reduce((a, b) => a + b, 0) / comments.length) * 10) / 10
    : null;

  let postsPerWeek: number | null = null;
  const times = posts
    .map((p) => (p.timestamp ? Date.parse(p.timestamp) : NaN))
    .filter((t) => Number.isFinite(t))
    .sort((a, b) => a - b);
  if (times.length >= 2) {
    const spanDays = Math.max(1, (times[times.length - 1]! - times[0]!) / (1000 * 60 * 60 * 24));
    postsPerWeek = Math.round((posts.length / spanDays) * 7 * 10) / 10;
  }

  const tagCounts = new Map<string, number>();
  const wordCounts = new Map<string, number>();
  const stop = new Set([
    "the", "and", "for", "with", "this", "that", "from", "your", "you", "our", "are", "was",
    "have", "has", "been", "will", "just", "about", "into", "over", "under", "more", "than",
    "their", "they", "them", "what", "when", "where", "who", "how", "why", "all", "can", "not",
    "out", "get", "got", "its", "a", "an", "of", "to", "in", "on", "at", "by", "or", "as", "is",
    "it", "we", "i", "my", "me", "be", "so", "if", "but", "via", "new",
  ]);

  for (const post of posts) {
    const caption = post.caption || "";
    for (const match of caption.matchAll(/#([\p{L}\p{N}_]+)/gu)) {
      const tag = match[1]!.toLowerCase();
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
    for (const word of caption
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)) {
      if (word.length < 4 || stop.has(word) || word.startsWith("#")) continue;
      wordCounts.set(word, (wordCounts.get(word) ?? 0) + 1);
    }
  }

  const topHashtags = [...tagCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([tag, count]) => ({ tag, count }));

  const themes = [...wordCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([word]) => word);

  const handle = profile?.username ?? "this store";
  const suggestedIdeas: string[] = [];
  if (themes[0]) {
    suggestedIdeas.push("A calm product shot featuring " + themes[0] + ", soft daylight, for your feed.");
  }
  if (topHashtags[0]) {
    suggestedIdeas.push("A carousel tip post that could use #" + topHashtags[0].tag + " in the caption.");
  }
  if (themes[1]) {
    suggestedIdeas.push("Behind-the-scenes clip about " + themes[1] + ", 9:16, short caption.");
  }
  if (!suggestedIdeas.length) {
    suggestedIdeas.push("A quiet lifestyle still that matches @" + handle + "'s recent feed mood.");
    suggestedIdeas.push("A short Reel teaser with a soft CTA in the caption.");
  }

  const bits: string[] = [];
  if (profile?.followersCount != null) bits.push(profile.followersCount.toLocaleString() + " followers");
  if (postsPerWeek != null) bits.push("~" + postsPerWeek + " posts/week in this sample");
  if (avgLikes != null) bits.push("avg " + avgLikes + " likes on recent posts");
  if (topHashtags[0]) bits.push("often uses #" + topHashtags[0].tag);
  const summary = bits.length
    ? "@" + handle + ": " + bits.join(" · ") + "."
    : "Not enough public post data yet to summarise @" + handle + ".";

  return {
    postCount,
    postsPerWeek,
    avgLikes,
    avgComments,
    topHashtags,
    themes,
    suggestedIdeas: suggestedIdeas.slice(0, 4),
    summary,
  };
}

export function saveWatchFetch(
  id: string,
  input:
    | { ok: true; profile: DiscoveryProfile; posts: DiscoveryPost[] }
    | { ok: false; error: string },
) {
  ensureTables();
  const now = new Date().toISOString();
  if (!input.ok) {
    getDb()
      .prepare(`UPDATE watch_targets SET last_error = ?, last_fetched_at = ? WHERE id = ?`)
      .run(input.error, now, id);
    return getWatchTarget(id);
  }
  const insights = computeInsights(input.profile, input.posts);
  getDb()
    .prepare(
      `UPDATE watch_targets
       SET display_name = ?, last_error = NULL, last_fetched_at = ?,
           profile_json = ?, posts_json = ?, insights_json = ?
       WHERE id = ?`,
    )
    .run(
      input.profile.name,
      now,
      JSON.stringify(input.profile),
      JSON.stringify(input.posts),
      JSON.stringify(insights),
      id,
    );
  return getWatchTarget(id);
}
