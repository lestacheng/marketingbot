"use client";

import { useEffect, useMemo, useState } from "react";
import { formatStamp } from "@/lib/dates";
import type { PostDTO } from "@/lib/types";
import { useStudio } from "./studio-context";

const STORAGE_KEY = "lumen-dismissed-failed";
const DEMO_KEY = "lumen-demo-failed-banner";

function readDismissed(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function writeDismissed(ids: string[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(ids.slice(-40)));
}

/**
 * In-app notice for scheduled posts that failed (including while Lumen was closed).
 * Dismissible. Nothing is emailed or messaged outside the app.
 */
export function FailedPostsBanner({ posts }: { posts: PostDTO[] }) {
  const { openSchedule } = useStudio();
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [demo, setDemo] = useState(false);

  useEffect(() => {
    setDismissed(readDismissed());
    try {
      setDemo(sessionStorage.getItem(DEMO_KEY) === "1");
    } catch {
      setDemo(false);
    }
  }, []);

  const failed = useMemo(
    () => posts.filter((post) => post.status === "failed" && !dismissed.includes(post.id)),
    [posts, dismissed],
  );

  if (!failed.length && !demo) return null;

  function dismissAll() {
    const ids = failed.map((post) => post.id);
    const next = Array.from(new Set([...dismissed, ...ids]));
    setDismissed(next);
    writeDismissed(next);
    if (demo) {
      try {
        sessionStorage.removeItem(DEMO_KEY);
      } catch {
        // ignore
      }
      setDemo(false);
    }
  }

  return (
    <div className="failed-banner" role="status" data-testid="failed-banner">
      <strong>
        {failed.length
          ? failed.length === 1
            ? "A scheduled post did not go out"
            : failed.length + " scheduled posts did not go out"
          : "Example: a scheduled post did not go out"}
      </strong>
      <p>
        {failed.length
          ? "This includes posts that failed while Lumen was closed. Open one to fix it, or dismiss this notice."
          : "This is a preview of the notice. Real failures will show here when a scheduled post fails."}
      </p>
      {failed.length ? (
        <ul>
          {failed.slice(0, 5).map((post) => (
            <li key={post.id}>
              <button
                type="button"
                onClick={() => openSchedule(post.assetId, post.id)}
              >
                {(post.caption || "Post").slice(0, 72)}
                {" · "}
                {formatStamp(post.scheduledAt)}
                {post.error ? " · " + post.error.slice(0, 80) : ""}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="failed-banner-actions">
        {failed[0] ? (
          <button
            type="button"
            className="chip-btn"
            onClick={() => openSchedule(failed[0]!.assetId, failed[0]!.id)}
          >
            Review
          </button>
        ) : null}
        <button type="button" className="chip-btn" onClick={dismissAll} data-testid="failed-banner-dismiss">
          Dismiss
        </button>
      </div>
    </div>
  );
}
