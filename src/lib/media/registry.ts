import { demoProvider } from "./demo";
import { higgsfieldCredentials } from "./providers/higgsfield";
import type { MediaProvider } from "./types";

const providers: Record<string, () => Promise<MediaProvider>> = {
  demo: async () => demoProvider,
  higgsfield: async () => (await import("./providers/higgsfield")).higgsfieldProvider,
  example: async () => (await import("./providers/example")).exampleProvider,
};

/**
 * MEDIA_PROVIDER picks the generator. When it is not set, Lumen uses
 * Higgsfield as soon as its API key is in .env.local, and demo otherwise.
 */
export async function getMediaProvider(): Promise<MediaProvider> {
  const requested = (process.env.MEDIA_PROVIDER || "").trim().toLowerCase();
  const id = requested || (higgsfieldCredentials() ? "higgsfield" : "demo");
  const load = providers[id];
  if (!load) {
    throw new Error(
      `Unknown MEDIA_PROVIDER "${id}". Register it in src/lib/media/registry.ts. Available: ${Object.keys(providers).join(", ")}.`,
    );
  }
  return load();
}
