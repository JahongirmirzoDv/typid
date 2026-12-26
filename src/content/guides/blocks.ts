/** Short builders that keep the guide files readable. */
import type { GuideBlock } from "./types";

/** A paragraph. */
export function p(text: string): GuideBlock {
  return { type: "p", text };
}

/** A bulleted list. */
export function list(...items: string[]): GuideBlock {
  return { type: "list", items };
}

/** Numbered steps, done in order. */
export function steps(...items: string[]): GuideBlock {
  return { type: "list", items, ordered: true };
}

/** A short piece of advice set apart from the text. */
export function tip(text: string): GuideBlock {
  return { type: "tip", text };
}
