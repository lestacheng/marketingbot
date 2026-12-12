"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Kind } from "@/lib/creative";
import { modelsFor } from "@/lib/media/models";
import { ModelIcon } from "./ModelIcon";

export function ModelPicker({
  kind,
  selected,
  onSelect,
  onClose,
  edit = false,
}: {
  kind: Kind;
  selected: string;
  onSelect: (id: string) => void;
  onClose: () => void;
  /** When true, only show models that accept reference photos. */
  edit?: boolean;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  const models = modelsFor(kind, { edit });
  return createPortal(
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        className="sheet model-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={edit ? "Choose an edit model" : kind === "video" ? "Choose a video model" : "Choose an image model"}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="grabber" />
        <div className="sheet-top">
          <h2>{edit ? "Edit model" : kind === "video" ? "Video model" : "Image model"}</h2>
          <button type="button" className="text-btn" onClick={onClose}>
            Done
          </button>
        </div>
        <div className="model-list" role="radiogroup">
          {models.map((model) => {
            const active = model.id === selected;
            return (
              <button
                key={model.id}
                type="button"
                role="radio"
                aria-checked={active}
                className={active ? "model-row active" : "model-row"}
                onClick={() => {
                  onSelect(model.id);
                  onClose();
                }}
              >
                <ModelIcon modelId={model.id} />
                <span className="model-text">
                  <strong>{model.label}</strong>
                  <em>{model.maker}{model.refs ? " · edits photos" : ""}</em>
                  <span>{model.blurb}</span>
                </span>
                <span className="model-check" aria-hidden="true">
                  {active ? "✓" : ""}
                </span>
              </button>
            );
          })}
        </div>
        <p className="set-note">
          You can also change resolution, quality, length and sound from the chips under the prompt, or on the{" "}
          <Link href="/settings" onClick={onClose}>
            Settings
          </Link>{" "}
          page.
        </p>
      </div>
    </div>,
    document.body,
  );
}
