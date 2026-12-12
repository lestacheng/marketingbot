/**
 * Prompt image tags: @{assetId} markers inside the prompt text.
 */

const TAG_SOURCE = "@\\{([0-9a-fA-F-]{36})\\}";
export const TAG_RE = new RegExp(TAG_SOURCE, "g");

export type PromptTag = { assetId: string; index: number; raw: string };

export function extractPromptTags(prompt: string): PromptTag[] {
  const tags: PromptTag[] = [];
  const re = new RegExp(TAG_SOURCE, "g");
  let match: RegExpExecArray | null;
  while ((match = re.exec(prompt)) !== null) {
    tags.push({ assetId: match[1], index: match.index, raw: match[0] });
  }
  return tags;
}

export function uniqueTagIds(prompt: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const tag of extractPromptTags(prompt)) {
    if (seen.has(tag.assetId)) continue;
    seen.add(tag.assetId);
    out.push(tag.assetId);
  }
  return out;
}

export function resolvePromptText(
  prompt: string,
  knownIds: Set<string>,
): { cleanPrompt: string; orderedIds: string[]; missingIds: string[] } {
  const orderedAll = uniqueTagIds(prompt);
  const missingIds = orderedAll.filter((id) => !knownIds.has(id));
  const orderedIds = orderedAll.filter((id) => knownIds.has(id));
  const indexOf = new Map<string, number>();
  orderedIds.forEach((id, i) => indexOf.set(id, i + 1));
  const firstDone = new Set<string>();
  const spaceRe = new RegExp("[ \\t]{2,}", "g");
  const nlRe = new RegExp("\\n{3,}", "g");
  const cleanPrompt = prompt
    .replace(new RegExp(TAG_SOURCE, "g"), (_raw, id: string) => {
      if (!knownIds.has(id)) return "";
      if (firstDone.has(id)) return "";
      firstDone.add(id);
      return "[image " + indexOf.get(id) + "]";
    })
    .replace(spaceRe, " ")
    .replace(nlRe, "\n\n")
    .trim();
  return { cleanPrompt, orderedIds, missingIds };
}

export function insertTagAtCursor(prompt: string, cursor: number, assetId: string): { prompt: string; cursor: number } {
  const tag = "@{" + assetId + "}";
  let start = cursor;
  const end = cursor;
  if (cursor > 0 && prompt[cursor - 1] === "@") {
    start = cursor - 1;
  } else {
    const before = prompt.slice(0, cursor);
    const match = new RegExp("(^|[\\s])@([^\\s{}]*)$").exec(before);
    if (match) start = before.length - match[2].length - 1;
  }
  const next = prompt.slice(0, start) + tag + prompt.slice(end);
  return { prompt: next, cursor: start + tag.length };
}

export function stripTrailingAtQuery(prompt: string, cursor: number): { query: string; atIndex: number } | null {
  const before = prompt.slice(0, cursor);
  const match = new RegExp("(^|[\\s])@([^\\s{}]*)$").exec(before);
  if (!match) return null;
  const atIndex = before.length - match[2].length - 1;
  return { query: match[2], atIndex };
}
