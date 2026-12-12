import path from "node:path";

export const dataDir = path.join(process.cwd(), "data");
export const mediaDir = path.join(dataDir, "media");
export const dbPath = path.join(dataDir, "lumen.db");

export function mediaFile(id: string, ext: string) {
  return path.join(mediaDir, `${id}.${ext}`);
}
