"use client";

import { useState } from "react";
import type { AssetDTO } from "@/lib/types";
import { MediaThumb } from "./MediaThumb";

/**
 * Preview of how a post will look in the Instagram feed.
 * Shows the real media, cropped the way the Instagram feed crops it, and the
 * real caption. Nothing is sent anywhere.
 */

// Instagram feed posts show between 3:4 (portrait) and 1.91:1 (landscape).
const MIN_RATIO = 3 / 4;
const MAX_RATIO = 1.91;

function ratioOf(asset: AssetDTO) {
  if (asset.width > 0 && asset.height > 0) return asset.width / asset.height;
  const [w, h] = asset.aspectRatio.split(":").map(Number);
  return w > 0 && h > 0 ? w / h : 1;
}

function CaptionText({ text }: { text: string }) {
  const parts = text.split(/(#[\p{L}\p{N}_]+|@[\p{L}\p{N}._]+)/u);
  return (
    <>
      {parts.map((part, index) =>
        /^(#|@)/.test(part) ? (
          <span key={index} className="ig-tag">
            {part}
          </span>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  );
}

export function InstagramPreview({
  asset,
  caption,
  handle,
  whenLabel,
}: {
  asset: AssetDTO;
  caption: string;
  handle: string;
  whenLabel?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const ratio = ratioOf(asset);
  const frame = Math.min(MAX_RATIO, Math.max(MIN_RATIO, ratio));
  const cropped = Math.abs(frame - ratio) > 0.01;
  const name = handle.replace(/^@/, "");
  const text = caption.trim();
  const long = text.length > 125;
  const shown = long && !expanded ? text.slice(0, 125).trimEnd() : text;

  return (
    <div className="ig-preview" data-testid="instagram-preview">
      <div className="ig-preview-label">
        <span>Instagram preview</span>
        <small>Preview only · nothing is posted</small>
      </div>
      <article className="ig-card" aria-label="How this post will look on Instagram">
        <header className="ig-head">
          <span className="ig-avatar" aria-hidden="true">
            <span>{name.slice(0, 1).toUpperCase()}</span>
          </span>
          <span className="ig-names">
            <strong>{name}</strong>
            {whenLabel ? <small>{whenLabel}</small> : null}
          </span>
          <span className="ig-more" aria-hidden="true">
            •••
          </span>
        </header>
        <div className="ig-media" style={{ aspectRatio: String(frame) }}>
          <MediaThumb asset={asset} />
          {asset.kind === "video" ? (
            <span className="ig-video-badge" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="14" height="14">
                <path d="M8 5v14l11-7z" fill="#fff" />
              </svg>
            </span>
          ) : null}
        </div>
        <div className="ig-actions" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M12 20.5s-7.5-4.6-9.3-9.1C1.4 8 3.6 4.5 7 4.5c2 0 3.6 1.1 5 2.8 1.4-1.7 3-2.8 5-2.8 3.4 0 5.6 3.5 4.3 6.9C19.5 15.9 12 20.5 12 20.5z" />
          </svg>
          <svg viewBox="0 0 24 24">
            <path d="M20.5 11.5c0 4.1-3.8 7.5-8.5 7.5-1 0-2-.2-2.9-.5L4 20l1.4-3.7A7 7 0 0 1 3.5 11.5C3.5 7.4 7.3 4 12 4s8.5 3.4 8.5 7.5z" />
          </svg>
          <svg viewBox="0 0 24 24">
            <path d="M21 3 10.5 13.5M21 3l-6.8 18-3.7-7.5L3 9.8 21 3z" />
          </svg>
          <svg viewBox="0 0 24 24" className="ig-save">
            <path d="M6.5 3.5h11v17l-5.5-4-5.5 4z" />
          </svg>
        </div>
        <p className="ig-likes">Liked by others</p>
        <p className="ig-caption">
          <strong>{name}</strong>{" "}
          {text ? <CaptionText text={shown} /> : <em className="ig-empty">Your caption will appear here.</em>}
          {long && !expanded ? (
            <>
              …{" "}
              <button type="button" className="ig-more-btn" onClick={() => setExpanded(true)}>
                more
              </button>
            </>
          ) : null}
        </p>
        {cropped ? (
          <p className="ig-crop-note">
            Instagram shows this {asset.aspectRatio} {asset.kind === "video" ? "video" : "image"} cropped to{" "}
            {frame < 1 ? "3:4" : "1.91:1"} in the feed.
          </p>
        ) : null}
      </article>
    </div>
  );
}
