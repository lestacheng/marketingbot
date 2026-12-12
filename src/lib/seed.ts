import fs from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import { aspectSize, type AspectId, type Kind, type PresetId, type StyleId } from "./creative";
import { renderArtwork } from "./media/artwork";
import { mediaFile } from "./paths";
import type { PlatformId } from "./platforms";

type SeedPost = {
  dayOffset: number;
  hour: number;
  minute: number;
  status: "published" | "scheduled";
  platforms: PlatformId[];
  caption: string;
};

type SeedAsset = {
  kind: Kind;
  prompt: string;
  style: StyleId;
  aspect: AspectId;
  preset: PresetId;
  duration?: number;
  createdHoursAgo: number;
  post?: SeedPost;
};

function at(dayOffset: number, hour: number, minute: number) {
  const date = new Date();
  date.setDate(date.getDate() + dayOffset);
  date.setHours(hour, minute, 0, 0);
  return date;
}

function past(dayOffset: number, hour: number, minute: number) {
  const date = at(dayOffset, hour, minute);
  if (date.getTime() > Date.now() - 60_000) date.setDate(date.getDate() - 1);
  return date.toISOString();
}

function future(dayOffset: number, hour: number, minute: number) {
  const date = at(dayOffset, hour, minute);
  if (date.getTime() < Date.now() + 30 * 60_000) date.setDate(date.getDate() + 1);
  return date.toISOString();
}

const assets: SeedAsset[] = [
  {
    kind: "image",
    prompt: "A single magenta tube over a chrome stool, dark studio, hard reflection",
    style: "neon",
    aspect: "1:1",
    preset: "still",
    createdHoursAgo: 1,
  },
  {
    kind: "image",
    prompt: "Close portrait, freckles, straw-hat shadow, summer field behind",
    style: "natural",
    aspect: "4:5",
    preset: "portrait",
    createdHoursAgo: 2,
  },
  {
    kind: "video",
    prompt: "Perfume bottle in a shaft of dusty light, black void, slow push",
    style: "cinematic",
    aspect: "9:16",
    preset: "motion",
    duration: 7,
    createdHoursAgo: 3,
  },
  {
    kind: "video",
    prompt: "Hands centering clay on a wheel, dust in sidelight, quiet room",
    style: "editorial",
    aspect: "16:9",
    preset: "motion",
    duration: 12,
    createdHoursAgo: 5,
  },
  {
    kind: "image",
    prompt: "Matte sand ceramic cup on warm limestone, overhead, soft north light",
    style: "product",
    aspect: "4:5",
    preset: "product",
    createdHoursAgo: 24 * 7,
    post: {
      dayOffset: -7,
      hour: 9,
      minute: 30,
      status: "published",
      platforms: ["instagram", "facebook"],
      caption: "The winter cup. Sand glaze, thick lip, made to cool slowly.",
    },
  },
  {
    kind: "image",
    prompt: "Empty cafe at blue hour, one pendant lamp, rain on the glass",
    style: "cinematic",
    aspect: "16:9",
    preset: "still",
    createdHoursAgo: 24 * 4,
    post: {
      dayOffset: -4,
      hour: 18,
      minute: 0,
      status: "published",
      platforms: ["instagram", "facebook", "linkedin"],
      caption: "Blue hour, before the first pour. We open at eight.",
    },
  },
  {
    kind: "video",
    prompt: "Slow push-in on a pour-over, steam in a shaft of window light",
    style: "cinematic",
    aspect: "9:16",
    preset: "motion",
    duration: 8,
    createdHoursAgo: 26,
    post: {
      dayOffset: -1,
      hour: 8,
      minute: 15,
      status: "published",
      platforms: ["instagram", "threads"],
      caption: "Eight seconds of the morning ritual.",
    },
  },
  {
    kind: "image",
    prompt: "Florist against a plaster wall, linen apron, light from the left",
    style: "editorial",
    aspect: "3:4",
    preset: "portrait",
    createdHoursAgo: 8,
    post: {
      dayOffset: 0,
      hour: 8,
      minute: 0,
      status: "published",
      platforms: ["instagram", "facebook"],
      caption: "In the studio with Mara, arranging the week's branches.",
    },
  },
  {
    kind: "image",
    prompt: "Olive branch on linen, late sun, nothing arranged",
    style: "natural",
    aspect: "1:1",
    preset: "still",
    createdHoursAgo: 20,
    post: {
      dayOffset: 0,
      hour: 17,
      minute: 30,
      status: "scheduled",
      platforms: ["instagram", "facebook", "threads"],
      caption: "From the courtyard tree. Left where it fell.",
    },
  },
  {
    kind: "image",
    prompt: "Black bottle beaded with water on wet dark stone",
    style: "product",
    aspect: "1:1",
    preset: "product",
    createdHoursAgo: 30,
    post: {
      dayOffset: 1,
      hour: 10,
      minute: 0,
      status: "scheduled",
      platforms: ["instagram", "facebook", "linkedin"],
      caption: "Condensation study, for the spring bottle.",
    },
  },
  {
    kind: "video",
    prompt: "Night market neon smeared on wet pavement, handheld",
    style: "neon",
    aspect: "9:16",
    preset: "motion",
    duration: 6,
    createdHoursAgo: 18,
    post: {
      dayOffset: 3,
      hour: 19,
      minute: 0,
      status: "scheduled",
      platforms: ["instagram"],
      caption: "After close. The street keeps the color.",
    },
  },
  {
    kind: "image",
    prompt: "Folded newspaper, black coffee, one hard shadow",
    style: "mono",
    aspect: "4:5",
    preset: "still",
    createdHoursAgo: 40,
    post: {
      dayOffset: 6,
      hour: 9,
      minute: 0,
      status: "scheduled",
      platforms: ["instagram", "threads"],
      caption: "Sunday, in black and white.",
    },
  },
];

