"use client";

import { useMemo, useState } from "react";
import { formatDuration } from "@/lib/dates";
import type { AssetDTO } from "@/lib/types";
import { MediaThumb } from "./MediaThumb";
import { useStudio } from "./studio-context";

function isDemo(asset: AssetDTO) {
  return asset.provider === "demo";
}

export function Gallery({
  assets,
  layout = "studio",
}: {
  assets: AssetDTO[];
  layout?: "studio" | "library";
}) {
  const { openSchedule, reload, toast } = useStudio();
  const [showSamples, setShowSamples] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [confirmText, setConfirmText] = useState<string | null>(null);

  const { real, demos, featured, rest } = useMemo(() => {
    const sorted = [...assets].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    const realAssets = sorted.filter((a) => !isDemo(a));
    const demoAssets = sorted.filter((a) => isDemo(a));
    const featuredAsset = realAssets[0] ?? null;
    const restReal = realAssets.slice(1);
    return { real: realAssets, demos: demoAssets, featured: featuredAsset, rest: restReal };
  }, [assets]);

  async function download(asset: AssetDTO) {
    const a = document.createElement("a");
    a.href = "/api/media/" + asset.id + "?download=1";
    a.download = "";
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast("Download started.");
  }

  async function remove(asset: AssetDTO, confirm: boolean) {
    setBusyId(asset.id);
    try {
      const response = await fetch("/api/media/" + asset.id + (confirm ? "?confirm=1" : ""), {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
        needsConfirm?: boolean;
        removedPosts?: number;
      };
      if (response.status === 409 && body.needsConfirm) {
        setConfirmId(asset.id);
        setConfirmText(body.error || "This item is on the calendar. Delete it anyway?");
        return;
      }
      if (!response.ok) throw new Error(body.error || "Could not delete that item.");
      setConfirmId(null);
      setConfirmText(null);
      await reload();
      const extra =
        typeof body.removedPosts === "number" && body.removedPosts > 0
          ? " Removed " + body.removedPosts + " post(s) from the calendar."
          : "";
      toast("Deleted from the library." + extra);
    } catch (reason) {
      toast(reason instanceof Error ? reason.message : "Could not delete that item.");
    } finally {
      setBusyId(null);
    }
  }

  if (layout === "library") {
    if (!assets.length) return <p className="empty">Uploaded photos and generated media show up here.</p>;
    return (
      <>
        <div className="lib-grid" aria-label="Generated media">
          {assets.map((asset) => (
            <div key={asset.id} className="lib-card">
              <AssetCard asset={asset} onSchedule={() => openSchedule(asset.id)} />
              <div className="lib-card-actions">
                <button type="button" className="text-btn" onClick={() => openSchedule(asset.id)}>
                  Schedule
                </button>
                <button type="button" className="text-btn" onClick={() => void download(asset)}>
                  Download
                </button>
                <button
                  type="button"
                  className="text-btn lib-danger"
                  disabled={busyId === asset.id}
                  onClick={() => void remove(asset, false)}
                >
                  {busyId === asset.id ? "Deleting…" : "Delete"}
                </button>
              </div>
            </div>
          ))}
        </div>
        {confirmId ? (
          <div className="sheet-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) { setConfirmId(null); setConfirmText(null); } }}>
            <div className="sheet confirm-sheet" role="dialog" aria-modal="true" aria-labelledby="del-title">
              <h2 id="del-title">Delete this item?</h2>
              <p className="lede" style={{ marginBottom: 12 }}>{confirmText}</p>
              <p className="note">This only removes it from Lumen. Posts already on Instagram or Facebook stay there.</p>
              <div className="sheet-actions">
                <button className="btn-quiet" type="button" onClick={() => { setConfirmId(null); setConfirmText(null); }}>
                  Keep it
                </button>
                <button
                  className="btn"
                  type="button"
                  disabled={busyId === confirmId}
                  onClick={() => {
                    const asset = assets.find((a) => a.id === confirmId);
                    if (asset) void remove(asset, true);
                  }}
                >
                  {busyId === confirmId ? "Deleting…" : "Delete"}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </>
    );
  }

  const visible = showSamples ? [...rest, ...demos] : rest;
  const empty = !featured && visible.length === 0;

  return (
    <div className="gallery-wrap">
      {featured ? (
        <button
          type="button"
          className="asset featured"
          data-testid="schedule-asset"
          aria-label={"Schedule " + featured.prompt}
          onClick={() => openSchedule(featured.id)}
        >
          <MediaThumb asset={featured} />
          {featured.kind === "video" && featured.durationSeconds ? (
            <span className="dur">{formatDuration(featured.durationSeconds)}</span>
          ) : null}
          <span className="featured-meta">
            <span className="featured-label">Latest</span>
            <span className="featured-prompt">{featured.prompt}</span>
          </span>
          <span className="asset-cta">Schedule</span>
        </button>
      ) : null}

      {empty ? (
        <p className="empty">
          {demos.length
            ? "Your real generations will show up here large. Sample artwork is hidden for now."
            : "Generated images and clips show up here."}
        </p>
      ) : null}

      {visible.length ? (
        <div className="gallery" aria-label="Generated media">
          {visible.map((asset) => (
            <AssetCard key={asset.id} asset={asset} onSchedule={() => openSchedule(asset.id)} />
          ))}
        </div>
      ) : null}

      {demos.length ? (
        <button
          type="button"
          className="samples-toggle"
          onClick={() => setShowSamples((v) => !v)}
          aria-pressed={showSamples}
        >
          {showSamples ? "Hide samples" : "Show samples (" + demos.length + ")"}
        </button>
      ) : null}
    </div>
  );
}

function sourceLabel(asset: AssetDTO) {
  if (asset.source === "uploaded") return "Uploaded";
  if (asset.source === "edited") return "Edited";
  if (asset.provider === "demo") return "Sample";
  return null;
}

function AssetCard({ asset, onSchedule }: { asset: AssetDTO; onSchedule: () => void }) {
  const badge = sourceLabel(asset);
  return (
    <button
      type="button"
      className="asset"
      data-testid="schedule-asset"
      aria-label={"Schedule " + asset.prompt}
      onClick={onSchedule}
    >
      <MediaThumb asset={asset} />
      {badge ? <span className="asset-source">{badge}</span> : null}
      {asset.kind === "video" && asset.durationSeconds ? (
        <span className="dur">{formatDuration(asset.durationSeconds)}</span>
      ) : null}
      <span className="asset-cta">Schedule</span>
    </button>
  );
}
