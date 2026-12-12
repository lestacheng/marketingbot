"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ApprovalItemDTO } from "@/lib/approvals";
import type { WatchTargetDTO } from "@/lib/watch-targets";
import { api, useStudio } from "./studio-context";

type TargetsPayload = {
  targets: WatchTargetDTO[];
  approvals: ApprovalItemDTO[];
  capability: { ok: boolean; message: string } | null;
};

function formatWhen(iso: string | null) {
  if (!iso) return "Never";
  try {
    return new Date(iso).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

function kindLabel(kind: ApprovalItemDTO["kind"]) {
  if (kind === "reply_draft") return "Reply draft";
  if (kind === "post_idea") return "Post idea";
  return "Suggestion";
}

export function TargetsScreen() {
  const { toast } = useStudio();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [targets, setTargets] = useState<WatchTargetDTO[]>([]);
  const [approvals, setApprovals] = useState<ApprovalItemDTO[]>([]);
  const [capability, setCapability] = useState<TargetsPayload["capability"]>(null);
  const [username, setUsername] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [probeDone, setProbeDone] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const load = useCallback(async (withProbe = false) => {
    const path = withProbe ? "/api/targets?probe=1" : "/api/targets";
    const data = await api<TargetsPayload>(path);
    setTargets(data.targets);
    setApprovals(data.approvals);
    if (data.capability) setCapability(data.capability);
    setError(null);
    return data;
  }, []);

  useEffect(() => {
    let cancel = false;
    (async () => {
      try {
        await load(false);
        if (!cancel) setLoading(false);
        // Capability probe once, after first paint — read-only, not saved as a target.
        if (!probeDone) {
          setProbeDone(true);
          try {
            const data = await load(true);
            if (!cancel && data.capability) setCapability(data.capability);
          } catch {
            // Keep the page usable even if the probe fails hard.
          }
        }
      } catch (reason) {
        if (!cancel) {
          setError(reason instanceof Error ? reason.message : "Could not load targets.");
          setLoading(false);
        }
      }
    })();
    return () => {
      cancel = true;
    };
  }, [load, probeDone]);

  const selected = useMemo(
    () => targets.find((item) => item.id === selectedId) ?? targets[0] ?? null,
    [targets, selectedId],
  );

  useEffect(() => {
    if (selected && selectedId !== selected.id) setSelectedId(selected.id);
  }, [selected, selectedId]);

  const pendingApprovals = approvals.filter((item) => item.status === "pending");
  const decidedApprovals = approvals.filter((item) => item.status !== "pending").slice(0, 8);

  async function addTarget(event: React.FormEvent) {
    event.preventDefault();
    setBusy("add");
    try {
      const result = await api<{ target: WatchTargetDTO }>("/api/targets", {
        method: "POST",
        body: JSON.stringify({ username, note }),
      });
      setUsername("");
      setNote("");
      await load(false);
      setSelectedId(result.target.id);
      toast("Added @" + result.target.username + " to your watch list.");
    } catch (reason) {
      toast(reason instanceof Error ? reason.message : "Could not add that store.");
    } finally {
      setBusy(null);
    }
  }

  async function removeTarget(id: string, handle: string) {
    setBusy("remove:" + id);
    try {
      await api("/api/targets/" + id, { method: "DELETE" });
      await load(false);
      if (selectedId === id) setSelectedId(null);
      toast("Removed @" + handle + ". Your posts and library were not changed.");
    } catch (reason) {
      toast(reason instanceof Error ? reason.message : "Could not remove that store.");
    } finally {
      setBusy(null);
    }
  }

  async function refreshTarget(id: string) {
    setBusy("refresh:" + id);
    try {
      const result = await api<{ target: WatchTargetDTO; ok: boolean; error?: string }>(
        "/api/targets/" + id + "/refresh",
        { method: "POST" },
      );
      await load(false);
      if (result.ok) toast("Updated posts and insights for @" + result.target.username + ".");
      else toast(result.error || "Could not read that account yet.");
    } catch (reason) {
      toast(reason instanceof Error ? reason.message : "Could not refresh that store.");
    } finally {
      setBusy(null);
    }
  }

  async function decide(id: string, decision: "approved" | "rejected") {
    setBusy("decide:" + id);
    try {
      const result = await api<{ approval: ApprovalItemDTO }>("/api/approvals/" + id, {
        method: "POST",
        body: JSON.stringify({ decision }),
      });
      await load(false);
      toast(
        decision === "approved"
          ? "Approved. " + (result.approval.kind === "reply_draft" ? "Nothing was sent." : "Nothing was generated or published.")
          : "Dismissed.",
      );
    } catch (reason) {
      toast(reason instanceof Error ? reason.message : "Could not update that suggestion.");
    } finally {
      setBusy(null);
    }
  }

  async function queueReply(target: WatchTargetDTO, postId: string) {
    const draft = (replyDrafts[postId] || "").trim();
    if (!draft) {
      toast("Write a short reply draft first.");
      return;
    }
    setBusy("reply:" + postId);
    try {
      await api("/api/approvals", {
        method: "POST",
        body: JSON.stringify({
          targetId: target.id,
          kind: "reply_draft",
          title: "Reply draft for @" + target.username,
          body: draft,
          meta: { postId, platform: "instagram" },
        }),
      });
      setReplyDrafts((prev) => ({ ...prev, [postId]: "" }));
      await load(false);
      toast("Reply draft queued — waiting for your approval. Nothing was sent.");
    } catch (reason) {
      toast(reason instanceof Error ? reason.message : "Could not queue that draft.");
    } finally {
      setBusy(null);
    }
  }

  if (loading) return <div className="page" data-testid="targets-loading" />;
  if (error) {
    return (
      <div className="page">
        <h1>Targets</h1>
        <p className="lede">{error}</p>
        <button className="btn" type="button" onClick={() => load(false).then(() => setLoading(false))}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="page targets-page" data-ready="true" data-testid="targets">
      <p className="page-kicker">Targets</p>
      <h1>Watch stores</h1>
      <p className="lede">
        Keep Instagram Business or Creator accounts you want to study. Lumen can read public posts for insights.
        Replies and post ideas wait in the approval queue — nothing is sent, generated, or published until you approve
        that item.
      </p>

      {capability ? (
        <div className={capability.ok ? "banner targets-ok" : "banner targets-warn"} data-testid="targets-capability">
          {capability.ok ? "Lookup ready. " : "Lookup not available yet. "}
          {capability.message}
        </div>
      ) : (
        <div className="banner">Checking whether this Instagram connection can read other public Business accounts…</div>
      )}

      <section className="targets-grid">
        <div className="targets-col">
          <form className="card targets-add" onSubmit={addTarget} data-testid="targets-add">
            <h2>Add a store</h2>
            <p className="note" style={{ marginTop: 0 }}>
              You need the exact Instagram username. Personal accounts usually cannot be read.
            </p>
            <label className="field">
              <span>Instagram username</span>
              <input
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="store_name"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                aria-label="Instagram username"
              />
            </label>
            <label className="field">
              <span>Note (optional)</span>
              <input
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Competitor, cafe, etc."
                aria-label="Note"
              />
            </label>
            <button className="btn" type="submit" disabled={busy !== null || !username.trim()}>
              {busy === "add" ? "Adding…" : "Add to watch list"}
            </button>
          </form>

          <div className="card targets-list" data-testid="targets-list">
            <div className="panel-head">
              <h2>Watch list</h2>
              <p>{targets.length ? targets.length + " saved" : "Empty — add a username when you have one"}</p>
            </div>
            {!targets.length ? (
              <p className="empty">No stores yet. Nothing fake is shown here.</p>
            ) : (
              <ul className="watch-list">
                {targets.map((item) => {
                  const active = selected?.id === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={active ? "watch-row on" : "watch-row"}
                        onClick={() => setSelectedId(item.id)}
                      >
                        <strong>@{item.username}</strong>
                        <span>
                          {item.displayName || item.note || (item.lastError ? "Needs refresh" : "Not fetched yet")}
                        </span>
                      </button>
                      <div className="watch-row-actions">
                        <button
                          type="button"
                          className="btn-quiet"
                          disabled={busy !== null}
                          onClick={() => refreshTarget(item.id)}
                        >
                          {busy === "refresh:" + item.id ? "Reading…" : "Refresh"}
                        </button>
                        <button
                          type="button"
                          className="btn-quiet"
                          disabled={busy !== null}
                          onClick={() => removeTarget(item.id, item.username)}
                        >
                          Remove
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="card targets-approvals" data-testid="targets-approvals">
            <div className="panel-head">
              <h2>Approval queue</h2>
              <p>Suggestions wait here. Approve does not send or publish.</p>
            </div>
            {!pendingApprovals.length ? (
              <p className="empty">No pending suggestions.</p>
            ) : (
              <ul className="approval-list">
                {pendingApprovals.map((item) => (
                  <li key={item.id} className="approval-card">
                    <div className="approval-top">
                      <strong>{kindLabel(item.kind)}</strong>
                      <em>Waiting for approval</em>
                    </div>
                    {item.targetUsername ? <p className="approval-meta">@{item.targetUsername}</p> : null}
                    <p className="approval-body">{item.body}</p>
                    <p className="note">{item.actionNote}</p>
                    <div className="approval-actions">
                      <button
                        type="button"
                        className="btn"
                        disabled={busy !== null}
                        onClick={() => decide(item.id, "approved")}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className="btn-quiet"
                        disabled={busy !== null}
                        onClick={() => decide(item.id, "rejected")}
                      >
                        Dismiss
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {decidedApprovals.length ? (
              <div className="approval-history">
                <h3>Recently decided</h3>
                <ul>
                  {decidedApprovals.map((item) => (
                    <li key={item.id}>
                      <strong>{item.status}</strong> · {kindLabel(item.kind)}
                      {item.targetUsername ? " · @" + item.targetUsername : ""} — {item.body.slice(0, 80)}
                      {item.body.length > 80 ? "…" : ""}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </div>

        <div className="targets-col targets-detail card" data-testid="targets-detail">
          {!selected ? (
            <>
              <div className="panel-head">
                <h2>Insights</h2>
                <p>Pick a store after you add one.</p>
              </div>
              <p className="empty">
                Add an Instagram Business or Creator username to see recent public posts, posting rhythm, hashtags, and
                suggested ideas. Until then this stays empty on purpose.
              </p>
            </>
          ) : (
            <>
              <div className="panel-head targets-detail-head">
                <div>
                  <h2>@{selected.username}</h2>
                  <p>
                    {selected.displayName ? selected.displayName + " · " : ""}
                    Last read {formatWhen(selected.lastFetchedAt)}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn"
                  disabled={busy !== null}
                  onClick={() => refreshTarget(selected.id)}
                >
                  {busy === "refresh:" + selected.id ? "Reading…" : "Refresh posts"}
                </button>
              </div>

              {selected.lastError ? (
                <div className="banner targets-warn" data-testid="target-error">
                  Could not read this account yet: {selected.lastError}
                </div>
              ) : null}

              {selected.profile ? (
                <div className="target-profile">
                  {selected.profile.profilePictureUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={selected.profile.profilePictureUrl} alt="" width={56} height={56} />
                  ) : (
                    <span className="target-avatar" aria-hidden>
                      @
                    </span>
                  )}
                  <div>
                    <strong>{selected.profile.name || "@" + selected.profile.username}</strong>
                    <p>
                      {selected.profile.followersCount != null
                        ? selected.profile.followersCount.toLocaleString() + " followers"
                        : "Followers unavailable"}
                      {selected.profile.mediaCount != null
                        ? " · " + selected.profile.mediaCount.toLocaleString() + " posts"
                        : ""}
                    </p>
                    {selected.profile.biography ? <p className="target-bio">{selected.profile.biography}</p> : null}
                  </div>
                </div>
              ) : !selected.lastError ? (
                <p className="empty">Press Refresh posts to try a read-only lookup.</p>
              ) : null}

              {selected.insights ? (
                <div className="target-insights" data-testid="target-insights">
                  <h3>Insights</h3>
                  <p>{selected.insights.summary}</p>
                  <ul className="insight-stats">
                    <li>
                      <strong>{selected.insights.postCount}</strong>
                      <span>posts sampled</span>
                    </li>
                    <li>
                      <strong>{selected.insights.postsPerWeek ?? "—"}</strong>
                      <span>per week</span>
                    </li>
                    <li>
                      <strong>{selected.insights.avgLikes ?? "—"}</strong>
                      <span>avg likes</span>
                    </li>
                    <li>
                      <strong>{selected.insights.avgComments ?? "—"}</strong>
                      <span>avg comments</span>
                    </li>
                  </ul>
                  {selected.insights.topHashtags.length ? (
                    <p className="hashtag-row">
                      {selected.insights.topHashtags.map((item) => (
                        <span key={item.tag}>#{item.tag}</span>
                      ))}
                    </p>
                  ) : null}
                  {selected.insights.themes.length ? (
                    <p className="note">Common words: {selected.insights.themes.join(", ")}</p>
                  ) : null}
                </div>
              ) : null}

              <div className="target-posts">
                <h3>Recent public posts</h3>
                {!selected.posts.length ? (
                  <p className="empty">No posts loaded for this store.</p>
                ) : (
                  <ul className="post-insight-list">
                    {selected.posts.map((post) => (
                      <li key={post.id}>
                        <div className="post-insight-meta">
                          <span>{post.mediaType}</span>
                          <span>{post.timestamp ? formatWhen(post.timestamp) : "Unknown time"}</span>
                          <span>
                            {post.likeCount != null ? post.likeCount + " likes" : "likes n/a"}
                            {" · "}
                            {post.commentsCount != null ? post.commentsCount + " comments" : "comments n/a"}
                          </span>
                        </div>
                        <p>{post.caption || "(no caption)"}</p>
                        {post.permalink ? (
                          <a href={post.permalink} target="_blank" rel="noreferrer">
                            Open on Instagram
                          </a>
                        ) : null}
                        <label className="field reply-draft-field">
                          <span>Reply draft (queued for approval — not sent)</span>
                          <textarea
                            value={replyDrafts[post.id] ?? ""}
                            onChange={(event) =>
                              setReplyDrafts((prev) => ({ ...prev, [post.id]: event.target.value }))
                            }
                            rows={2}
                            placeholder="Write a reply idea…"
                          />
                        </label>
                        <button
                          type="button"
                          className="btn-quiet"
                          disabled={busy !== null}
                          onClick={() => queueReply(selected, post.id)}
                        >
                          Queue reply draft
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