const connections: { platform: PlatformId; status: "connected" | "disconnected"; name: string | null; handle: string | null }[] = [
  { platform: "instagram", status: "connected", name: "Lumen Atelier", handle: "@lumen.atelier" },
  { platform: "facebook", status: "connected", name: "Lumen Atelier", handle: "Lumen Atelier" },
  { platform: "linkedin", status: "connected", name: "Lumen Atelier", handle: "Lumen Atelier" },
  { platform: "threads", status: "connected", name: "Lumen Atelier", handle: "@lumen.atelier" },
  { platform: "tiktok", status: "disconnected", name: null, handle: null },
  { platform: "x", status: "disconnected", name: null, handle: null },
  { platform: "youtube", status: "disconnected", name: null, handle: null },
];

export function seedDatabase(db: DatabaseSync) {
  const insertAsset = db.prepare(
    `INSERT INTO assets (
      id, kind, prompt, style, aspect_ratio, preset, width, height,
      duration_seconds, ext, mime, provider, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'svg', 'image/svg+xml', 'demo', ?)`,
  );
  const insertPost = db.prepare(
    `INSERT INTO posts (id, asset_id, caption, scheduled_at, status, created_at, published_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  const insertTarget = db.prepare(
    `INSERT INTO post_targets (id, post_id, platform, status, external_id, published_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const insertConnection = db.prepare(
    `INSERT INTO connections (platform, status, display_name, handle, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
  );

  db.exec("BEGIN");
  try {
    for (const item of assets) {
      const id = crypto.randomUUID();
      const size = aspectSize(item.aspect);
      const svg = renderArtwork({
        seed: item.prompt,
        style: item.style,
        preset: item.preset,
        kind: item.kind,
        width: size.width,
        height: size.height,
      });
      fs.mkdirSync(mediaFile(id, "svg").replace(/[^/]+$/, ""), { recursive: true });
      fs.writeFileSync(mediaFile(id, "svg"), svg);
      const created = new Date(Date.now() - item.createdHoursAgo * 3600_000).toISOString();
      insertAsset.run(
        id,
        item.kind,
        item.prompt,
        item.style,
        item.aspect,
        item.preset,
        size.width,
        size.height,
        item.duration ?? null,
        created,
      );
      if (!item.post) continue;
      const when =
        item.post.status === "published"
          ? past(item.post.dayOffset, item.post.hour, item.post.minute)
          : future(item.post.dayOffset, item.post.hour, item.post.minute);
      const postId = crypto.randomUUID();
      insertPost.run(
        postId,
        id,
        item.post.caption,
        when,
        item.post.status,
        created,
        item.post.status === "published" ? when : null,
      );
      for (const platform of item.post.platforms) {
        insertTarget.run(
          crypto.randomUUID(),
          postId,
          platform,
          item.post.status === "published" ? "published" : "pending",
          item.post.status === "published" ? `demo_${platform}_${postId.slice(0, 8)}` : null,
          item.post.status === "published" ? when : null,
        );
      }
    }
    const now = new Date().toISOString();
    for (const connection of connections) {
      insertConnection.run(connection.platform, connection.status, connection.name, connection.handle, now);
    }
    db.prepare(`INSERT INTO meta (key, value) VALUES ('seed', '1')`).run();
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
