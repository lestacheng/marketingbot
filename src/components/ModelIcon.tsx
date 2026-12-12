"use client";

import { findModel } from "@/lib/media/models";

/** Distinct colour + glyph per maker / model so tiles aren't all the same purple. */
const MARKS: Record<string, { bg: string; glyph: string }> = {
  "soul-2": { bg: "linear-gradient(145deg,#5e5ce6,#7d7aff)", glyph: "S2" },
  "soul-standard": { bg: "linear-gradient(145deg,#6366f1,#8b5cf6)", glyph: "So" },
  "gpt-image-2": { bg: "linear-gradient(145deg,#10a37f,#1a7f64)", glyph: "G" },
  "seedream-5-pro": { bg: "linear-gradient(145deg,#3b82f6,#1d4ed8)", glyph: "Sd" },
  "kling-image-4": { bg: "linear-gradient(145deg,#0ea5e9,#0369a1)", glyph: "K" },
  "ideogram-4": { bg: "linear-gradient(145deg,#f59e0b,#b45309)", glyph: "Id" },
  "grok-imagine-2": { bg: "linear-gradient(145deg,#111827,#374151)", glyph: "X" },
  "recraft-4": { bg: "linear-gradient(145deg,#ec4899,#be185d)", glyph: "R" },
  "qwen-image-3": { bg: "linear-gradient(145deg,#6366f1,#4338ca)", glyph: "Q" },
  "qwen-image-3-edit": { bg: "linear-gradient(145deg,#818cf8,#4338ca)", glyph: "Qe" },
  "z-image-turbo": { bg: "linear-gradient(145deg,#14b8a6,#0f766e)", glyph: "Z" },
  "seedance-2": { bg: "linear-gradient(145deg,#2563eb,#1e40af)", glyph: "S2" },
  "seedance-2-5": { bg: "linear-gradient(145deg,#3b82f6,#1d4ed8)", glyph: "S·" },
  "kling-3": { bg: "linear-gradient(145deg,#06b6d4,#0e7490)", glyph: "K3" },
  "kling-4": { bg: "linear-gradient(145deg,#22d3ee,#0891b2)", glyph: "K4" },
};

const FALLBACK = { bg: "linear-gradient(145deg,#5e5ce6,#bf5af2)", glyph: "?" };

export function modelMark(id: string) {
  return MARKS[id] ?? FALLBACK;
}

export function ModelIcon({
  modelId,
  size = "md",
  className,
}: {
  modelId: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const model = findModel(modelId);
  const mark = modelMark(modelId);
  const label = model?.label?.slice(0, 2) ?? mark.glyph;
  const cls = size === "sm" ? "model-avatar small" : "model-avatar";
  return (
    <span
      className={className ? cls + " " + className : cls}
      style={{ background: mark.bg }}
      aria-hidden="true"
    >
      {mark.glyph.length <= 2 ? mark.glyph : label}
    </span>
  );
}
