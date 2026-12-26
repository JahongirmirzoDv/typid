/**
 * Choosing and inventing words: filtering a word list down to the keys a
 * learner knows, picking words at random, an endless stream for timed tests,
 * and made-up words for when too few real ones fit.
 */
import type { Rng } from "../rng";
import type { Token, WordSource } from "../types";
import { numberOfDigits } from "./numbers";

/** How many of the latest words a new word must differ from, unless told otherwise. */
const DEFAULT_REPEAT_WINDOW = 3;

/** Shortest and longest sentence, in words, when a stream adds punctuation. */
const SENTENCE_MIN = 4;
const SENTENCE_MAX = 12;

/** The share of stream tokens that are numbers when numbers are switched on. */
const NUMBER_SHARE = 0.1;

/**
 * Letter runs that must not turn up in invented words or random letter
 * groups. Real word lists are cleaned where they are built; this only guards
 * what the generators make up themselves.
 */
const RUDE = [
  "ass", "sex", "fuk", "fuc", "fuq", "fux", "fck", "fag", "cum", "tit", "dik", "dic", "cok", "coc", "kok",
  "pis", "nig", "kik", "jiz", "kak", "poo", "pee", "vag", "wtf", "suk", "suc", "sux",
  "wank", "slut", "shit", "damn", "hell", "anus", "arse", "cunt", "twat", "boob", "butt", "crap",
  "fart", "homo", "nazi", "rape", "porn", "turd",
];

/**
 * True when the text contains none of the rude letter runs the generators
 * avoid. Use it to screen anything built from random letters.
 */
export function isCleanWord(text: string): boolean {
  const lower = text.toLowerCase();
  return !RUDE.some((r) => lower.includes(r));
}

/**
 * The words of `pool`, in pool order, that use only characters in `allowed`.
 * - `mustInclude`: keep a word only if it contains at least one of these characters.
 * - `minLength` / `maxLength`: inclusive limits on word length.
 * Matching is case-sensitive.
 */
export function wordsUsing(
  pool: readonly string[],
  allowed: ReadonlySet<string>,
  opts: { mustInclude?: readonly string[]; minLength?: number; maxLength?: number } = {},
): string[] {
  const min = Math.max(1, opts.minLength ?? 1);
  const max = opts.maxLength ?? Infinity;
  const must = opts.mustInclude ?? [];
  return pool.filter((word) => {
    if (word.length < min || word.length > max) return false;
    for (const ch of word) if (!allowed.has(ch)) return false;
    return must.length === 0 || must.some((ch) => word.includes(ch));
  });
}

/**
 * A function that returns a random word from `pool` each time it is called,
 * never one of the `window` words it returned last. The window shrinks when
 * the pool has too few different words to honour it. The pool must not be empty.
 */
function createPicker(pool: readonly string[], rng: Rng, window: number): () => string {
  const distinct = new Set(pool).size;
  const size = Math.max(0, Math.min(Math.floor(window), distinct - 1));
  const recent: string[] = [];

  return () => {
    let word = rng.pick(pool);
    // A handful of tries is nearly always enough; the filter below is the guarantee.
    for (let tries = 0; recent.includes(word) && tries < 20; tries++) word = rng.pick(pool);
    if (recent.includes(word)) word = rng.pick(pool.filter((w) => !recent.includes(w)));
    if (size > 0) {
      recent.push(word);
      if (recent.length > size) recent.shift();
    }
    return word;
  };
}

/**
 * `count` random words from `pool`. A word is never the same as any of the
 * `avoidRepeatWindow` words before it (default 3); the window shrinks when the
 * pool is too small for that.
 */
export function randomWords(
  pool: readonly string[],
  rng: Rng,
  count: number,
  opts: { avoidRepeatWindow?: number } = {},
): string[] {
  if (pool.length === 0 || count <= 0) return [];
  const pick = createPicker(pool, rng, opts.avoidRepeatWindow ?? DEFAULT_REPEAT_WINDOW);
  const out: string[] = [];
  for (let i = 0; i < count; i++) out.push(pick());
  return out;
}

