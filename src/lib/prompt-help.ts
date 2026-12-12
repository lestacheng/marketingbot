/**
 * Improves an image or video generation prompt before Generate.
 * Does not create media and does not call Higgsfield.
 */

import { savedAi } from "./ai/store";
import { chat, providerLabel } from "./ai/providers";

export type PromptHelpInput = {
  prompt: string;
  kind?: "image" | "video";
  style?: string;
  aspectRatio?: string;
};

export type PromptHelpResult = {
  prompt: string;
  source: "local" | "ai";
  note?: string;
};

function polishLocal(input: PromptHelpInput): PromptHelpResult {
  let text = (input.prompt || "").trim().replace(/\s+/g, " ");
  if (!text) {
    return {
      prompt: "",
      source: "local",
      note: "Write a short description first, then tap Improve prompt.",
    };
  }
  // Light cleanup: sentence case, drop trailing junk, add useful photo/video cues.
  text = text[0]!.toUpperCase() + text.slice(1);
  text = text.replace(/[.!?]+$/g, "").trim();
  const bits: string[] = [text];
  const lower = text.toLowerCase();
  if (input.kind === "video") {
    if (!/\b(camera|pan|tilt|dolly|slow.?motion|handheld|tracking|clip|motion)\b/i.test(lower)) {
      bits.push("gentle camera move, natural motion");
    }
    if (!/\b(lighting|light|sun|lamp|glow)\b/i.test(lower)) bits.push("soft natural lighting");
  } else {
    if (!/\b(lighting|light|sun|lamp|glow|bokeh)\b/i.test(lower)) bits.push("soft natural lighting");
    if (!/\b(detail|texture|shallow|depth|bokeh|sharp)\b/i.test(lower)) bits.push("crisp detail");
  }
  if (input.style && input.style !== "clean" && !lower.includes(input.style.toLowerCase())) {
    bits.push(input.style + " look");
  }
  if (input.aspectRatio && !lower.includes(input.aspectRatio)) {
    // Aspect is chosen in the UI; no need to force it into the prompt text.
  }
  const next = bits.join(", ") + ".";
  return {
    prompt: next,
    source: "local",
    note: "Improved on this device. Connect an AI assistant in Settings for a richer rewrite.",
  };
}

const SYSTEM = [
  "You improve prompts for AI image and video generators (like Higgsfield).",
  "Return only the improved prompt text — no quotes, no markdown, no explanation.",
  "Keep the user's meaning and language. Make it clearer, more visual, and specific.",
  "For video, mention motion and camera when helpful. For images, mention light and detail when helpful.",
  "Do not invent brands, people, or logos the user did not mention.",
  "Keep it under 400 characters.",
].join(" ");

export async function helpPrompt(input: PromptHelpInput): Promise<PromptHelpResult> {
  const local = () => polishLocal(input);
  if (!(input.prompt || "").trim()) return local();
  const ai = savedAi();
  if (!ai) return local();
  const name = providerLabel(ai.provider);
  try {
    const user = [
      "Improve this " + (input.kind === "video" ? "video" : "image") + " generation prompt.",
      input.style ? "Preferred visual style: " + input.style : "",
      input.aspectRatio ? "Aspect ratio (already set in the UI): " + input.aspectRatio : "",
      "Prompt:",
      input.prompt.trim(),
    ]
      .filter(Boolean)
      .join("\n");
    const reply = await chat({ provider: ai.provider, apiKey: ai.apiKey, baseUrl: ai.baseUrl }, ai.model, {
      system: SYSTEM,
      user,
    });
    const next = reply.replace(/^["'\s]+|["'\s]+$/g, "").trim();
    if (next.length < 3) throw new Error("empty prompt");
    return {
      prompt: next.slice(0, 800),
      source: "ai",
      note: "Improved by " + name + " (" + ai.model + "). Nothing was generated yet.",
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message.replace(/\.$/, "") : "";
    const result = local();
    return {
      ...result,
      note:
        "The AI assistant could not improve this prompt" +
        (reason ? " (" + reason + ")" : "") +
        ". Lumen improved it on this device instead.",
    };
  }
}
