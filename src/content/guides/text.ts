/** Pure helpers for guide text: counting words, reading time and link targets. */
import type { Guide, GuideBlock } from "./types";

/** Reading speed used for the "minutes" shown on a guide. */
const WORDS_PER_MINUTE = 200;

/** The text without the backticks that mark keys. */
export function plainText(text: string): string {
  return text.replaceAll("`", "");
}

/** Words in a piece of text. A word has at least one letter or digit, so a lone "/" or "=" is not one. */
export function countWords(text: string): number {
  return plainText(text)
    .split(/\s+/)
    .filter((piece) => /[\p{L}\p{N}]/u.test(piece)).length;
}

/** Every piece of text in a block. */
export function blockTexts(block: GuideBlock): string[] {
  return block.type === "list" ? block.items : [block.text];
}

/** Words in the body of a guide: its headings, paragraphs, list items and tips. */
export function guideWordCount(guide: Guide): number {
  let words = 0;
  for (const section of guide.sections) {
    words += countWords(section.heading);
    for (const block of section.blocks) for (const text of blockTexts(block)) words += countWords(text);
  }
  return words;
}

/** Minutes to read this many words, to the nearest minute and never less than one. */
export function readingMinutes(words: number): number {
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

/** The link target for a section heading: "Why accuracy comes first" -> "why-accuracy-comes-first". */
export function sectionId(heading: string): string {
  return plainText(heading)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/[\s-]+/g, "-");
}
