export const KINDS = ["image", "video"] as const;
export type Kind = (typeof KINDS)[number];

export const ASPECTS = [
  { id: "1:1", label: "1:1", width: 1080, height: 1080 },
  { id: "4:5", label: "4:5", width: 1080, height: 1350 },
  { id: "3:4", label: "3:4", width: 1080, height: 1440 },
  { id: "9:16", label: "9:16", width: 1080, height: 1920 },
  { id: "16:9", label: "16:9", width: 1920, height: 1080 },
] as const;
export type AspectId = (typeof ASPECTS)[number]["id"];

export const STYLES = [
  {
    id: "cinematic",
    label: "Cinematic",
    swatch: "linear-gradient(160deg,#141a1e 20%,#c4843c 140%)",
  },
  {
    id: "editorial",
    label: "Editorial",
    swatch: "linear-gradient(160deg,#f4efe6,#1d1d1f 140%)",
  },
  {
    id: "product",
    label: "Product",
    swatch: "linear-gradient(160deg,#f6f4ef,#c4a484)",
  },
  {
    id: "neon",
    label: "Neon",
    swatch: "linear-gradient(135deg,#09090b,#ff2bd6 70%,#3dfff2)",
  },
  {
    id: "natural",
    label: "Natural",
    swatch: "linear-gradient(160deg,#f3e6d2,#8eae86)",
  },
  {
    id: "mono",
    label: "Mono",
    swatch: "linear-gradient(160deg,#f4f4f4,#1d1d1f)",
  },
] as const;
export type StyleId = (typeof STYLES)[number]["id"];

export const PRESETS = [
  { id: "still", label: "Still", hint: "A single frame" },
  { id: "motion", label: "Motion", hint: "A short clip" },
  { id: "portrait", label: "Portrait", hint: "People and light" },
  { id: "product", label: "Product", hint: "Objects on set" },
] as const;
export type PresetId = (typeof PRESETS)[number]["id"];

export function isKind(value: string): value is Kind {
  return (KINDS as readonly string[]).includes(value);
}

export function isAspect(value: string): value is AspectId {
  return ASPECTS.some((item) => item.id === value);
}

export function isStyle(value: string): value is StyleId {
  return STYLES.some((item) => item.id === value);
}

export function isPreset(value: string): value is PresetId {
  return PRESETS.some((item) => item.id === value);
}

export function aspectSize(id: AspectId) {
  return ASPECTS.find((item) => item.id === id) ?? ASPECTS[0];
}
