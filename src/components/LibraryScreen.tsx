"use client";

import { useMemo, useRef, useState } from "react";
import type { Kind } from "@/lib/creative";
import type { AssetDTO, AssetSource } from "@/lib/types";
import { Gallery } from "./Gallery";
import { useStudio } from "./studio-context";

type SourceFilter = "all" | AssetSource;

export function LibraryScreen() {
  const { data, loading, error, reload, toast } = useStudio();
  const [filter, setFilter] = useState<"all" | Kind>("all");
  const [source, setSource] = useState<SourceFilter>("all");
  const [query, setQuery] = useState("");
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const assets = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    return data.assets.filter((asset) => {
      if (filter !== "all" && asset.kind !== filter) return false;
      if (source !== "all" && asset.source !== source) return false;
      if (!q) return true;
      return asset.prompt.toLowerCase().includes(q) || asset.style.toLowerCase().includes(q);
    });
  }, [data, filter, source, query]);

  async function onUpload(file: File) {
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const response = await fetch("/api/assets/upload", { method: "POST", body: form });
      const body = (await response.json().catch(() => ({}))) as AssetDTO & { error?: string };
      if (!response.ok) throw new Error(body.error || "Could not upload that file.");
      await reload();
      setSource("uploaded");
      toast("Saved to your library. You can reuse it anytime.");
    } catch (reason) {
      toast(reason instanceof Error ? reason.message : "Could not upload that file.");
    } finally {
      setUploading(false);
    }
  }

  if (!data && loading) return <div className="page" />;
  if (!data) {
    return (
      <div className="page">
        <h1>Library</h1>
        <p className="lede">{error || "Could not load the library."}</p>
        <button className="btn" type="button" onClick={() => reload()}>Try again</button>
      </div>
    );
  }

  return (
    <div className="page" data-ready="true" data-testid="library">
      <p className="page-kicker">Library</p>
      <h1>Your media</h1>
      <p className="lede">
        Uploaded photos, AI images, edits, and clips live here. Tap one to schedule it, or tag it with @ when you create.
      </p>
      <div className="lib-toolbar">
        <label className="lib-search">
          <span className="sr-only">Search</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by description"
            aria-label="Search library"
          />
        </label>
        <button
          type="button"
          className="btn"
          disabled={uploading}
          data-testid="library-upload"
          onClick={() => fileRef.current?.click()}
        >
          {uploading ? "Uploading…" : "Upload"}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void onUpload(file);
          }}
        />
      </div>
      <div className="lib-filters">
        <div className="filters seg" role="group" aria-label="Type">
          {(["all", "image", "video"] as const).map((item) => (
            <button key={item} type="button" aria-pressed={filter === item} onClick={() => setFilter(item)}>
              {item === "all" ? "All" : item === "image" ? "Images" : "Videos"}
            </button>
          ))}
        </div>
        <div className="filters seg" role="group" aria-label="Source" data-testid="library-source-filter">
          {(
            [
              ["all", "Everything"],
              ["uploaded", "Uploaded"],
              ["generated", "Generated"],
              ["edited", "Edited"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={source === id} onClick={() => setSource(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {query.trim() && !assets.length ? (
        <p className="empty">No items match “{query.trim()}”.</p>
      ) : (
        <Gallery assets={assets} layout="library" />
      )}
    </div>
  );
}
