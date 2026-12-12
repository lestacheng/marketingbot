"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { applyHashtag, type CaptionHelpResult } from "@/lib/caption-help";
import {
  DEFAULT_CAPTION_STYLE,
  sanitizeCaptionStyle,
  type CaptionLanguage,
  type CaptionLength,
  type CaptionStylePrefs,
  type CaptionTone,
} from "@/lib/caption-style";
import { defaultSchedule, formatStamp, fromDatetimeLocal, toDatetimeLocal } from "@/lib/dates";
import { captionLimit, platformById, platformSupports, PLATFORMS, type PlatformId } from "@/lib/platforms";
import type { PostDTO } from "@/lib/types";
import { PlatformIcon } from "./icons";
import { MediaThumb } from "./MediaThumb";
import { InstagramPreview } from "./InstagramPreview";
import { api, useStudio } from "./studio-context";

function joinNames(names: string[]) {
  if (names.length <= 1) return names[0] ?? "your accounts";
  return names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
}

function isStuckError(error: string | null | undefined) {
  return Boolean(error && /stopped before it finished|Check Instagram before you retry/i.test(error));
}

export function ScheduleSheet() {
  const { data, schedule, closeSchedule } = useStudio();
  const asset = data?.assets.find((item) => item.id === schedule?.assetId);
  const post = data?.posts.find((item) => item.id === schedule?.postId);
  if (!schedule || !asset || !data) return null;
  return (
    <SheetForm
      key={asset.id + ":" + (post?.id ?? "new") + ":" + (schedule.seed ? "seed" : "noseed")}
      assetId={asset.id}
      post={post}
      seed={schedule.seed}
      onClose={closeSchedule}
    />
  );
}

