/**
 * What is typed in the real-text part of the daily session: phrases and
 * sentences made only of keys the learner knows. Pure: the dice are passed in.
 *
 * This module carries the sentence bank, so the page loads it only when the
 * part begins.
 */
import { STAGE_PHRASES, type StagePhrases } from "@/content/phrases";
import { SENTENCES } from "@/content/sentences";
import type { Rng } from "@/engine/rng";
import type { Token, WordSource } from "@/engine/types";

/** A sentence that had to be changed for the learner's keys must have this many words to be worth typing. */
export const MIN_SENTENCE_WORDS = 4;

const CAPITALS: readonly string[] = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];

/** The furthest phrase stage whose keys the learner all knows; null before the first one. */
export function stageFor(allowed: readonly string[]): StagePhrases | null {
  const has = new Set(allowed);
  let found: StagePhrases | null = null;
  for (const stage of STAGE_PHRASES) {
    if ([...stage.keys].every((ch) => has.has(ch))) found = stage;
  }
  return found;
}

/** A mark, as opposed to a letter or a digit: a full stop, a comma, a quotation mark. */
const MARK = /[^\p{L}\p{N}]/u;

/**
 * The word without the marks at its two ends that the learner has not met:
 * "daffodils." becomes "daffodils" for someone who does not know the full
 * stop. A mark inside a word ("zebra's") stays where it is.
 */
function trimUnknownMarks(word: string, has: ReadonlySet<string>): string {
  const chars = [...word];
  const unknownMark = (ch: string) => MARK.test(ch) && !has.has(ch);
  let from = 0;
  let to = chars.length;
  while (from < to && unknownMark(chars[from])) from++;
  while (to > from && unknownMark(chars[to - 1])) to--;
  return chars.slice(from, to).join("");
}

/**
 * The lines of the real-text part.
 * - `phrases`: the phrases written for the learner's stage of the alphabet.
 * - `sentences`: whole sentences in known characters. Until every capital is
 *   known they are typed in lower case. A mark the learner has not met is
 *   taken off the end of its word, and the word stays. A sentence that still
 *   holds a word they cannot type (a mark inside it, as in "zebra's") is left
 *   out, so no sentence is shown with a word missing.
 */
export function textLines(source: "phrases" | "sentences", allowed: readonly string[]): string[] {
  if (source === "phrases") return [...(stageFor(allowed)?.phrases ?? [])];
  const has = new Set(allowed);
  const lowercase = !CAPITALS.every((ch) => has.has(ch));
  const out: string[] = [];
  for (const sentence of SENTENCES) {
    const words = (lowercase ? sentence.toLowerCase() : sentence)
      .split(/\s+/)
      .map((word) => trimUnknownMarks(word, has))
      .filter((word) => word.length > 0);
    // Whole or not at all: a word that still cannot be typed takes its sentence with it.
    if (!words.every((word) => [...word].every((ch) => has.has(ch)))) continue;
    const line = words.join(" ");
    if (line === sentence || words.length >= MIN_SENTENCE_WORDS) out.push(line);
  }
  return out;
}

/**
 * An endless stream of the words of `lines`: every line once, in shuffled
 * order, then all of them again in a new order. Exhausted at once when there
 * are no lines. The words do not depend on how many are asked for at a time.
 */
export function linesSource(lines: readonly string[], rng: Rng): WordSource {
  const usable = lines.map((line) => line.split(/\s+/).filter((w) => w.length > 0)).filter((words) => words.length > 0);
  let queue: string[] = [];
  let lastLine: string[] | null = null;

  const refill = () => {
    const round = rng.shuffle(usable);
    // A new round must not open with the line the last one closed on.
    if (round.length > 1 && round[0] === lastLine) [round[0], round[1]] = [round[1], round[0]];
    lastLine = round[round.length - 1];
    queue = round.flat();
  };

  return {
    next(count: number): Token[] {
      const out: Token[] = [];
      if (usable.length === 0) return out;
      while (out.length < count) {
        if (queue.length === 0) refill();
        out.push({ text: queue.shift() as string, sep: " " });
      }
      return out;
    },
  };
}
