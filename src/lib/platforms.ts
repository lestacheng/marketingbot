import type { Kind } from "./creative";

export const PLATFORM_IDS = [
  "instagram",
  "facebook",
  "tiktok",
  "linkedin",
  "x",
  "threads",
  "youtube",
] as const;

export type PlatformId = (typeof PLATFORM_IDS)[number];

export type PlatformInfo = {
  id: PlatformId;
  label: string;
  short: string;
  toolkit: string;
  authEnv: string;
  accountEnv: string;
  kinds: readonly Kind[];
  captionLimit: number;
  blurb: string;
  swatch: string;
};

export const PLATFORMS: PlatformInfo[] = [
  {
    id: "instagram",
    label: "Instagram",
    short: "IG",
    toolkit: "instagram",
    authEnv: "COMPOSIO_AUTH_CONFIG_INSTAGRAM",
    accountEnv: "COMPOSIO_ACCOUNT_ID_INSTAGRAM",
    kinds: ["image", "video"],
    captionLimit: 2200,
    blurb: "Business or Creator account",
    swatch: "linear-gradient(135deg,#f9ce34,#ee2a7b 55%,#6228d7)",
  },
  {
    id: "facebook",
    label: "Facebook",
    short: "FB",
    toolkit: "facebook",
    authEnv: "COMPOSIO_AUTH_CONFIG_FACEBOOK",
    accountEnv: "COMPOSIO_ACCOUNT_ID_FACEBOOK",
    kinds: ["image", "video"],
    captionLimit: 5000,
    blurb: "Posts to a Page",
    swatch: "#1877f2",
  },
  {
    id: "tiktok",
    label: "TikTok",
    short: "TT",
    toolkit: "tiktok",
    authEnv: "COMPOSIO_AUTH_CONFIG_TIKTOK",
    accountEnv: "COMPOSIO_ACCOUNT_ID_TIKTOK",
    kinds: ["image", "video"],
    captionLimit: 2200,
    blurb: "Your own TikTok app",
    swatch: "#111111",
  },
  {
    id: "linkedin",
    label: "LinkedIn",
    short: "in",
    toolkit: "linkedin",
    authEnv: "COMPOSIO_AUTH_CONFIG_LINKEDIN",
    accountEnv: "COMPOSIO_ACCOUNT_ID_LINKEDIN",
    kinds: ["image", "video"],
    captionLimit: 3000,
    blurb: "Member posts",
    swatch: "#0a66c2",
  },
  {
    id: "x",
    label: "X",
    short: "X",
    toolkit: "twitter",
    authEnv: "COMPOSIO_AUTH_CONFIG_TWITTER",
    accountEnv: "COMPOSIO_ACCOUNT_ID_TWITTER",
    kinds: ["image", "video"],
    captionLimit: 280,
    blurb: "Posts on X",
    swatch: "#111111",
  },
  {
    id: "threads",
    label: "Threads",
    short: "Th",
    toolkit: "threads",
    authEnv: "COMPOSIO_AUTH_CONFIG_THREADS",
    accountEnv: "COMPOSIO_ACCOUNT_ID_THREADS",
    kinds: ["image", "video"],
    captionLimit: 500,
    blurb: "Your own Threads app",
    swatch: "#111111",
  },
  {
    id: "youtube",
    label: "YouTube",
    short: "YT",
    toolkit: "youtube",
    authEnv: "COMPOSIO_AUTH_CONFIG_YOUTUBE",
    accountEnv: "COMPOSIO_ACCOUNT_ID_YOUTUBE",
    kinds: ["video"],
    captionLimit: 5000,
    blurb: "Channel uploads",
    swatch: "#ff0033",
  },
];

export function isPlatform(value: string): value is PlatformId {
  return (PLATFORM_IDS as readonly string[]).includes(value);
}

export function platformById(id: PlatformId) {
  const found = PLATFORMS.find((item) => item.id === id);
  if (!found) throw new Error(`Unknown platform ${id}`);
  return found;
}

export function platformSupports(id: PlatformId, kind: Kind) {
  return platformById(id).kinds.includes(kind);
}

export function captionLimit(ids: PlatformId[]) {
  if (!ids.length) return 2200;
  return Math.min(...ids.map((id) => platformById(id).captionLimit));
}
