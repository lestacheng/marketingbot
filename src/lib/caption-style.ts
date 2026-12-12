/**
 * Caption style preferences used by Write / Improve in the schedule sheet.
 * Saved in studio settings so they survive reload.
 */

export type CaptionLanguage = "en" | "zh";
export type CaptionTone = "warm" | "professional" | "playful" | "minimal";
export type CaptionLength = "short" | "medium" | "long";

export type CaptionStylePrefs = {
  language: CaptionLanguage;
  tone: CaptionTone;
  length: CaptionLength;
  /** Free-text brand voice the captions should follow. */
  brandVoice: string;
};

export const DEFAULT_CAPTION_STYLE: CaptionStylePrefs = {
  language: "en",
  tone: "warm",
  length: "medium",
  brandVoice: "",
};

export function sanitizeCaptionStyle(raw: unknown): CaptionStylePrefs {
  const body = (raw && typeof raw === "object" ? raw : {}) as Partial<CaptionStylePrefs>;
  const language: CaptionLanguage = body.language === "zh" ? "zh" : "en";
  const tone: CaptionTone =
    body.tone === "professional" || body.tone === "playful" || body.tone === "minimal" || body.tone === "warm"
      ? body.tone
      : "warm";
  const length: CaptionLength =
    body.length === "short" || body.length === "medium" || body.length === "long" ? body.length : "medium";
  const brandVoice = typeof body.brandVoice === "string" ? body.brandVoice.trim().slice(0, 400) : "";
  return { language, tone, length, brandVoice };
}
