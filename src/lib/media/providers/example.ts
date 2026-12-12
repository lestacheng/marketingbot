import type { MediaProvider } from "../types";

/**
 * Template for a real generator. Register it in ../registry.ts
 * (it is already registered as "example") and set MEDIA_PROVIDER=example.
 *
 * Replace generate() with a call to your vendor. Return the image or
 * video bytes. Use jpg, png, webp, mp4, mov, or webm so the Composio
 * publisher can hand the file to Instagram, TikTok, YouTube, and the rest.
 * Set MEDIA_PUBLIC_BASE_URL to a public origin when a network has to
 * fetch the file itself.
 */
export const exampleProvider: MediaProvider = {
  id: "example",
  mode: "live",
  async generate() {
    throw new Error(
      "The example media provider is a template. Implement generate() in src/lib/media/providers/example.ts, or set MEDIA_PROVIDER=demo.",
    );
  },
};