function SheetForm({
  assetId,
  post,
  seed,
  onClose,
}: {
  assetId: string;
  post?: PostDTO;
  seed?: { caption?: string; platforms?: PlatformId[] };
  onClose: () => void;
}) {
  const { data, reload, toast, openSchedule } = useStudio();
  const router = useRouter();
  const asset = data?.assets.find((item) => item.id === assetId);
  const [savedPostId, setSavedPostId] = useState<string | undefined>(post?.id);
  const livePost = data?.posts.find((item) => item.id === savedPostId) ?? post;
  const connections = data?.connections ?? [];
  const stuck = livePost?.status === "failed" && isStuckError(livePost.error);
  const locked = livePost?.status === "published" || livePost?.status === "publishing";
  const [caption, setCaption] = useState(livePost?.caption ?? seed?.caption ?? asset?.prompt ?? "");
  const [when, setWhen] = useState(toDatetimeLocal(livePost ? new Date(livePost.scheduledAt) : defaultSchedule()));
  const [platforms, setPlatforms] = useState<PlatformId[]>(() => {
    if (livePost) return livePost.targets.map((target) => target.platform);
    if (seed?.platforms?.length) return seed.platforms;
    return connections
      .filter((item) => item.status === "connected" && asset && platformSupports(item.platform, asset.kind))
      .map((item) => item.platform);
  });
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<"schedule" | "publish" | "caption" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ kind: "published" | "scheduled"; text: string } | null>(null);
  const [hashtags, setHashtags] = useState<string[]>([]);
  const [captionNote, setCaptionNote] = useState<string | null>(null);
  const [retryConfirm, setRetryConfirm] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [captionStyle, setCaptionStyle] = useState<CaptionStylePrefs>(() =>
    sanitizeCaptionStyle(data?.settings.captionStyle ?? DEFAULT_CAPTION_STYLE),
  );
  const [handleDraft, setHandleDraft] = useState(() => data?.settings.instagramHandle ?? "");
  const [savingHandle, setSavingHandle] = useState(false);

  useEffect(() => {
    if (data?.settings.captionStyle) setCaptionStyle(sanitizeCaptionStyle(data.settings.captionStyle));
    if (typeof data?.settings.instagramHandle === "string") setHandleDraft(data.settings.instagramHandle);
  }, [data?.settings.captionStyle, data?.settings.instagramHandle]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const limit = useMemo(() => captionLimit(platforms), [platforms]);
  const over = caption.trim().length > limit;
  if (!asset || !data) return null;
  const media = asset;
  const publishing = data.mode.publishing;

  const igConnection = connections.find((item) => item.platform === "instagram");
  const connectionHandle = (igConnection?.handle || igConnection?.displayName || "").replace(/^@/, "").trim();
  const previewHandle = connectionHandle || handleDraft.trim() || "your_account";
  const needsHandleSave = !connectionHandle;

  function toggle(id: PlatformId) {
    const connection = connections.find((item) => item.platform === id);
    if (!platformSupports(id, media.kind)) return;
    if (connection?.status !== "connected") {
      onClose();
      router.push("/connections");
      return;
    }
    setPlatforms((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  async function persistCaptionStyle(next: CaptionStylePrefs) {
    setCaptionStyle(next);
    try {
      await api("/api/settings", { method: "PUT", body: JSON.stringify({ captionStyle: next }) });
    } catch {
      // Keep the local choice even if save fails; Write/Improve still use it this session.
    }
  }

  async function saveInstagramHandle() {
    const clean = handleDraft.trim().replace(/^@+/, "").slice(0, 64);
    setSavingHandle(true);
    try {
      await api("/api/settings", { method: "PUT", body: JSON.stringify({ instagramHandle: clean }) });
      setHandleDraft(clean);
      await reload();
      toast(clean ? "Instagram name saved for previews." : "Cleared the preview name.");
    } catch {
      toast("Could not save that Instagram name.");
    } finally {
      setSavingHandle(false);
    }
  }

  async function helpCaption(action: "write" | "improve") {
    setPending("caption");
    setCaptionNote(null);
    setError(null);
    try {
      const result = await api<CaptionHelpResult>("/api/caption", {
        method: "POST",
        body: JSON.stringify({
          action,
          prompt: media.prompt,
          caption,
          style: media.style,
          kind: media.kind,
          captionStyle,
        }),
      });
      setCaption(result.caption);
      setHashtags(result.hashtags);
      setCaptionNote(result.note ?? null);
      toast(action === "write" ? "Caption drafted." : "Caption improved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not help with the caption.");
    } finally {
      setPending(null);
    }
  }

  async function save(publishNow: boolean) {
    setBusy(true);
    setPending(publishNow ? "publish" : "schedule");
    setError(null);
    setSuccess(null);
    setRetryConfirm(false);
    try {
      const payload = {
        assetId: media.id,
        caption: caption.trim(),
        scheduledAt: fromDatetimeLocal(when),
        platforms,
        publishNow,
      };
      const saved = livePost
        ? await api<PostDTO>("/api/posts/" + livePost.id, { method: "PATCH", body: JSON.stringify(payload) })
        : await api<PostDTO>("/api/posts", { method: "POST", body: JSON.stringify(payload) });
      setSavedPostId(saved.id);
      await reload();
      if (saved.status === "failed") {
        setError(saved.error || "Some accounts did not get the post.");
        return;
      }
      const names = joinNames(saved.targets.map((target) => platformById(target.platform).label));
      const message =
        saved.status === "published"
          ? "Published to " + names + (publishing === "demo" ? " (demo)" : "") + "."
          : "Scheduled for " + formatStamp(saved.scheduledAt) + ".";
      setSuccess({ kind: saved.status === "published" ? "published" : "scheduled", text: message });
      toast(message);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save the post.");
    } finally {
      setBusy(false);
      setPending(null);
    }
  }

  async function remove() {
    if (!livePost) return;
    setBusy(true);
    try {
      await api("/api/posts/" + livePost.id, { method: "DELETE" });
      await reload();
      toast("Removed from the calendar.");
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not remove the post.");
    } finally {
      setBusy(false);
    }
  }

  function duplicate() {
    if (!livePost) return;
    // Keep only accounts that are connected and can take this media, so the copy can be scheduled
    // without first hitting "Connect ..." for an account the user cannot post to now.
    const platformsCopy = livePost.targets
      .map((target) => target.platform)
      .filter(
        (platform) =>
          connections.some((item) => item.platform === platform && item.status === "connected") &&
          platformSupports(platform, livePost.asset.kind),
      );
    const fallback = connections
      .filter((item) => item.status === "connected" && platformSupports(item.platform, livePost.asset.kind))
      .map((item) => item.platform);
    onClose();
    setTimeout(() => {
      openSchedule(livePost.assetId, undefined, {
        caption: livePost.caption,
        platforms: platformsCopy.length ? platformsCopy : fallback,
      });
    }, 0);
    toast("Copy ready — pick a new time, then Schedule. Nothing was published.");
  }

  const scheduleTime = when ? new Date(when).getTime() : Number.NaN;
  const schedulePublishesNow = !Number.isNaN(scheduleTime) && scheduleTime <= Date.now();

  const heading = !livePost
    ? seed
      ? "Schedule copy"
      : "Schedule"
    : livePost.status === "published"
      ? "Published"
      : livePost.status === "publishing"
        ? "Publishing…"
        : stuck
          ? "Stopped mid-publish"
          : livePost.status === "failed"
            ? "Needs attention"
            : "Edit post";

  return (
    <div className="sheet-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" data-testid="schedule-sheet">
        <div className="grabber" />
        <div className="sheet-top">
          <h2 id="sheet-title">{heading}</h2>
          <button className="text-btn" type="button" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="sheet-media">
          <MediaThumb asset={asset} />
          <div>
            <strong>{asset.kind === "video" ? "Video" : "Image"} · {asset.aspectRatio}</strong>
            <p>{asset.prompt}</p>
          </div>
        </div>
        {livePost && livePost.targets.some((target) => target.externalId || target.error) ? (
          <ul className="target-list">
            {livePost.targets.map((target) => (
              <li key={target.platform}>
                {platformById(target.platform).label}: {target.status}
                {target.externalId ? " · " + target.externalId : ""}
                {target.error ? " · " + target.error : ""}
              </li>
            ))}
          </ul>
        ) : null}
        {stuck ? (
          <div className="sheet-result failed" role="status" data-testid="stuck-banner">
            <span>{livePost?.error}</span>
          </div>
        ) : null}
        <label className="field">
          <span>
            Caption <em className={over ? "count over" : "count"}>{caption.trim().length}/{limit}</em>
          </span>
          <textarea value={caption} onChange={(event) => setCaption(event.target.value)} disabled={locked} aria-label="Caption" />
        </label>
        {!locked ? (
          <div className="caption-help">
            <div className="caption-style" data-testid="caption-style">
              <label>
                Language
                <select
                  value={captionStyle.language}
                  aria-label="Caption language"
                  onChange={(event) =>
                    void persistCaptionStyle({ ...captionStyle, language: event.target.value as CaptionLanguage })
                  }
                >
                  <option value="en">English</option>
                  <option value="zh">Chinese</option>
                </select>
              </label>
              <label>
                Tone
                <select
                  value={captionStyle.tone}
                  aria-label="Caption tone"
                  onChange={(event) =>
                    void persistCaptionStyle({ ...captionStyle, tone: event.target.value as CaptionTone })
                  }
                >
                  <option value="warm">Warm</option>
                  <option value="professional">Professional</option>
                  <option value="playful">Playful</option>
                  <option value="minimal">Minimal</option>
                </select>
              </label>
              <label>
                Length
                <select
                  value={captionStyle.length}
                  aria-label="Caption length"
                  onChange={(event) =>
                    void persistCaptionStyle({ ...captionStyle, length: event.target.value as CaptionLength })
                  }
                >
                  <option value="short">Short</option>
                  <option value="medium">Medium</option>
                  <option value="long">Long</option>
                </select>
              </label>
              <label className="brand-voice">
                Brand voice
                <input
                  type="text"
                  value={captionStyle.brandVoice}
                  placeholder="e.g. calm cafe, never salesy"
                  aria-label="Brand voice"
                  onChange={(event) => setCaptionStyle({ ...captionStyle, brandVoice: event.target.value })}
                  onBlur={() => void persistCaptionStyle(captionStyle)}
                />
              </label>
            </div>
            <div className="caption-help-actions">
              <button
                type="button"
                className="chip-btn"
                disabled={busy || pending !== null}
                onClick={() => void helpCaption("write")}
              >
                {pending === "caption" ? "Working…" : "Write caption"}
              </button>
              <button
                type="button"
                className="chip-btn"
                disabled={busy || pending !== null || (!caption.trim() && !media.prompt.trim())}
                onClick={() => void helpCaption("improve")}
              >
                Improve
              </button>
            </div>
            {hashtags.length ? (
              <div className="hashtag-row" aria-label="Suggested hashtags">
                {hashtags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className="hashtag-chip"
                    onClick={() => setCaption((current) => applyHashtag(current, tag))}
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            ) : null}
            {captionNote ? <p className="caption-note">{captionNote}</p> : null}
          </div>
        ) : null}
        <div className="preview-toggle-row">
          <button
            type="button"
            className="chip-btn preview-toggle"
            aria-expanded={showPreview}
            aria-controls="instagram-preview-panel"
            data-testid="preview-toggle"
            onClick={() => setShowPreview((value) => !value)}
          >
            <PlatformIcon id="instagram" size={16} />
            {showPreview ? "Hide Instagram preview" : "Preview on Instagram"}
          </button>
        </div>
        {showPreview ? (
          <div id="instagram-preview-panel">
            {needsHandleSave ? (
              <div className="ig-handle-edit" data-testid="ig-handle-edit">
                <label>
                  Instagram name for preview
                  <input
                    type="text"
                    value={handleDraft}
                    placeholder="your_username"
                    aria-label="Instagram username for preview"
                    onChange={(event) => setHandleDraft(event.target.value)}
                  />
                </label>
                <button type="button" className="chip-btn" disabled={savingHandle} onClick={() => void saveInstagramHandle()}>
                  {savingHandle ? "Saving…" : "Save name"}
                </button>
              </div>
            ) : null}
            <InstagramPreview
              asset={asset}
              caption={caption}
              handle={previewHandle}
              whenLabel={livePost?.status === "published" ? "Published" : when ? formatStamp(new Date(when).toISOString()) : undefined}
            />
          </div>
        ) : null}
        <label className="field when">
          <span>When</span>
          <input
              type="datetime-local"
              value={when}
              onChange={(event) => {
                setWhen(event.target.value);
                if (success?.kind === "scheduled") setSuccess(null);
              }}
              disabled={locked}
            />
        </label>
        <div className="label" style={{ marginBottom: 8 }}>Accounts</div>
        <div className="platforms">
          {PLATFORMS.map((platform) => {
            const connection = connections.find((item) => item.platform === platform.id);
            const supported = platformSupports(platform.id, asset.kind);
            const connected = connection?.status === "connected";
            const selected = platforms.includes(platform.id);
            let note = "";
            if (!supported) note = "Video";
            else if (!connected) note = "Connect";
            return (
              <button
                key={platform.id}
                type="button"
                className={selected ? "p-toggle on" : "p-toggle"}
                aria-pressed={selected}
                disabled={locked || !supported}
                onClick={() => toggle(platform.id)}
              >
                <PlatformIcon id={platform.id} size={22} />
                {platform.label}
                {note ? <small>{note}</small> : null}
              </button>
            );
          })}
        </div>
        {error ? <p className="hint" style={{ marginTop: 10 }} role="alert">{error}</p> : null}
        {success && !error ? (
          <div className={"sheet-result " + success.kind} role="status" data-testid="sheet-result">
            <span className="sheet-result-icon" aria-hidden="true">
              {success.kind === "published" ? (
                <svg viewBox="0 0 12 12" width="12" height="12">
                  <path d="M2.4 6.3 4.9 8.7 9.6 3.5" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : (
                <svg viewBox="0 0 12 12" width="12" height="12">
                  <circle cx="6" cy="6" r="4.4" fill="none" stroke="#fff" strokeWidth="1.6" />
                  <path d="M6 3.6V6l1.7 1.1" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              )}
            </span>
            <span>{success.text}</span>
          </div>
        ) : null}
        {locked && !success && livePost?.status === "published" ? (
          <div className="sheet-result published" role="status">
            <span className="sheet-result-icon" aria-hidden="true">
              <svg viewBox="0 0 12 12" width="12" height="12">
                <path d="M2.4 6.3 4.9 8.7 9.6 3.5" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span>
              Published to {joinNames(livePost.targets.map((target) => platformById(target.platform).label))}
              {livePost.publishedAt ? " · " + formatStamp(livePost.publishedAt) : ""}
            </span>
          </div>
        ) : null}
        {locked && livePost?.status === "publishing" ? (
          <div className="sheet-result scheduled" role="status">
            <span className="btn-spinner" aria-hidden="true" />
            <span>Publishing… please wait.</span>
          </div>
        ) : null}
        {!locked && success?.kind !== "published" ? (
          <div className="sheet-actions">
            <button className="btn" type="button" disabled={busy || over || platforms.length === 0 || success?.kind === "scheduled"} aria-busy={pending === "schedule"} onClick={() => save(false)} data-testid="confirm-schedule">
              {pending === "schedule" ? (
                <>
                  <span className="btn-spinner" aria-hidden="true" />
                  {schedulePublishesNow ? "Publishing…" : "Saving…"}
                </>
              ) : success?.kind === "scheduled" ? (
                "Scheduled"
              ) : (
                "Schedule"
              )}
            </button>
            {stuck || livePost?.status === "failed" ? (
              <button
                className="btn-quiet"
                type="button"
                disabled={busy || over || platforms.length === 0}
                aria-busy={pending === "publish"}
                onClick={() => {
                  if (stuck && !retryConfirm) {
                    setRetryConfirm(true);
                    return;
                  }
                  void save(true);
                }}
                data-testid="publish-now"
              >
                {pending === "publish" ? (
                  <>
                    <span className="btn-spinner" aria-hidden="true" />
                    Publishing…
                  </>
                ) : stuck && !retryConfirm ? (
                  "Retry"
                ) : stuck && retryConfirm ? (
                  "Yes, publish again"
                ) : (
                  "Publish now"
                )}
              </button>
            ) : (
              <button className="btn-quiet" type="button" disabled={busy || over || platforms.length === 0} aria-busy={pending === "publish"} onClick={() => save(true)} data-testid="publish-now">
                {pending === "publish" ? (
                  <>
                    <span className="btn-spinner" aria-hidden="true" />
                    Publishing…
                  </>
                ) : (
                  "Publish now"
                )}
              </button>
            )}
          </div>
        ) : null}
        {retryConfirm && stuck ? (
          <p className="hint" role="status" style={{ marginTop: 8 }}>
            Check Instagram first. If the post is already there, tap Close. If not, tap “Yes, publish again”.
          </p>
        ) : null}
        {livePost ? (
          <div className="sheet-actions">
            <button
              className="btn-quiet"
              type="button"
              disabled={busy}
              data-testid="duplicate-post"
              onClick={duplicate}
            >
              Duplicate
            </button>
            <button className="btn-quiet" type="button" disabled={busy} onClick={remove}>
              Remove from calendar
            </button>
          </div>
        ) : null}
        <p className="note">
          {publishing === "demo"
            ? "Demo mode. Nothing is sent to Instagram, Facebook, or the other networks."
            : "This sends the post through Composio to the accounts you connected."}{" "}
          Removing it only takes it off this calendar. Duplicate opens a new schedule — it does not publish.
        </p>
      </div>
    </div>
  );
}