function capitalise(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/**
 * An endless stream of random words from `pool` for timed tests; every token
 * is followed by a space. Pool entries that are empty or contain whitespace
 * are skipped, and an empty pool gives an exhausted stream.
 *
 * - `punctuation`: words form sentences of 4 to 12 words that start with a
 *   capital and end with "." (8 in 10), "?" or "!". Inside a sentence about one
 *   word in ten is followed by a comma and, less often, a word is quoted, put
 *   in parentheses, hyphenated with another word, or followed by ":" or ";".
 * - `numbers`: about one token in ten is a number of 1 to 4 digits. A number
 *   never opens a sentence.
 *
 * The tokens do not depend on how many are asked for at a time.
 */
export function wordStream(
  pool: readonly string[],
  rng: Rng,
  opts: { punctuation?: boolean; numbers?: boolean } = {},
): WordSource {
  const words = pool.filter((w) => w.length > 0 && !/\s/.test(w));
  if (words.length === 0) return { next: () => [] };

  const pick = createPicker(words, rng, DEFAULT_REPEAT_WINDOW);
  const number = () => numberOfDigits(rng, 1 + rng.int(4));

  /** Words still to come in the current sentence, counting the next one. */
  let left = 0;
  let length = 0;
  let previousDecorated = false;

  // A sentence averages (4 + 12) / 2 = 8 words and its first is never a number,
  // so the other 7 of 8 carry the whole share: 0.1 * 8 / 7.
  const numberShareInSentence = (NUMBER_SHARE * (SENTENCE_MIN + SENTENCE_MAX)) / (SENTENCE_MIN + SENTENCE_MAX - 2);

  const plain = (): string => (opts.numbers && rng.next() < NUMBER_SHARE ? number() : pick());

  const inSentence = (): string => {
    if (left === 0) {
      length = SENTENCE_MIN + rng.int(SENTENCE_MAX - SENTENCE_MIN + 1);
      left = length;
      previousDecorated = false;
    }
    const first = left === length;
    const last = left === 1;
    left -= 1;

    const isNumber = opts.numbers === true && !first && rng.next() < numberShareInSentence;
    const word = isNumber ? number() : pick();

    if (first) return capitalise(word);
    if (last) return word + rng.weighted([".", "?", "!"], [8, 1, 1]);
    if (previousDecorated) {
      // Two marked words in a row read badly, so the one after a mark stays plain.
      previousDecorated = false;
      return word;
    }

    const roll = rng.next();
    previousDecorated = true;
    if (roll < 0.1) return `${word},`;
    if (!isNumber) {
      if (roll < 0.12) return `"${word}"`;
      if (roll < 0.14) return `(${word})`;
      if (roll < 0.16) return `${word}-${pick()}`;
      if (roll < 0.175) return `${word}:`;
      if (roll < 0.19) return `${word};`;
    }
    previousDecorated = false;
    return word;
  };

  const one = opts.punctuation ? inSentence : plain;
  return {
    next(count: number): Token[] {
      const out: Token[] = [];
      for (let i = 0; i < count; i++) out.push({ text: one(), sep: " " });
      return out;
    },
  };
}

const VOWELS = "aeiou";
const isLowerLetter = (ch: string) => ch.length === 1 && ch >= "a" && ch <= "z";
const isUpperLetter = (ch: string) => ch.length === 1 && ch >= "A" && ch <= "Z";

/**
 * `count` made-up words built from the `allowed` characters, for when too few
 * real words fit the keys a learner knows. Lower-case letters alternate
 * between consonants and vowels so the words can be said aloud ("kela",
 * "sadi"); y stands in as the vowel when it is the only one. With no vowel at
 * all the words are plain random letter groups, and with no lower-case letter
 * they are random groups of whatever characters were given. No character
 * comes three times running, and rude letter runs are avoided.
 *
 * - `minLength` / `maxLength`: inclusive limits on the whole word (default 3 to 5).
 * - `mustInclude`: one character every word contains, even if it is not in
 *   `allowed`. A lower-case letter takes a consonant's or a vowel's place, a
 *   capital letter starts the word, and anything else (";", "7") ends it.
 */
export function pseudoWords(
  allowed: readonly string[],
  rng: Rng,
  count: number,
  opts: { minLength?: number; maxLength?: number; mustInclude?: string } = {},
): string[] {
  if (count <= 0) return [];
  const must = opts.mustInclude && opts.mustInclude.length > 0 ? opts.mustInclude : null;
  const chars = [...new Set(must && isLowerLetter(must) ? [...allowed, must] : allowed)].filter((c) => c.length > 0);
  const letters = chars.filter(isLowerLetter);
  if (chars.length === 0 && !must) return [];

  let vowels = letters.filter((c) => VOWELS.includes(c));
  if (vowels.length === 0 && letters.includes("y")) vowels = ["y"];
  const consonants = letters.filter((c) => !vowels.includes(c));
  const pronounceable = vowels.length > 0 && consonants.length > 0;
  /** What a word is built from when letters cannot alternate. */
  const loose = letters.length > 0 ? letters : chars;
  const isVowel = (ch: string) => vowels.includes(ch.toLowerCase());

  const min = Math.max(1, Math.floor(opts.minLength ?? 3));
  const max = Math.max(min, Math.floor(opts.maxLength ?? 5));

  /** A run of `length` characters; `startWithVowel` fixes how alternation begins. */
  const body = (length: number, startWithVowel?: boolean): string => {
    let out = "";
    if (pronounceable) {
      let vowel = startWithVowel ?? rng.next() < 0.3;
      for (let i = 0; i < length; i++, vowel = !vowel) out += rng.pick(vowel ? vowels : consonants);
      return out;
    }
    for (let i = 0; i < length; i++) {
      const twice = i >= 2 && out[i - 1] === out[i - 2];
      const options = twice && loose.length > 1 ? loose.filter((c) => c !== out[i - 1]) : loose;
      out += options.length > 0 ? rng.pick(options) : "";
    }
    return out;
  };

  /** Makes sure the required lower-case letter is in the word, keeping the alternation. */
  const include = (word: string, letter: string): string => {
    if (word.includes(letter)) return word;
    const fits = pronounceable ? (i: number) => isVowel(word[i]) === isVowel(letter) : () => true;
    const everywhere = [...word].map((_, i) => i);
    const places = everywhere.some(fits) ? everywhere.filter(fits) : everywhere;
    const candidates = places.map((i) => word.slice(0, i) + letter + word.slice(i + 1));
    // Prefer a place where the letter does not end up three times running.
    const safe = candidates.filter((w) => !/(.)\1\1/.test(w));
    return rng.pick(safe.length > 0 ? safe : candidates);
  };

  const make = (): string => {
    const length = min + rng.int(max - min + 1);
    if (!must) return body(length);
    if (isLowerLetter(must)) return include(body(length), must);
    if (isUpperLetter(must)) return must + body(length - 1, pronounceable ? !isVowel(must) : undefined);
    return body(length - 1) + must;
  };

  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    let word = make();
    // Try again for a clean word that differs from the one before; settle after a few goes.
    for (let tries = 0; tries < 20 && (!isCleanWord(word) || word === out[i - 1]); tries++) word = make();
    out.push(word);
  }
  return out;
}

