import { resolveComposio } from "./credentials";

export function publishingMode(): "demo" | "live" {
  return resolveComposio() ? "live" : "demo";
}

export function appUrl() {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

export function publicMediaUrl(id: string) {
  const base = process.env.MEDIA_PUBLIC_BASE_URL?.replace(/\/$/, "");
  if (!base) return null;
  return `${base}/api/media/${id}`;
}
