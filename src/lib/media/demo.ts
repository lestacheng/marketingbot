import { aspectSize } from "../creative";
import { renderArtwork } from "./artwork";
import type { MediaProvider } from "./types";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const demoProvider: MediaProvider = {
  id: "demo",
  mode: "demo",
  async generate(input) {
    await sleep(750);
    const size = aspectSize(input.aspectRatio);
    const duration =
      input.kind === "video" ? 6 + (input.prompt.length % 7) : undefined;
    const svg = renderArtwork({
      seed: `${input.prompt}|${input.style}|${input.preset}|${input.kind}|${Date.now()}`,
      style: input.style,
      preset: input.preset,
      kind: input.kind,
      width: size.width,
      height: size.height,
    });
    return {
      bytes: Buffer.from(svg),
      ext: "svg",
      mime: "image/svg+xml",
      width: size.width,
      height: size.height,
      durationSeconds: duration,
    };
  },
};
