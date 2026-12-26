/**
 * Which characters a game may ask for. A learner who is still on the letter
 * stages of the course plays with the keys taught so far, so the games work
 * from the very first lessons; everyone else gets the whole alphabet, plus
 * whatever capitals, digits and symbols they were taught.
 */
import { PRINTABLE } from "@/content/types";
import { wordsOf } from "./models/shared";

export interface Allowed {
  /** Lower-case letters, a to z. */
  letters: string[];
  /** Capital letters, in the order they were taught. */
  capitals: string[];
  /** Digits, in the order they were taught. */
  digits: string[];
  /** Punctuation and symbols, in the order they were taught. */
  symbols: string[];
  /** True while the learner does not know all 26 letters: games keep strictly to these keys. */
  learning: boolean;
}

const isLower = (ch: string): boolean => ch >= "a" && ch <= "z";
const isUpper = (ch: string): boolean => ch >= "A" && ch <= "Z";
const isDigit = (ch: string): boolean => ch >= "0" && ch <= "9";

const ALL = [...PRINTABLE];
const LETTER_COUNT = ALL.filter(isLower).length;

/** Every printable character: what someone who is not following the course plays with. */
export const EVERYTHING: Allowed = {
  letters: ALL.filter(isLower),
  capitals: ALL.filter(isUpper),
  digits: ALL.filter(isDigit).sort(),
  symbols: ALL.filter((ch) => !isLower(ch) && !isUpper(ch) && !isDigit(ch)),
  learning: false,
};

/**
 * The characters for a learner who was taught `taught` (the course's known
 * keys; Space may be among them and is ignored).
 *
 * - Nothing known, or no letter taught yet: everything. The learner is not
 *   following the letter lessons, so there is nothing to keep to.
 * - Some letters taught: exactly the taught keys.
 * - All 26 letters taught: every letter, plus the capitals, digits and
 *   symbols taught so far.
 */
export function allowedFrom(taught: readonly string[] | null | undefined): Allowed {
  if (!taught) return EVERYTHING;
  const seen = new Set<string>();
  const letters: string[] = [];
  const capitals: string[] = [];
  const digits: string[] = [];
  const symbols: string[] = [];
  for (const ch of taught) {
    if (ch.length !== 1 || seen.has(ch) || !PRINTABLE.includes(ch)) continue;
    seen.add(ch);
    if (isLower(ch)) letters.push(ch);
    else if (isUpper(ch)) capitals.push(ch);
    else if (isDigit(ch)) digits.push(ch);
    else symbols.push(ch);
  }
  if (letters.length === 0) return EVERYTHING;
  return { letters: letters.sort(), capitals, digits, symbols, learning: letters.length < LETTER_COUNT };
}

/** The words of `pool` that can be spelled with the allowed letters, at least `minLength` long. */
export function wordsFor(pool: readonly string[], letters: readonly string[], minLength = 3): string[] {
  return wordsOf(pool, letters, minLength);
}
