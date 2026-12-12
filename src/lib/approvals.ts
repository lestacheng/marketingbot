import { getDb } from "./db";

export type ApprovalKind = "reply_draft" | "post_idea" | "other";
export type ApprovalStatus = "pending" | "approved" | "rejected" | "cancelled";

export type ApprovalItemDTO = {
  id: string;
  targetId: string | null;
  targetUsername: string | null;
  kind: ApprovalKind;
  title: string;
  body: string;
  status: ApprovalStatus;
  meta: Record<string, unknown>;
  createdAt: string;
  decidedAt: string | null;
  actionNote: string;
};

type ApprovalRow = {
  id: string;
  target_id: string | null;
  kind: string;
  title: string;
  body: string;
  status: string;
  meta_json: string | null;
  created_at: string;
  decided_at: string | null;
};

const KINDS = new Set<ApprovalKind>(["reply_draft", "post_idea", "other"]);
const STATUSES = new Set<ApprovalStatus>(["pending", "approved", "rejected", "cancelled"]);

function ensureTables() {
  getDb().exec(`
    CREATE TABLE IF NOT EXISTS approval_items (
      id TEXT PRIMARY KEY,
      target_id TEXT,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      status TEXT NOT NULL,
      meta_json TEXT,
      created_at TEXT NOT NULL,
      decided_at TEXT
    );
  `);
}

function actionNote(kind: ApprovalKind, status: ApprovalStatus): string {
  if (kind === "reply_draft") {
    if (status === "pending") {
      return "Waiting for your approval. Lumen will not send this reply. Instagram's comment tools are mainly for your own posts, so commenting on another store's post is not available here yet.";
    }
    if (status === "approved") {
      return "You approved this draft. Nothing was sent. Posting a comment on another account is not wired up — Instagram tools here cover your own media.";
    }
    if (status === "rejected") return "Dismissed. Nothing was sent.";
    return "Cancelled.";
  }
  if (kind === "post_idea") {
    if (status === "pending") {
      return "Waiting for your approval. Approving keeps the idea — it does not generate media or schedule a post.";
    }
    if (status === "approved") {
      return "Idea approved. Nothing was generated or published. Use Home to create media when you are ready.";
    }
    if (status === "rejected") return "Idea dismissed.";
    return "Cancelled.";
  }
  if (status === "pending") return "Waiting for your approval. No outbound action runs until you approve.";
  if (status === "approved") return "Marked approved. No automatic outbound action ran.";
  if (status === "rejected") return "Dismissed.";
  return "Cancelled.";
}

function toDTO(row: ApprovalRow, usernameByTarget: Map<string, string>): ApprovalItemDTO {
  const kind = (KINDS.has(row.kind as ApprovalKind) ? row.kind : "other") as ApprovalKind;
  const status = (STATUSES.has(row.status as ApprovalStatus) ? row.status : "pending") as ApprovalStatus;
  let meta: Record<string, unknown> = {};
  try {
    meta = row.meta_json ? (JSON.parse(row.meta_json) as Record<string, unknown>) : {};
  } catch {
    meta = {};
  }
  return {
    id: row.id,
    targetId: row.target_id,
    targetUsername: row.target_id ? usernameByTarget.get(row.target_id) ?? null : null,
    kind,
    title: row.title,
    body: row.body,
    status,
    meta,
    createdAt: row.created_at,
    decidedAt: row.decided_at,
    actionNote: actionNote(kind, status),
  };
}

function usernameMap() {
  const map = new Map<string, string>();
  try {
    const rows = getDb().prepare(`SELECT id, username FROM watch_targets`).all() as {
      id: string;
      username: string;
    }[];
    for (const row of rows) map.set(row.id, row.username);
  } catch {
    // watch table may not exist yet
  }
  return map;
}

export function listApprovals(filter?: { status?: ApprovalStatus; targetId?: string }): ApprovalItemDTO[] {
  ensureTables();
  const rows = getDb()
    .prepare(`SELECT * FROM approval_items ORDER BY created_at DESC`)
    .all() as ApprovalRow[];
  const names = usernameMap();
  return rows
    .map((row) => toDTO(row, names))
    .filter((item) => {
      if (filter?.status && item.status !== filter.status) return false;
      if (filter?.targetId && item.targetId !== filter.targetId) return false;
      return true;
    });
}

export function getApproval(id: string): ApprovalItemDTO | null {
  ensureTables();
  const row = getDb().prepare(`SELECT * FROM approval_items WHERE id = ?`).get(id) as
    | ApprovalRow
    | undefined;
  if (!row) return null;
  return toDTO(row, usernameMap());
}

export function createApproval(input: {
  targetId?: string | null;
  kind: unknown;
  title: unknown;
  body: unknown;
  meta?: unknown;
}) {
  ensureTables();
  if (typeof input.kind !== "string" || !KINDS.has(input.kind as ApprovalKind)) {
    throw new Error("Choose a valid suggestion type.");
  }
  const kind = input.kind as ApprovalKind;
  if (typeof input.title !== "string" || !input.title.trim()) throw new Error("Add a short title.");
  if (typeof input.body !== "string" || !input.body.trim()) throw new Error("Add the draft text.");
  const targetId =
    typeof input.targetId === "string" && input.targetId.trim() ? input.targetId.trim() : null;
  if (targetId) {
    const exists = getDb().prepare(`SELECT id FROM watch_targets WHERE id = ?`).get(targetId);
    if (!exists) throw new Error("That watched store is gone.");
  }
  const meta =
    input.meta && typeof input.meta === "object" && !Array.isArray(input.meta)
      ? (input.meta as Record<string, unknown>)
      : {};
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO approval_items (id, target_id, kind, title, body, status, meta_json, created_at, decided_at)
       VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, NULL)`,
    )
    .run(
      id,
      targetId,
      kind,
      input.title.trim().slice(0, 120),
      input.body.trim().slice(0, 2200),
      JSON.stringify(meta),
      createdAt,
    );
  return getApproval(id)!;
}

/**
 * Approve or reject. Never publishes, comments, generates media, or schedules.
 * "approved" only records the user's decision for later manual follow-up.
 */
export function decideApproval(id: string, decision: unknown) {
  ensureTables();
  if (decision !== "approved" && decision !== "rejected" && decision !== "cancelled") {
    throw new Error("Choose approve, reject, or cancel.");
  }
  const current = getDb().prepare(`SELECT * FROM approval_items WHERE id = ?`).get(id) as
    | ApprovalRow
    | undefined;
  if (!current) throw new Error("That suggestion is gone.");
  if (current.status !== "pending") throw new Error("This suggestion was already decided.");
  const now = new Date().toISOString();
  getDb()
    .prepare(`UPDATE approval_items SET status = ?, decided_at = ? WHERE id = ?`)
    .run(decision, now, id);
  return getApproval(id)!;
}

/** Seed pending post-idea approvals from insights without sending anything. */
export function seedIdeasFromInsights(targetId: string, ideas: string[]) {
  ensureTables();
  const created: ApprovalItemDTO[] = [];
  for (const idea of ideas.slice(0, 3)) {
    const exists = getDb()
      .prepare(
        `SELECT id FROM approval_items WHERE target_id = ? AND kind = 'post_idea' AND status = 'pending' AND body = ?`,
      )
      .get(targetId, idea);
    if (exists) continue;
    created.push(
      createApproval({
        targetId,
        kind: "post_idea",
        title: "Post idea",
        body: idea,
        meta: { source: "insights" },
      }),
    );
  }
  return created;
}
