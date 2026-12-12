"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { insertTagAtCursor, stripTrailingAtQuery, uniqueTagIds } from "@/lib/prompt-tags";
import type { AssetDTO } from "@/lib/types";
import { MediaThumb } from "./MediaThumb";

export function PromptTagEditor({
  value,
  onChange,
  assets,
  disabled,
  placeholder,
  maxImages,
}: {
  value: string;
  onChange: (next: string) => void;
  assets: AssetDTO[];
  disabled?: boolean;
  placeholder?: string;
  maxImages?: number;
}) {
  const ta = useRef<HTMLTextAreaElement>(null);
  const [cursor, setCursor] = useState(0);
  const [picker, setPicker] = useState<{ query: string; atIndex: number } | null>(null);

  const pickable = useMemo(() => assets.filter((a) => a.kind === "image"), [assets]);

  const tagged = uniqueTagIds(value);
  const taggedAssets = tagged
    .map((id) => assets.find((a) => a.id === id))
    .filter((a): a is AssetDTO => Boolean(a));
  const missingCount = tagged.length - taggedAssets.length;

  const suggestions = useMemo(() => {
    if (!picker) return [];
    const q = picker.query.toLowerCase();
    return pickable
      .filter((a) => !tagged.includes(a.id))
      .filter((a) => !q || a.prompt.toLowerCase().includes(q))
      .slice(0, 8);
  }, [picker, pickable, tagged]);

  function syncCursor() {
    const el = ta.current;
    if (!el) return;
    const c = el.selectionStart ?? 0;
    setCursor(c);
    setPicker(stripTrailingAtQuery(el.value, c));
  }

  function applyTag(asset: AssetDTO) {
    if (typeof maxImages === "number" && tagged.length >= maxImages && !tagged.includes(asset.id)) {
      return;
    }
    const el = ta.current;
    const c = el?.selectionStart ?? cursor;
    const next = insertTagAtCursor(value, c, asset.id);
    onChange(next.prompt);
    setPicker(null);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(next.cursor, next.cursor);
      setCursor(next.cursor);
    });
  }

  function removeTag(assetId: string) {
    const re = new RegExp("@\\{" + assetId + "\\}", "g");
    onChange(value.replace(re, "").replace(/[ \t]{2,}/g, " ").trim());
  }

  useEffect(() => {
    if (!picker) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setPicker(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picker]);

  return (
    <div className="prompt-tag-editor">
      {taggedAssets.length || missingCount ? (
        <div className="prompt-tag-chips" aria-label="Tagged photos">
          {taggedAssets.map((asset, index) => (
            <button
              key={asset.id + "-" + index}
              type="button"
              className="prompt-tag-chip"
              title={asset.prompt}
              onClick={() => removeTag(asset.id)}
            >
              <MediaThumb asset={asset} className="prompt-tag-thumb" />
              <span>Image {index + 1}</span>
              <span className="prompt-tag-x" aria-hidden="true">
                ×
              </span>
            </button>
          ))}
          {missingCount ? (
            <span className="prompt-tag-missing">
              {missingCount} missing tag{missingCount === 1 ? "" : "s"}
            </span>
          ) : null}
        </div>
      ) : null}
      <div className="composer-prompt-block prompt-tag-box">
        <textarea
          ref={ta}
          value={value}
          disabled={disabled}
          rows={5}
          aria-label="Prompt"
          placeholder={placeholder || "Describe the scene. Type @ to tag a library photo."}
          onChange={(event) => {
            onChange(event.target.value);
            const c = event.target.selectionStart ?? 0;
            setCursor(c);
            setPicker(stripTrailingAtQuery(event.target.value, c));
          }}
          onClick={syncCursor}
          onKeyUp={syncCursor}
          onSelect={syncCursor}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.currentTarget.form?.requestSubmit();
            }
            if (event.key === "Escape" && picker) {
              event.preventDefault();
              setPicker(null);
            }
          }}
        />
        {picker ? (
          <div className="at-picker" role="listbox" aria-label="Tag a photo">
            {suggestions.length ? (
              suggestions.map((asset) => (
                <button
                  key={asset.id}
                  type="button"
                  role="option"
                  className="at-picker-row"
                  onMouseDown={(event) => {
                    event.preventDefault();
                    applyTag(asset);
                  }}
                >
                  <MediaThumb asset={asset} className="at-picker-thumb" />
                  <span>{asset.prompt}</span>
                </button>
              ))
            ) : (
              <p className="at-picker-empty">No matching photos. Upload one in the Library first.</p>
            )}
          </div>
        ) : null}
      </div>
      <p className="prompt-tag-hint">Type @ to insert a library photo into this prompt.</p>
    </div>
  );
}
