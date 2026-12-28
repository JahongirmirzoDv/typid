/**
 * What a unit is built from: the characters its learner knows, a source of
 * randomness seeded from the unit's id, and the text it may draw on (word
 * lists, stage phrases, sentences), always cut down to known characters.
 *
 * Only `build.ts` and its helpers import this file: it pulls in the word
 * lists, so it must never reach a client page.
 */
import { handFor } from "@/content/keyboard";
import { STAGE_PHRASES, STAGE_WORDS } from "@/content/phrases";
import { PANGRAMS, PARAGRAPHS, SENTENCES } from "@/content/sentences";
import type { Layout } from "@/content/types";
import words1k from "@/content/words/en-1k.json";
import words5k from "@/content/words/en-5k.json";
import { lessonWords } from "@/engine/generate";
import { createRng, type Rng } from "@/engine/rng";
import { keysTaughtBefore, type UnitMeta } from "./meta";
import { LAYOUT, fits, textLength } from "./teach";
import { CAPITAL_WORDS, KEY_WORDS } from "./texts";

/** Everything a recipe needs to know about the unit it is building. */
export interface Ctx {
  meta: UnitMeta;
  /** The keyboard the unit is written for: US or UK QWERTY. The text to type is the same on both. */
  layout: Layout;
  /** Characters taught by earlier units, in the order they were taught. */
  before: string[];
  /** `before` plus this unit's new keys. */
  known: string[];
  beforeSet: ReadonlySet<string>;
  /** Every character a step of this unit may use (Space and Enter are always allowed). */
  allowed: ReadonlySet<string>;
  /**
   * Randomness for one purpose within the unit. It is seeded from the unit id
   * and the label, so a unit's text never changes between builds and one step
   * can change without disturbing the others.
   */
  rng(label: string): Rng;
}

export function contextFor(meta: UnitMeta, layout: Layout = LAYOUT): Ctx {
  const before = keysTaughtBefore(meta.number);
  const known = [...before, ...meta.newKeys];
  return {
    meta,
    layout,
    before,
    known,
    beforeSet: new Set(before),
    allowed: new Set(known),
    rng: (label) => createRng(`${meta.id}:${label}`),
  };
}

// ------------------------------------------------------------ characters

export const isLower = (ch: string) => /^[a-z]$/.test(ch);
export const isUpper = (ch: string) => /^[A-Z]$/.test(ch);
export const isDigit = (ch: string) => /^[0-9]$/.test(ch);

export const LOWER_LETTERS: readonly string[] = [..."abcdefghijklmnopqrstuvwxyz"];
export const DIGITS: readonly string[] = [..."0123456789"];

/** The lower-case letters each hand types. */
export const LEFT_LETTERS: ReadonlySet<string> = new Set(LOWER_LETTERS.filter((ch) => handFor(LAYOUT, ch) === "left"));
export const RIGHT_LETTERS: ReadonlySet<string> = new Set(LOWER_LETTERS.filter((ch) => handFor(LAYOUT, ch) === "right"));

export const unique = <T>(xs: readonly T[]): T[] => [...new Set(xs)];

/** `count` different items of `pool` in random order (fewer when the pool is smaller). */
export function sample<T>(pool: readonly T[], rng: Rng, count: number): T[] {
  return rng.shuffle(unique(pool)).slice(0, Math.max(0, count));
}

// ----------------------------------------------------------------- words

/** The 1,000 most common words, most common first, without the one-letter ones. */
export const COMMON_WORDS: readonly string[] = (words1k as string[]).filter((w) => w.length >= 2);
/** The 5,000 most common words, for the few drills that need rarer shapes. */
export const MORE_WORDS: readonly string[] = (words5k as string[]).filter((w) => w.length >= 2);

const ALL_STAGE_WORDS: readonly string[] = unique(STAGE_WORDS.flatMap((s) => s.words));
const ALL_STAGE_PHRASES: readonly string[] = unique(STAGE_PHRASES.flatMap((s) => s.phrases));

/**
 * Real words that can be typed with `allowed`. While letters are still
 * missing they come from the hand-picked stage lists (`STAGE_WORDS`); once
 * all 26 are known, from the common-word list.
 */
export function wordsFor(allowed: ReadonlySet<string>): string[] {
  const knowsAlphabet = LOWER_LETTERS.every((ch) => allowed.has(ch));
  return knowsAlphabet ? [...COMMON_WORDS] : stageWords(allowed);
}

/**
 * The hand-picked words of the letter stages that can be typed with
 * `allowed`. Unlike the common-word list, they are rich in every letter, the
 * rare ones included, which is what a lesson on a new letter needs.
 */
export function stageWords(allowed: ReadonlySet<string>): string[] {
  return ALL_STAGE_WORDS.filter((w) => fits(w, allowed));
}

/** The phrases written for the stage that added these two keys ("gh", "c,"), or none. */
export function stagePhrases(added: string): string[] {
  return [...(STAGE_PHRASES.find((s) => s.added === added)?.phrases ?? [])];
}

