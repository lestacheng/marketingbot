import type { AspectId, Kind, PresetId, StyleId } from "../creative";

/**
 * A media provider turns a prompt into bytes the studio stores.
 * ext should be jpg, png, webp, mp4, mov, or webm when you want
 * real networks to accept the file. The demo provider uses svg.
 */
export type GenerateInput = {
  prompt: string;
  kind: Kind;
  aspectRatio: AspectId;
  style: StyleId;
  preset: PresetId;
  /** Chosen Higgsfield model id (see models.ts). */
  model?: string;
  /** Settings for that model, already checked against its allowed values. */
  settings?: Record<string, string | number | boolean>;
  /**
   * Local library asset ids used as reference photos for editing.
   * The provider uploads them to Higgsfield when needed.
   */
  imageAssetIds?: string[];
  /** True when the user opened Edit mode (requires images on edit-only models). */
  edit?: boolean;
};

export type GenerateOutput = {
  bytes: Buffer;
  ext: string;
  mime: string;
  width: number;
  height: number;
  durationSeconds?: number;
};

export type MediaProvider = {
  id: string;
  mode: "demo" | "live";
  generate(input: GenerateInput): Promise<GenerateOutput>;
};
