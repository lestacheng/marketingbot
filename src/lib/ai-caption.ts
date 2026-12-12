import { helpCaptionLocal, type CaptionHelpInput, type CaptionHelpResult } from "./caption-help";
import { DEFAULT_CAPTION_STYLE, sanitizeCaptionStyle } from "./caption-style";
import { savedAi } from "./ai/store";
import { chat, providerLabel } from "./ai/providers";

/**
 * Caption help that uses the AI assistant saved in Settings -> Connections.
 * If no AI is connected, or the AI call fails, the on-device writer is used and
 * the note under the caption says so.
 */

const SYSTEM = [
  "You are a social media copywriter for Instagram and Facebook posts.",
  "Follow the language, tone, length and brand voice the user asks for.",
  "If language is Chinese (zh), write the caption in natural Chinese (Traditional Chinese is fine unless the prompt is Simplified).",
  "If language is English (en), write in English.",
  "Keep the caption natural and specific to the image.",
  "Do not invent facts, prices, dates or claims that are not in the description.",
  "Do not put hashtags inside the caption; return them separately.",
  'Reply with JSON only, no markdown, in this shape: {"caption": "...", "hashtags": ["tag1", "tag2"]}.',
  "Give 5 to 10 relevant hashtags, lowercase, without the # sign, no spaces.",
].join(" ");

function buildUser(input: CaptionHelpInput) {
  const prefs = sanitizeCaptionStyle({ ...DEFAULT_CAPTION_STYLE, ...(input.captionStyle ?? {}) });
  const lines: string[] = [];
  lines.push(
    input.action === "improve"
      ? "Task: Improve the current caption. Keep its meaning, make it more engaging and polished, and match the style options."
      : "Task: Write a new caption for this post.",
  );
  lines.push("Language: " + (prefs.language === "zh" ? "Chinese" : "English"));
  lines.push("Tone: " + prefs.tone);
  lines.push("Length: " + prefs.length + (prefs.length === "short" ? " (1 short sentence)" : prefs.length === "long" ? " (2–3 sentences)" : " (about 1–2 sentences)"));
  if (prefs.brandVoice.trim()) lines.push("Brand voice to follow: " + prefs.brandVoice.trim());
  if (input.prompt?.trim()) lines.push("Image description (prompt used to make it): " + input.prompt.trim());
  if (input.caption?.trim()) lines.push("Current caption: " + input.caption.trim());
  if (input.style?.trim()) lines.push("Visual style: " + input.style.trim());
  if (input.kind) lines.push("Media type: " + (input.kind === "video" ? "short video / reel" : "image"));
  return lines.join("\n");
}

const FENCE = new RegExp(String.fromCharCode(96, 96, 96) + "(?:json)?", "gi");

function cleanTags(tags: unknown[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of tags) {
    if (typeof t !== "string") continue;
    const tag = t.replace(/^#+/, "").replace(/\s+/g, "").trim();
    if (tag.length < 2 || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    out.push(tag);
  }
  return out.slice(0, 12);
}

export function parseReply(text: string): { caption: string; hashtags: string[] } | null {
  const cleaned = text.replace(FENCE, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try {
      const obj = JSON.parse(cleaned.slice(start, end + 1)) as { caption?: unknown; hashtags?: unknown };
      const caption = typeof obj.caption === "string" ? obj.caption.trim() : "";
      const tags = Array.isArray(obj.hashtags)
        ? obj.hashtags
        : typeof obj.hashtags === "string"
          ? obj.hashtags.split(/[\s,]+/)
          : [];
      if (caption) return { caption, hashtags: cleanTags(tags) };
    } catch {
      // fall through to plain text
    }
  }
  const plain = cleaned.replace(/^["']|["']$/g, "").trim();
  if (!plain || plain.startsWith("{")) return null;
  const tags = [...plain.matchAll(/#([\p{L}\p{N}_]+)/gu)].map((m) => m[1]!);
  const caption = plain
    .replace(/(^|\s)#[\p{L}\p{N}_]+/gu, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
  return caption ? { caption, hashtags: cleanTags(tags) } : null;
}

export async function helpCaption(input: CaptionHelpInput): Promise<CaptionHelpResult> {
  const ai = savedAi();
  const local = () => helpCaptionLocal(input);
  if (!ai) {
    const result = local();
    return {
      ...result,
      note: result.note,
    };
  }
  const name = providerLabel(ai.provider);
  try {
    const reply = await chat({ provider: ai.provider, apiKey: ai.apiKey, baseUrl: ai.baseUrl }, ai.model, {
      system: SYSTEM,
      user: buildUser(input),
    });
    const parsed = parseReply(reply);
    if (!parsed) throw new Error("it sent back an empty answer");
    return {
      caption: parsed.caption,
      hashtags: parsed.hashtags.length ? parsed.hashtags : local().hashtags,
      source: "ai",
      note: "Written by " + name + " (" + ai.model + ").",
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message.replace(/\.$/, "") : "";
    const result = local();
    return {
      ...result,
      note:
        "The AI assistant could not write this caption" +
        (reason ? " (" + reason + ")" : "") +
        ". Lumen wrote it on this device instead.",
    };
  }
}
