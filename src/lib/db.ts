import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { Kind } from "./creative";
import { dataDir, dbPath, mediaDir } from "./paths";
import type { PlatformId } from "./platforms";
import { isPlatform } from "./platforms";
import type { AssetDTO, PostDTO, PostStatus, TargetDTO } from "./types";
import { seedDatabase } from "./seed";

type AssetRow = {
  id: string;
  kind: Kind;
  prompt: string;
  style: string;
  aspect_ratio: string;
  preset: string;
  width: number;
  height: number;
  duration_seconds: number | null;
  ext: string;
  mime: string;
  provider: string;
  source: string;
  created_at: string;
};

type PostRow = {
  id: string;
  asset_id: string;
  caption: string;
  scheduled_at: string;
  status: PostStatus;
  created_at: string;
  published_at: string | null;
  error: string | null;
};

type TargetRow = {
  id: string;
  post_id: string;
  platform: string;
  status: TargetDTO["status"];
  external_id: string | null;
  error: string | null;
  published_at: string | null;
};

type ConnectionRow = {
  platform: string;
  status: "connected" | "disconnected";
  display_name: string | null;
  handle: string | null;
  updated_at: string;
};

const globalForDb = globalThis as unknown as { __lumenDb?: DatabaseSync };

function openDatabase() {
  fs.mkdirSync(mediaDir, { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS assets (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      prompt TEXT NOT NULL,
      style TEXT NOT NULL,
      aspect_ratio TEXT NOT NULL,
      preset TEXT NOT NULL,
      width INTEGER NOT NULL,
      height INTEGER NOT NULL,
      duration_seconds INTEGER,
      ext TEXT NOT NULL,
      mime TEXT NOT NULL,
      provider TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'generated',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY,
      asset_id TEXT NOT NULL,
      caption TEXT NOT NULL,
      scheduled_at TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      published_at TEXT,
      error TEXT,
      FOREIGN KEY (asset_id) REFERENCES assets(id)
    );
    CREATE TABLE IF NOT EXISTS post_targets (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      platform TEXT NOT NULL,
      status TEXT NOT NULL,
      external_id TEXT,
      error TEXT,
      published_at TEXT,
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS connections (
      platform TEXT PRIMARY KEY,
      status TEXT NOT NULL,
      display_name TEXT,
      handle TEXT,
      updated_at TEXT NOT NULL
    );
  `);
  // Older libraries may lack the source column (uploaded / edited / generated).
  const cols = db.prepare(`PRAGMA table_info(assets)`).all() as { name: string }[];
  if (!cols.some((c) => c.name === "source")) {
    db.exec(`ALTER TABLE assets ADD COLUMN source TEXT NOT NULL DEFAULT 'generated'`);
  }

  const seeded = db.prepare(`SELECT value FROM meta WHERE key = 'seed'`).get() as
    | { value: string }
    | undefined;
  if (!seeded) seedDatabase(db);
  return db;
}

export function getDb() {
  if (!globalForDb.__lumenDb) {
    fs.mkdirSync(dataDir, { recursive: true });
    globalForDb.__lumenDb = openDatabase();
  }
  return globalForDb.__lumenDb;
}

function normalizeSource(value: string | null | undefined): AssetDTO["source"] {
  if (value === "uploaded" || value === "edited" || value === "generated") return value;
  return "generated";
}

export function toAsset(row: AssetRow): AssetDTO {
  return {
    id: row.id,
    kind: row.kind,
    prompt: row.prompt,
    style: row.style,
    aspectRatio: row.aspect_ratio,
    preset: row.preset,
    width: row.width,
    height: row.height,
    durationSeconds: row.duration_seconds,
    provider: row.provider,
    source: normalizeSource(row.source),
    playable: row.mime.startsWith("video/"),
    createdAt: row.created_at,
  };
}

export function listAssets() {
  const rows = getDb()
    .prepare(`SELECT * FROM assets ORDER BY created_at DESC`)
    .all() as AssetRow[];
  return rows.map(toAsset);
}

export function getAssetRow(id: string) {
  return getDb().prepare(`SELECT * FROM assets WHERE id = ?`).get(id) as AssetRow | undefined;
}

export function insertAsset(row: AssetRow) {
  getDb()
    .prepare(
      `INSERT INTO assets (
        id, kind, prompt, style, aspect_ratio, preset, width, height,
        duration_seconds, ext, mime, provider, source, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      row.id,
      row.kind,
      row.prompt,
      row.style,
      row.aspect_ratio,
      row.preset,
      row.width,
      row.height,
      row.duration_seconds,
      row.ext,
      row.mime,
      row.provider,
      row.source || "generated",
      row.created_at,
    );
}

function targetsByPost() {
  const rows = getDb().prepare(`SELECT * FROM post_targets`).all() as TargetRow[];
  const map = new Map<string, TargetDTO[]>();
  for (const row of rows) {
    if (!isPlatform(row.platform)) continue;
    const list = map.get(row.post_id) ?? [];
    list.push({
      platform: row.platform,
      status: row.status,
      externalId: row.external_id,
      error: row.error,
      publishedAt: row.published_at,
    });
    map.set(row.post_id, list);
  }
  return map;
}

function hydrate(rows: PostRow[], assets: Map<string, AssetDTO>, targets: Map<string, TargetDTO[]>) {
  const posts: PostDTO[] = [];
  for (const row of rows) {
    const asset = assets.get(row.asset_id);
    if (!asset) continue;
    posts.push({
      id: row.id,
      assetId: row.asset_id,
      caption: row.caption,
      scheduledAt: row.scheduled_at,
      status: row.status,
      createdAt: row.created_at,
      publishedAt: row.published_at,
      error: row.error,
      targets: targets.get(row.id) ?? [],
      asset,
    });
  }
  return posts;
}

export function listPosts() {
  const assets = new Map(listAssets().map((asset) => [asset.id, asset]));
  const rows = getDb()
    .prepare(`SELECT * FROM posts ORDER BY scheduled_at ASC`)
    .all() as PostRow[];
  return hydrate(rows, assets, targetsByPost());
}

export function getPost(id: string) {
  return listPosts().find((post) => post.id === id) ?? null;
}

export function insertPost(input: {
  id: string;
  assetId: string;
  caption: string;
  scheduledAt: string;
  status: PostStatus;
  createdAt: string;
  platforms: PlatformId[];
}) {
  const db = getDb();
  db.exec("BEGIN");
  try {
    db.prepare(
      `INSERT INTO posts (id, asset_id, caption, scheduled_at, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(input.id, input.assetId, input.caption, input.scheduledAt, input.status, input.createdAt);
    const insertTarget = db.prepare(
      `INSERT INTO post_targets (id, post_id, platform, status) VALUES (?, ?, ?, 'pending')`,
    );
    for (const platform of input.platforms) {
      insertTarget.run(crypto.randomUUID(), input.id, platform);
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function updatePostFields(
  id: string,
  fields: { caption?: string; scheduledAt?: string; error?: string | null; publishedAt?: string | null },
) {
  const current = getDb().prepare(`SELECT * FROM posts WHERE id = ?`).get(id) as PostRow | undefined;
  if (!current) return false;
  getDb()
    .prepare(
      `UPDATE posts SET caption = ?, scheduled_at = ?, error = ?, published_at = ? WHERE id = ?`,
    )
    .run(
      fields.caption ?? current.caption,
      fields.scheduledAt ?? current.scheduled_at,
      fields.error === undefined ? current.error : fields.error,
      fields.publishedAt === undefined ? current.published_at : fields.publishedAt,
      id,
    );
  return true;
}

export function claimPost(id: string, from: PostStatus[]) {
  const placeholders = from.map(() => "?").join(", ");
  const result = getDb()
    .prepare(`UPDATE posts SET status = 'publishing', error = NULL WHERE id = ? AND status IN (${placeholders})`)
    .run(id, ...from);
  return result.changes === 1;
}

export function setPostStatus(id: string, status: PostStatus, error: string | null, publishedAt: string | null) {
  getDb()
    .prepare(`UPDATE posts SET status = ?, error = ?, published_at = ? WHERE id = ?`)
    .run(status, error, publishedAt, id);
}

export function replacePlatforms(postId: string, platforms: PlatformId[]) {
  const db = getDb();
  db.exec("BEGIN");
  try {
    db.prepare(`DELETE FROM post_targets WHERE post_id = ?`).run(postId);
    const insertTarget = db.prepare(
      `INSERT INTO post_targets (id, post_id, platform, status) VALUES (?, ?, ?, 'pending')`,
    );
    for (const platform of platforms) insertTarget.run(crypto.randomUUID(), postId, platform);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function markTarget(
  postId: string,
  platform: PlatformId,
  status: TargetDTO["status"],
  externalId: string | null,
  error: string | null,
) {
  getDb()
    .prepare(
      `UPDATE post_targets
       SET status = ?, external_id = ?, error = ?, published_at = ?
       WHERE post_id = ? AND platform = ?`,
    )
    .run(
      status,
      externalId,
      error,
      status === "published" ? new Date().toISOString() : null,
      postId,
      platform,
    );
}

export function deletePost(id: string) {
  const result = getDb().prepare(`DELETE FROM posts WHERE id = ?`).run(id);
  return result.changes === 1;
}

export type DuePost = {
  id: string;
  scheduled_at: string;
  asset_provider: string | null;
  asset_ext: string | null;
};

/** Posts whose time has come (status "scheduled" and scheduled time reached). */
export function duePosts(nowIso: string): DuePost[] {
  return getDb()
    .prepare(
      `SELECT p.id, p.scheduled_at, a.provider AS asset_provider, a.ext AS asset_ext
       FROM posts p LEFT JOIN assets a ON a.id = p.asset_id
       WHERE p.status = 'scheduled' AND p.scheduled_at <= ?
       ORDER BY p.scheduled_at ASC`,
    )
    .all(nowIso) as DuePost[];
}

export function duePostIds(nowIso: string) {
  return duePosts(nowIso).map((row) => row.id);
}

export function listDemoConnections() {
  return getDb().prepare(`SELECT * FROM connections`).all() as ConnectionRow[];
}

export function upsertConnection(input: {
  platform: PlatformId;
  status: "connected" | "disconnected";
  displayName: string | null;
  handle: string | null;
}) {
  getDb()
    .prepare(
      `INSERT INTO connections (platform, status, display_name, handle, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(platform) DO UPDATE SET
         status = excluded.status,
         display_name = excluded.display_name,
         handle = excluded.handle,
         updated_at = excluded.updated_at`,
    )
    .run(input.platform, input.status, input.displayName, input.handle, new Date().toISOString());
}

export function postsForAsset(assetId: string) {
  return listPosts().filter((post) => post.assetId === assetId);
}

export type DeleteAssetResult = {
  deleted: true;
  removedPosts: number;
  publishedPosts: number;
};

/**
 * Deletes a library item and any calendar posts that used it.
 * Published posts are removed from the local calendar only — nothing is
 * deleted on Instagram or the other networks.
 */
export function deleteAsset(assetId: string): DeleteAssetResult {
  const row = getAssetRow(assetId);
  if (!row) throw new Error("That item is no longer in the library.");
  const posts = postsForAsset(assetId);
  const publishedPosts = posts.filter((post) => post.status === "published").length;
  const db = getDb();
  db.exec("BEGIN");
  try {
    for (const post of posts) {
      db.prepare(`DELETE FROM post_targets WHERE post_id = ?`).run(post.id);
      db.prepare(`DELETE FROM posts WHERE id = ?`).run(post.id);
    }
    db.prepare(`DELETE FROM assets WHERE id = ?`).run(assetId);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return { deleted: true, removedPosts: posts.length, publishedPosts };
}

/** Posts left in "publishing" after a crash or restart. */
export function stuckPublishingPosts() {
  return listPosts().filter((post) => post.status === "publishing");
}