/** Every stage phrase that can be typed with `allowed`. */
export function phrasesFor(allowed: ReadonlySet<string>): string[] {
  return ALL_STAGE_PHRASES.filter((line) => fits(line, allowed));
}

/** Every sentence of the sentence bank that can be typed with `allowed`. */
export function sentencesFor(allowed: ReadonlySet<string>): string[] {
  return SENTENCES.filter((line) => fits(line, allowed));
}

/** The text of every paragraph that can be typed with `allowed`. */
export function paragraphsFor(allowed: ReadonlySet<string>): string[] {
  return PARAGRAPHS.map((para) => para.text).filter((text) => fits(text, allowed));
}

/**
 * The pangrams, rewritten for a learner who knows only `allowed`: lower case
 * when capitals are not known, with any other unknown character taken out. A
 * closing mark that is not known becomes a full stop when that is.
 */
export function pangramsFor(allowed: ReadonlySet<string>): string[] {
  const capitals = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].every((ch) => allowed.has(ch));
  return PANGRAMS.map((line) => {
    const source = capitals ? line : line.toLowerCase();
    let out = "";
    for (const ch of source) if (ch === " " || allowed.has(ch)) out += ch;
    out = out.replace(/\s+/g, " ").trim();
    const closed = /[.?!]$/.test(line);
    if (closed && !/[.?!]$/.test(out) && allowed.has(".")) out += ".";
    return out;
  });
}

// --------------------------------------------------------------- numbers

/** A whole number from `lo` to `hi`, both included. */
export function between(rng: Rng, lo: number, hi: number): number {
  return lo + rng.int(hi - lo + 1);
}

/**
 * A number of `length` digits drawn from `digits`, with no leading zero. When
 * `must` is given, the number is sure to contain that digit.
 */
export function numberFrom(digits: readonly string[], rng: Rng, length: number, must?: string): string {
  const first = digits.filter((d) => d !== "0");
  const chars: string[] = [];
  for (let i = 0; i < length; i++) chars.push(rng.pick(i === 0 && length > 1 && first.length > 0 ? first : digits));
  if (must !== undefined && !chars.includes(must)) {
    // A zero may not lead, so it goes anywhere but the front of a longer number.
    const places = chars.map((_, i) => i).filter((i) => !(must === "0" && i === 0 && length > 1));
    chars[rng.pick(places)] = must;
  }
  return chars.join("");
}

/** `count` different numbers of 2 to 4 digits, each containing `digit`, made only of `digits`. */
export function numbersWith(digit: string, digits: readonly string[], rng: Rng, count: number): string[] {
  const out = new Set<string>();
  for (let tries = 0; out.size < count && tries < count * 20; tries++) {
    out.add(numberFrom(digits, rng, between(rng, 2, 4), digit));
  }
  return [...out];
}

// --------------------------------------------------------------- warm-up

/** Characters that can simply be hung on a word: "sad;", "sad,", "sad.", "and/or". */
const SIMPLE_MARKS = ";,./";

/** The least a warm-up should hold: about a minute at a beginner's pace. */
const WARM_UP_CHARS = 46;

/**
 * Things to type for a warm-up: words and short groups made of keys from
 * earlier units, leaning towards the keys learned most recently. Empty when
 * too few real words exist yet (the first lessons), which leaves the caller
 * to fall back on plain key groups.
 */
export function warmUpItems(ctx: Ctx, count = 11): string[] {
  const rng = ctx.rng("warmup-items");
  const pool = wordsFor(ctx.beforeSet);
  if (pool.length < 12) return [];

  const recent = ctx.before.slice(-4);
  const digits = ctx.before.filter(isDigit);
  const special: string[] = [];
  for (const key of recent) {
    if (isDigit(key)) special.push(...numbersWith(key, digits, rng, 1));
    else if (isUpper(key)) special.push(...sample(CAPITAL_WORDS[key] ?? [], rng, 1));
    else if (KEY_WORDS[key]) special.push(...sample(KEY_WORDS[key], rng, 1));
  }

  const simple = recent.filter((k) => isLower(k) || SIMPLE_MARKS.includes(k));
  const usable = special.filter((item) => fits(item, ctx.beforeSet));
  // A few words to spare, so short ones can be made up for below.
  const words = lessonWords(pool, ctx.beforeSet, simple, rng, count + 6);
  const items = rng.shuffle([...usable, ...words.slice(0, Math.max(6, count - usable.length))]);
  for (const word of words.slice(count)) {
    if (textLength(items) >= WARM_UP_CHARS) break;
    items.push(word);
  }
  return items;
}

/** `count` random words the learner can type, never the same one twice in a row. */
export function randomKnownWords(ctx: Ctx, label: string, count: number, pool: readonly string[] = wordsFor(ctx.allowed)): string[] {
  return lessonWords(pool, ctx.allowed, [], ctx.rng(label), count);
}
