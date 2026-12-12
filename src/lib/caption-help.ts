/**
 * Caption help for the Schedule sheet.
 *
 * Uses style options (language, tone, length, brand voice). When no AI assistant
 * is connected, captions are written on this device. Chinese captions are real
 * Chinese when language is zh.
 */

import type { CaptionLanguage, CaptionLength, CaptionStylePrefs, CaptionTone } from "./caption-style";
import { DEFAULT_CAPTION_STYLE } from "./caption-style";
import { chineseLead, englishToChinese } from "./zh-prompt";

export type CaptionHelpInput = {
  action: "write" | "improve";
  prompt: string;
  caption?: string;
  style?: string;
  kind?: "image" | "video";
  captionStyle?: Partial<CaptionStylePrefs>;
};

export type CaptionHelpResult = {
  caption: string;
  hashtags: string[];
  source: "local" | "ai";
  note?: string;
};

const STOP = new Set(
  "a an the and or but with without from into onto over under for to of in on at by as is are was were be been being this that these those it its your our their my me we you they he she them who what when where why how just very more most some any all also not no yes if then than so too can could should would will may might do does did done make made get got go going come came take took using use used via per each every about around across after before between during against among through toward towards".split(
    " ",
  ),
);

function words(text: string) {
  return text
    .toLowerCase()
    .replace(/[#@]/g, " ")
    .split(/[^a-z0-9\u00c0-\u024f\u4e00-\u9fff]+/i)
    .map((w) => w.trim())
    .filter((w) => w.length > 1 && !STOP.has(w) && !/^\d+$/.test(w));
}

function uniq(items: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function titleCase(word: string) {
  return word ? word[0]!.toUpperCase() + word.slice(1) : word;
}

function sentenceCase(text: string) {
  const trimmed = text.trim().replace(/\s+/g, " ");
  if (!trimmed) return "";
  return trimmed[0]!.toUpperCase() + trimmed.slice(1);
}

function stripHashtags(text: string) {
  return text
    .replace(/(^|\s)#[\p{L}\p{N}_]+/gu, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function existingHashtags(text: string) {
  return [...text.matchAll(/#([\p{L}\p{N}_]+)/gu)].map((m) => m[1]!);
}

const STYLE_TAGS: Record<string, string[]> = {
  clean: ["minimal", "everyday"],
  bold: ["bold", "statement"],
  soft: ["softlight", "mood"],
  cinematic: ["cinematic", "filmstill"],
  playful: ["playful", "color"],
  editorial: ["editorial", "lookbook"],
};

const KIND_TAGS = {
  image: ["photo", "visual"],
  video: ["reel", "motion"],
};

function suggestHashtags(prompt: string, style?: string, kind?: "image" | "video", extra: string[] = [], language: CaptionLanguage = "en") {
  const keys = words(prompt)
    .slice(0, 6)
    .map((w) => w.replace(/[^a-z0-9\u4e00-\u9fff]/gi, ""))
    .filter(Boolean);
  const styleKey = (style || "").toLowerCase();
  const styleTags = STYLE_TAGS[styleKey] ?? [];
  const kindTags = kind ? KIND_TAGS[kind] : [];
  const localeTags = language === "zh" ? ["日常", "生活感"] : [];
  const contentTags =
    language === "zh"
      ? words(prompt)
          .slice(0, 6)
          .filter((w) => /[\u4e00-\u9fff]/.test(w))
          .slice(0, 4)
      : keys;
  const base = [...contentTags, ...styleTags, ...kindTags, ...localeTags, ...extra, "madewithlumen"];
  return uniq(base)
    .slice(0, 8)
    .map((tag) => tag.replace(/^#+/, "").toLowerCase())
    .filter((tag) => tag.length > 1);
}

function prefsOf(input: CaptionHelpInput): CaptionStylePrefs {
  return {
    ...DEFAULT_CAPTION_STYLE,
    ...(input.captionStyle ?? {}),
  };
}

const EN_TONE: Record<CaptionTone, { short: string; mid: string; long: string }> = {
  warm: {
    short: "A quiet moment from the studio.",
    mid: "Saved for the feed.",
    long: "A little pause in the day — kept soft and close.",
  },
  professional: {
    short: "From the latest studio set.",
    mid: "Clean lines, ready for the feed.",
    long: "A clear look from the studio — made for the feed and the brand story.",
  },
  playful: {
    short: "A bright little find.",
    mid: "Colour, charm, and a wink for the feed.",
    long: "A playful frame with a bit of spark — made to stop the scroll.",
  },
  minimal: {
    short: "Simple. Enough.",
    mid: "Less noise. More of the thing itself.",
    long: "Stripped back to the essentials — quiet, clear, and still.",
  },
};

const ZH_TONE: Record<CaptionTone, { short: string; mid: string; long: string }> = {
  warm: {
    short: "工作室留下的片刻。",
    mid: "留给今天的片刻。",
    long: "慢慢看，留给今天的片刻，轻轻放在心上。",
  },
  professional: {
    short: "工作室最新一帧。",
    mid: "干净利落，适合品牌动态。",
    long: "工作室最新呈现，线条清楚，适合品牌与日常发布。",
  },
  playful: {
    short: "一点点俏皮。",
    mid: "色彩与趣味，顺手停一下。",
    long: "带一点俏皮与颜色，想让你在滑动时多停一秒。",
  },
  minimal: {
    short: "刚好就好。",
    mid: "少一点打扰，多一点本身。",
    long: "去掉多余，只留下清楚的部分。",
  },
};

function trimToLength(text: string, length: CaptionLength, language: CaptionLanguage) {
  const max = length === "short" ? (language === "zh" ? 40 : 90) : length === "medium" ? (language === "zh" ? 90 : 180) : language === "zh" ? 160 : 280;
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const at = Math.max(cut.lastIndexOf(language === "zh" ? "。" : ". "), cut.lastIndexOf("，"), cut.lastIndexOf(", "), cut.lastIndexOf(" "));
  return (at > max * 0.4 ? cut.slice(0, at) : cut).trim().replace(/[,:;，、]+$/, "") + (language === "zh" ? "…" : "...");
}

function withBrand(body: string, brandVoice: string, language: CaptionLanguage) {
  const voice = brandVoice.trim();
  if (!voice) return body;
  if (language === "zh") {
    if (body.includes(voice)) return body;
    let spoken = voice;
    if (!/[\u4e00-\u9fff]/.test(voice)) {
      const zh = englishToChinese(voice);
      // Keep the user's brand words only when they can be said in Chinese.
      // Otherwise skip them rather than dropping English into a Chinese caption.
      if (!zh) return body;
      spoken = zh;
    }
    if (body.includes(spoken)) return body;
    return body + (body.endsWith("。") || body.endsWith("…") ? "" : "。") + spoken.replace(/[。．.]*$/, "") + "。";
  }
  if (body.toLowerCase().includes(voice.toLowerCase())) return body;
  return body + (body.endsWith(".") ? " " : ". ") + sentenceCase(voice.replace(/[.!?]*$/, "")) + ".";
}

function writeFromPrompt(prompt: string, style: string | undefined, kind: "image" | "video" | undefined, prefs: CaptionStylePrefs) {
  const cleanPrompt = stripHashtags(prompt).replace(/[.!?。！？]+$/g, "").trim();
  const toneLine = (prefs.language === "zh" ? ZH_TONE : EN_TONE)[prefs.tone];

  if (prefs.language === "zh") {
    const hasHan = /[\u4e00-\u9fff]/.test(cleanPrompt);
    let lead: string;
    if (!cleanPrompt) lead = "工作室新作品";
    else if (hasHan) lead = cleanPrompt;
    else lead = chineseLead(cleanPrompt);
    const parts: string[] = [lead.endsWith("。") ? lead : lead + "。"];
    if (prefs.length !== "short") parts.push(toneLine.mid);
    if (prefs.length === "long") parts.push(kind === "video" ? "一段值得停下的短片。" : toneLine.long);
    if (prefs.length === "short" && !cleanPrompt) parts[0] = toneLine.short;
    return withBrand(trimToLength(parts.join(""), prefs.length, "zh"), prefs.brandVoice, "zh");
  }

  const clean = sentenceCase(cleanPrompt);
  if (!clean) {
    return withBrand(trimToLength(toneLine.short, prefs.length, "en"), prefs.brandVoice, "en");
  }
  const parts = [clean.endsWith(".") ? clean : clean + "."];
  if (prefs.length !== "short") {
    if (kind === "video") parts.push("A short clip worth a pause.");
    else parts.push(toneLine.mid);
  }
  if (prefs.length === "long") parts.push(toneLine.long);
  if (style && style !== "clean" && prefs.length !== "short" && prefs.tone !== "minimal") {
    parts.push(titleCase(style) + " mood.");
  }
  return withBrand(trimToLength(parts.join(" "), prefs.length, "en"), prefs.brandVoice, "en");
}

function improveCaption(caption: string, prompt: string, prefs: CaptionStylePrefs) {
  let body = stripHashtags(caption);
  if (!body || body.length < 4) body = stripHashtags(prompt);

  if (prefs.language === "zh") {
    body = body.trim() || "工作室新作品";
    // An English caption should become Chinese when Chinese is selected.
    if (!/[\u4e00-\u9fff]/.test(body)) {
      const zh = englishToChinese(body);
      body = zh || chineseLead(prompt || body);
    }
    if (!/[。！？…]$/.test(body)) body += "。";
    const tone = ZH_TONE[prefs.tone];
    if (prefs.length === "long" && body.length < 40) body += tone.long;
    else if (prefs.length === "medium" && body.length < 24) body += tone.mid;
    return withBrand(trimToLength(body, prefs.length, "zh"), prefs.brandVoice, "zh");
  }

  body = sentenceCase(body.replace(/[.!?]*$/g, ""));
  if (!body) body = "A new post from the studio";
  if (!/[.!?]$/.test(body) && !body.endsWith("...")) body += ".";
  const tone = EN_TONE[prefs.tone];
  if (prefs.length === "long" && body.length < 100) body = body + " " + tone.long;
  else if (prefs.length === "short") body = trimToLength(body, "short", "en");
  body = body.replace(/([.!?]){2,}/g, "$1").replace(/\s+/g, " ").trim();
  return withBrand(trimToLength(body, prefs.length, "en"), prefs.brandVoice, "en");
}

export function helpCaptionLocal(input: CaptionHelpInput): CaptionHelpResult {
  const prompt = (input.prompt || "").trim();
  const caption = (input.caption || "").trim();
  const style = input.style?.trim();
  const kind = input.kind;
  const prefs = prefsOf(input);
  const priorTags = existingHashtags(caption);
  const nextCaption =
    input.action === "improve"
      ? improveCaption(caption || prompt, prompt, prefs)
      : writeFromPrompt(prompt || caption, style, kind, prefs);
  const hashtags = suggestHashtags(prompt || nextCaption, style, kind, priorTags, prefs.language);
  return {
    caption: nextCaption,
    hashtags,
    source: "local",
    note:
      prefs.language === "zh"
        ? "在本机写好。到设置 → 连接里接上 AI 助手后，可用真实 AI 写文案。"
        : "Written on this device. Connect an AI assistant in Settings, under Connections, for AI-written captions.",
  };
}

export function applyHashtag(caption: string, tag: string) {
  const clean = tag.replace(/^#+/, "").trim();
  if (!clean) return caption;
  const token = "#" + clean;
  const lower = caption.toLowerCase();
  const needle = token.toLowerCase();
  if (lower.split(/\s+/).includes(needle)) return caption;
  const trimmed = caption.trimEnd();
  if (!trimmed) return token;
  return trimmed + (trimmed.includes("#") ? " " : "\n\n") + token;
}
