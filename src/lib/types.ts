import type { AppearanceSettings } from "./appearance";
import type { CaptionStylePrefs } from "./caption-style";
import type { Kind } from "./creative";
import type { PlatformId } from "./platforms";

export type AssetSource = "generated" | "uploaded" | "edited";

export type AssetDTO = {
  id: string;
  kind: Kind;
  prompt: string;
  style: string;
  aspectRatio: string;
  preset: string;
  width: number;
  height: number;
  durationSeconds: number | null;
  provider: string;
  /** How this item got into the library. */
  source: AssetSource;
  /** True when the stored file is a real video (mp4/mov/webm), not a still. */
  playable: boolean;
  createdAt: string;
};

export type TargetDTO = {
  platform: PlatformId;
  status: "pending" | "publishing" | "published" | "failed";
  externalId: string | null;
  error: string | null;
  publishedAt: string | null;
};

export type PostStatus = "scheduled" | "publishing" | "published" | "failed";

export type PostDTO = {
  id: string;
  assetId: string;
  caption: string;
  scheduledAt: string;
  status: PostStatus;
  createdAt: string;
  publishedAt: string | null;
  error: string | null;
  targets: TargetDTO[];
  asset: AssetDTO;
};

export type ConnectionDTO = {
  platform: PlatformId;
  status: "connected" | "disconnected";
  displayName: string | null;
  handle: string | null;
  authReady: boolean;
};

export type StudioMode = {
  generation: "demo" | "live";
  publishing: "demo" | "live";
  /** Id of the media provider in use, e.g. "demo" or "higgsfield". */
  generator?: string;
};

export type Bootstrap = {
  assets: AssetDTO[];
  posts: PostDTO[];
  connections: ConnectionDTO[];
  mode: StudioMode;
  settings: {
    imageModel: string;
    videoModel: string;
    models: Record<string, Record<string, string | number | boolean>>;
    appearance: AppearanceSettings;
    captionStyle: CaptionStylePrefs;
    /** Display handle for Instagram preview when the connection does not provide one. */
    instagramHandle: string;
  };
};
