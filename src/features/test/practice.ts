/**
 * Builds the "Practise these words" run from the words a test showed to be
 * slow or wrong.
 */
import type { Rng } from "@/engine/rng";

/** The most different words one practice run holds, so it stays a short drill. */
export const MAX_PRACTICE_WORDS = 25;

/** The words to practise: missed ones first, then slow ones, each once, up to the limit. */
export function wordsToPractise(missed: readonly string[], slow: readonly string[]): string[] {
  return [...new Set([...missed, ...slow])].slice(0, MAX_PRACTICE_WORDS);
}

/**
 * Every word to practise `repeats` times (default three), shuffled. The list is
 * built as `repeats` shuffled rounds, so the copies of a word are spread out
 * and the same word never comes twice in a row when there is more than one.
 */
export function practiceWords(missed: readonly string[], slow: readonly string[], rng: Rng, repeats = 3): string[] {
  const words = wordsToPractise(missed, slow);
  const out: string[] = [];
  for (let round = 0; round < repeats; round++) {
    const next = rng.shuffle(words);
    // A round that opens with the word the last one closed on would repeat it: move it back.
    if (next.length > 1 && next[0] === out[out.length - 1]) {
      [next[0], next[1]] = [next[1], next[0]];
    }
    out.push(...next);
  }
  return out;
}

/** The practice words as one line of text, ready for a custom run. */
export function practiceText(missed: readonly string[], slow: readonly string[], rng: Rng, repeats = 3): string {
  return practiceWords(missed, slow, rng, repeats).join(" ");
}