/**
 * Sorts the words of `pool` by the hands that type them, given the letters
 * each hand owns on the current layout:
 * - `left` / `right`: words typed with that hand alone;
 * - `alternating`: words in which every letter is on the other hand from the one before.
 * Letters are compared in lower case, one-letter words are left out, and a
 * word with a character neither hand owns is in no list. Pool order is kept.
 */
export function oneHandWords(
  pool: readonly string[],
  leftLetters: ReadonlySet<string>,
  rightLetters: ReadonlySet<string>,
): { left: string[]; right: string[]; alternating: string[] } {
  const out = { left: [] as string[], right: [] as string[], alternating: [] as string[] };

  for (const word of pool) {
    if (word.length < 2) continue;
    const hands: ("L" | "R")[] = [];
    for (const ch of word.toLowerCase()) {
      if (leftLetters.has(ch)) hands.push("L");
      else if (rightLetters.has(ch)) hands.push("R");
      else break;
    }
    if (hands.length !== word.length) continue;

    if (hands.every((h) => h === "L")) out.left.push(word);
    else if (hands.every((h) => h === "R")) out.right.push(word);
    else if (hands.every((h, i) => i === 0 || h !== hands[i - 1])) out.alternating.push(word);
  }
  return out;
}

/** Another name for {@link oneHandWords}. */
export const weightedByHand = oneHandWords;
