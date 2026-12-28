/**
 * The fixed teaching script for a key unit (docs/PLAN.md, "A fixed teaching
 * script for every key"):
 *
 *   warm-up, then for each new key: meet it, reach and return, hints off,
 *   tell apart; then mixed keys, real words, phrases and the key check.
 *
 * `keyLessonSteps` only arranges and words the steps. Where a key is, which
 * finger presses it and how to reach it all come from `content/keyboard.ts`,
 * and the drills come from `engine/generate`. Every random choice is drawn
 * from the `rng` it is given, so a unit's text never changes between builds.
 */
import { instructionFor, locate, neighbour, reachFor, shiftSideFor } from "@/content/keyboard";
import { ROW_ORDER, keyOn, keysOf } from "@/content/keys";
import { qwerty } from "@/content/layouts";
import type { KeyDef, Layout } from "@/content/types";
import { keyGroups, lessonWords, mixedKeys, reachReturn, tellApart, tokenize, wordsUsing } from "@/engine/generate";
import type { Rng } from "@/engine/rng";
import type { OnError, Token } from "@/engine/types";
import type { CheckStep, HintMode, MeetStep, PressStep, Step, TypePurpose, TypeStep } from "./types";

/**
 * The course teaches QWERTY, as a US keyboard has it unless it is asked for the
 * UK one; the other layouts are for tests and the trainer. Whatever says where a
 * key is takes the layout as an argument. This constant stands in only where
 * the two are the same: letters, the number pad, the editing keys.
 */
export const LAYOUT: Layout = qwerty;

/** A step before it is given its id. */
export type Draft<S extends Step = Step> = S extends Step ? Omit<S, "id"> : never;
export type DraftStep = Draft;

// ----------------------------------------------------------------- counts

/** Guided presses when a key is first met. */
const MEET_PRESSES = 5;
/** Reach-and-return groups: 14 groups of 3 are 42 characters, 14 reaches. */
const REACH_TIMES = 14;
/** Single-key prompts in "tell apart" and "mixed keys". */
const TELL_APART_PROMPTS = 20;
const MIXED_PROMPTS = 30;
/** Presses of a home key in its "press" drill: a home key has nowhere to reach, so it is tapped with Space between. */
const HOME_PRESSES = 20;
/** Items in the "real words" step: about one line. */
const WORD_ITEMS = 12;
/** Characters of phrases to aim for: about two lines. */
const PHRASE_CHARS = 80;
/** The least text a type step may have. */
const MIN_CHARS = 42;
/** Real words needed before made-up key groups are no longer used. */
const ENOUGH_REAL_WORDS = 12;
/** A key is told apart from at most this many others, so each comes up often enough. */
const MAX_RIVALS = 5;

// ---------------------------------------------------------------- helpers

const isCapital = (ch: string) => /^[A-Z]$/.test(ch);
const isPlain = (ch: string) => /^[a-zA-Z0-9]$/.test(ch);

/** What to call a key in a sentence: letters as capitals ("E"), anything else as it is (";"). */
export function keyLabel(ch: string): string {
  return /^[a-z]$/.test(ch) ? ch.toUpperCase() : ch;
}

/** "A", "A and B", "A, B and C". */
export function listOf(names: readonly string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** Keys named in a sentence: "E and I". Symbols are set apart by spaces, since commas would blur them. */
export function listKeys(keys: readonly string[]): string {
  return keys.every(isPlain) ? listOf(keys.map(keyLabel)) : keys.map(keyLabel).join(" ");
}

/** True when every character of `text` other than a space or line break is in `allowed`. */
export function fits(text: string, allowed: ReadonlySet<string>): boolean {
  for (const ch of text) if (ch !== " " && ch !== "\n" && !allowed.has(ch)) return false;
  return true;
}

/** Things to type, as tokens separated by spaces. An item may itself hold several words. */
export function toTokens(items: readonly string[]): Token[] {
  return tokenize(items.join(" "));
}

/** Lines to type one under another: a space between the words of a line, Enter at the end of each line. */
export function lineTokens(lines: readonly string[]): Token[] {
  return tokenize(lines.join("\n"), { keepNewlines: true });
}

/** The characters of the words themselves: spaces between them are not counted. */
export function textLength(items: readonly string[]): number {
  let n = 0;
  for (const item of items) for (const ch of item) if (ch !== " ") n += 1;
  return n;
}

/**
 * Items from `pool`, in the order given and going round again if need be,
 * until they hold at least `chars` characters. Empty when the pool is.
 */
export function takeChars(pool: readonly string[], chars: number): string[] {
  const out: string[] = [];
  if (pool.length === 0) return out;
  let total = 0;
  for (let i = 0; total < chars; i++) {
    const item = pool[i % pool.length];
    out.push(item);
    total += textLength([item]);
  }
  return out;
}

const unique = <T>(xs: readonly T[]): T[] => [...new Set(xs)];

/** How each purpose is shown and how it treats a wrong key, unless a step says otherwise. */
const PURPOSE_RULES: Readonly<Record<TypePurpose, { hint: HintMode; onError: OnError; lines: number }>> = {
  warmup: { hint: "hidden", onError: "stopLetter", lines: 2 },
  reach: { hint: "full", onError: "stopLetter", lines: 2 },
  hintsOff: { hint: "hidden", onError: "stopLetter", lines: 2 },
  tellApart: { hint: "auto", onError: "stopLetter", lines: 2 },
  mixed: { hint: "auto", onError: "stopLetter", lines: 2 },
  words: { hint: "auto", onError: "stopLetter", lines: 2 },
  drill: { hint: "auto", onError: "stopLetter", lines: 2 },
  phrases: { hint: "auto", onError: "continue", lines: 3 },
  sentences: { hint: "auto", onError: "continue", lines: 3 },
  text: { hint: "auto", onError: "continue", lines: 3 },
  code: { hint: "auto", onError: "continue", lines: 3 },
  quiz: { hint: "hidden", onError: "continue", lines: 3 },
  test: { hint: "hidden", onError: "continue", lines: 3 },
};

export interface TypeStepInput {
  title: string;
  instruction: string;
  purpose: TypePurpose;
  /** Things to type, split on spaces; or pass ready-made `tokens`. */
  items?: readonly string[];
  tokens?: Token[];
  /** The characters the step is mainly about. */
  focus?: readonly string[];
  scored?: boolean;
  hint?: HintMode;
  onError?: OnError;
  seconds?: number;
  shiftCheck?: boolean;
}

/**
 * A type step with the rules of its purpose filled in: drills show 2 lines
 * and stop on a wrong letter, text shows 3 lines and carries on; quizzes,
 * tests, warm-ups and hints-off drills hide the keyboard.
 */
export function typeStep(input: TypeStepInput): Draft<TypeStep> {
  const rules = PURPOSE_RULES[input.purpose];
  const step: Draft<TypeStep> = {
    kind: "type",
    title: input.title,
    instruction: input.instruction,
    purpose: input.purpose,
    tokens: input.tokens ?? toTokens(input.items ?? []),
    hint: input.hint ?? rules.hint,
    scored: input.scored ?? false,
    onError: input.onError ?? rules.onError,
    lines: rules.lines,
    focus: [...(input.focus ?? [])],
  };
  if (input.seconds !== undefined) step.seconds = input.seconds;
  if (input.shiftCheck) step.shiftCheck = true;
  return step;
}

// ------------------------------------------------------- where keys are

function keyOf(ch: string, layout: Layout): KeyDef | null {
  return locate(layout, ch)?.key ?? null;
}

/**
 * The character on the home key of the finger that types `ch`: the key the
 * finger leaves from and returns to. A home key is its own home ("f"), and a
 * character that needs Shift follows its physical key ("?" returns to ";").
 * `null` when the character is not on the keyboard.
 */
export function homeCharOf(ch: string, layout: Layout = LAYOUT): string | null {
  const key = keyOf(ch, layout);
  if (!key || !key.homeCode) return null;
  return layout.chars[key.homeCode][0];
}

/**
 * The keys a new key is most easily confused with, most confusable first:
 * the other character on its own key, the other keys of the same finger, and
 * its physical neighbours. Only keys in `known` are offered, capital letters
 * are left out (unless the key is itself a capital), and there are at most
 * five.
 *
 * When fewer than two true rivals are known (the first lessons), keys from
 * `fallback` fill in, in the order given.
 */
export function rivalsOf(
  key: string,
  known: readonly string[],
  fallback: readonly string[] = [],
  layout: Layout = LAYOUT,
): string[] {
  const loc = locate(layout, key);
  const usable = (ch: string | undefined): ch is string =>
    ch !== undefined && ch !== key && (isCapital(key) || !isCapital(ch));

  const found: string[] = [];
  if (loc) {
    const knownSet = new Set(known);
    const add = (ch: string | undefined) => {
      if (usable(ch) && knownSet.has(ch) && !found.includes(ch)) found.push(ch);
    };
    const me = loc.key;
    const level = loc.shift ? 1 : 0;
    const other = 1 - level;
    const charOn = (code: string | null, lvl: number): string | undefined =>
      code !== null && keyOn(layout, code)?.kind === "char" ? layout.chars[code][lvl] : undefined;

    const rowGap = (k: KeyDef) => Math.abs(ROW_ORDER.indexOf(k.row) - ROW_ORDER.indexOf(me.row));
    const sameFinger = keysOf(layout)
      .filter((k) => k.kind === "char" && k.finger === me.finger && k.code !== me.code)
      .sort((a, b) => rowGap(a) - rowGap(b) || a.x - b.x);
    const beside = [neighbour(me.code, "left", layout), neighbour(me.code, "right", layout)];
    const aboveBelow = [neighbour(me.code, "up", layout), neighbour(me.code, "down", layout)];

    // With or without Shift on the very same key.
    add(charOn(me.code, other));
    // The same way of pressing (plain or shifted), nearest keys first.
    for (const k of sameFinger) if (k.row === me.row) add(charOn(k.code, level));
    for (const code of beside) add(charOn(code, level));
    for (const k of sameFinger) if (k.row !== me.row) add(charOn(k.code, level));
    for (const code of aboveBelow) add(charOn(code, level));
    // Then the same keys pressed the other way.
    for (const k of sameFinger) add(charOn(k.code, other));
    for (const code of [...beside, ...aboveBelow]) add(charOn(code, other));
  }

  const rivals = found.slice(0, MAX_RIVALS);
  for (const ch of fallback) {
    if (rivals.length >= 2) break;
    if (usable(ch) && !rivals.includes(ch)) rivals.push(ch);
  }
  return rivals;
}

// ------------------------------------------------------------ the script

export interface KeyLessonInput {
  unitId: string;
  /** The characters this unit teaches, in the order they are met. */
  newKeys: readonly string[];
  /** Characters taught by earlier units, in the order they were taught. */
  knownBefore: readonly string[];
  /** Real words for the "real words" step; only those the learner can type are used. */
  words: readonly string[];
  /** Ready-made lines for the phrases step; lines with an unknown character are dropped. */
  phrases: readonly string[];
  /** Words or groups for the warm-up, made of keys from earlier units. */
  warmUp: readonly string[];
  /**
   * Ready-made things to type for the "real words" step, by key, for keys
   * that read badly when simply attached to a word (digits, most punctuation).
   */
  wordItems?: Readonly<Record<string, readonly string[]>>;
  /** Title and instruction of the "real words" step, when `wordItems` change what it holds. */
  wordsTitle?: string;
  wordsInstruction?: string;
  /** A source of randomness for the step with this label; the same label always gives the same numbers. */
  rng(label: string): Rng;
  /** The keyboard the keys are taught on: a US one when it is not given. */
  layout?: Layout;
}

function meetStep(key: string, layout: Layout): Draft<MeetStep> {
  return {
    kind: "meet",
    title: `Meet ${keyLabel(key)}`,
    instruction: instructionFor(layout, key),
    key,
    presses: MEET_PRESSES,
  };
}

function reachStep(key: string, layout: Layout): Draft<TypeStep> {
  const home = homeCharOf(key, layout) ?? key;
  const label = keyLabel(key);
  const homeLabel = keyLabel(home);
  const group = home + key + home;
  const side = shiftSideFor(layout, key);

  if (home === key) {
    return typeStep({
      title: `Press ${label}`,
      instruction: `Press ${label}, then tap Space with your thumb, again and again, and keep your other fingers resting on their keys.`,
      purpose: "reach",
      items: Array.from({ length: HOME_PRESSES }, () => key),
      focus: [key],
    });
  }
  const instruction =
    side !== null
      ? `Type ${group} again and again, holding the ${side} Shift for ${label} and letting go of it for ${homeLabel}.`
      : `Type ${group} again and again: reach ${reachFor(layout, key).text}, then come straight back to ${homeLabel}.`;
  return typeStep({
    title: `Reach for ${label}`,
    instruction,
    purpose: "reach",
    items: reachReturn(key, home, REACH_TIMES),
    focus: [key],
  });
}

/** The reach again, in changing patterns, with the keyboard picture hidden. */
function hintsOffStep(key: string, rng: Rng, layout: Layout): Draft<TypeStep> {
  const home = homeCharOf(key, layout) ?? key;
  const title = `${keyLabel(key)} without hints`;
  if (home === key) {
    // A home key is pressed just as before, now by feel alone.
    return typeStep({
      title,
      instruction: `The keyboard picture is hidden now: press ${keyLabel(key)} and Space in turn, by feel, with your eyes on the screen.`,
      purpose: "hintsOff",
      items: Array.from({ length: HOME_PRESSES }, () => key),
      focus: [key],
    });
  }

  const patterns = [home + key + home, key + home + key, home + key + key + home, key + home + home + key];
  const groups: string[] = [patterns[0]];
  while (groups.length < REACH_TIMES) {
    groups.push(rng.pick(patterns.filter((p) => p !== groups[groups.length - 1])));
  }
  return typeStep({
    title,
    instruction: "The keyboard picture is hidden now: type these groups by feel and keep your eyes on the screen.",
    purpose: "hintsOff",
    items: groups,
    focus: [key],
  });
}

function tellApartStep(key: string, rivals: readonly string[], rng: Rng): Draft<TypeStep> {
  const others = rivals.every(isPlain) ? listKeys(rivals) : "the keys around it";
  return typeStep({
    title: `Tell ${keyLabel(key)} apart`,
    instruction: `Type each key as it comes up, with a space after it: ${keyLabel(key)} is mixed with ${others}.`,
    purpose: "tellApart",
    items: tellApart(key, rivals, rng, TELL_APART_PROMPTS),
    focus: [key],
  });
}

/** Groups of keys that each hold at least one of the new keys. */
function groupsWith(newKeys: readonly string[], pool: readonly string[], rng: Rng, count: number, size: number): string[] {
  const out = keyGroups(pool, rng, count * 6, size).filter((g) => newKeys.some((k) => g.includes(k)));
  const spare = keyGroups(newKeys, rng, count, size);
  return [...out, ...spare].slice(0, count);
}

function warmUpStep(input: KeyLessonInput): DraftStep {
  const before = new Set(input.knownBefore);
  if (before.size === 0) {
    const press: Draft<PressStep> = {
      kind: "press",
      title: "Warm-up",
      instruction: "Find F and J by their bumps, then press each home key as it lights up.",
      codes: ["KeyF", "KeyJ", "KeyD", "KeyK", "KeyS", "KeyL", "KeyA", "Semicolon", "Space", "KeyF", "KeyJ"],
    };
    return press;
  }

  const rng = input.rng("warmup");
  const items = input.warmUp.filter((item) => fits(item, before));
  if (textLength(items) < MIN_CHARS) {
    // Too few words exist yet: top up with groups of the keys known so far.
    const plain = input.knownBefore.filter((k) => !isCapital(k));
    const groups = keyGroups(plain.length > 0 ? plain : input.knownBefore, rng, REACH_TIMES, 3);
    for (const group of groups) if (textLength(items) < MIN_CHARS) items.push(group);
  }
  return typeStep({
    title: "Warm-up",
    instruction: "Type this warm-up, made only of keys you already know, with the keyboard picture hidden.",
    purpose: "warmup",
    items,
    focus: input.knownBefore.slice(-6),
  });
}

/** What the "real words" step holds, and whether real words were found for it. */
function wordItems(input: KeyLessonInput, allowed: ReadonlySet<string>): { items: string[]; real: boolean } {
  const rng = input.rng("words");
  const usable = wordsUsing(input.words, allowed, { minLength: 2 });
  const real = usable.length >= ENOUGH_REAL_WORDS;

  const perKey = new Map<string, string[]>();
  for (const key of input.newKeys) {
    const own = (input.wordItems?.[key] ?? []).filter((item) => fits(item, allowed));
    perKey.set(key, own.length >= 4 ? unique(own) : unique(lessonWords(usable, allowed, [key], rng, 24)));
  }

  // Deal the turns out equally to the new keys, then shuffle whose turn each one is.
  const order = rng.shuffle(input.newKeys);
  const turns: string[] = [];
  for (let i = 0; i < WORD_ITEMS; i++) turns.push(order[i % order.length]);

  const items: string[] = [];
  const pickFor = (key: string) => {
    const options = perKey.get(key) ?? [];
    if (options.length === 0) return;
    // Something not used yet if there is any; failing that, something not just typed.
    const unused = options.filter((o) => !items.includes(o));
    const recent = items.slice(-3);
    const fresh = options.filter((o) => !recent.includes(o));
    const notLast = options.filter((o) => o !== items[items.length - 1]);
    items.push(rng.pick(unused.length > 0 ? unused : fresh.length > 0 ? fresh : notLast.length > 0 ? notLast : options));
  };
  for (const key of rng.shuffle(turns)) pickFor(key);
  for (let i = 0; textLength(items) < MIN_CHARS && i < 40; i++) pickFor(order[i % order.length]);
  return { items, real };
}

function wordsStep(input: KeyLessonInput, items: readonly string[], real: boolean): Draft<TypeStep> {
  const keys = input.newKeys;
  const which = keys.every(isPlain) ? listOf(keys.map(keyLabel)).replace(/ and ([^ ]+)$/, " or $1") : "one of the new keys";
  const title = input.wordsTitle ?? (real ? "Real words" : "Key groups");
  const instruction =
    input.wordsInstruction ??
    (real
      ? `Type these words, which all use ${which}, with a space after each one.`
      : "Type these groups of keys, with a space after each group.");
  return typeStep({ title, instruction, purpose: "words", items, focus: keys, scored: true });
}

function phrasesStep(input: KeyLessonInput, allowed: ReadonlySet<string>): Draft<TypeStep> {
  const rng = input.rng("phrases");
  const usable = input.phrases.filter((line) => fits(line, allowed));
  const withNew = usable.filter((line) => input.newKeys.some((k) => line.includes(k)));
  const pool = withNew.length >= 3 ? withNew : usable;

  if (pool.length >= 3) {
    return typeStep({
      title: "Phrases",
      instruction: "Type each line and press Enter at the end of it, using Backspace to fix any slip.",
      purpose: "phrases",
      tokens: lineTokens(takeChars(rng.shuffle(pool), PHRASE_CHARS)),
      focus: input.newKeys,
      scored: true,
    });
  }

  // No phrases can be written with so few keys: longer groups stand in for them.
  const plain = [...allowed].filter((k) => !isCapital(k));
  const groups = [...groupsWith(input.newKeys, plain, rng, 5, 4), ...groupsWith(input.newKeys, plain, rng, 5, 5)];
  return typeStep({
    title: "Longer groups",
    instruction: "Type these longer groups of keys slowly and evenly, with a space after each group.",
    purpose: "phrases",
    items: groups,
    focus: input.newKeys,
    scored: true,
    onError: "stopLetter",
  });
}

function checkStep(input: KeyLessonInput, words: readonly string[]): Draft<CheckStep> {
  const rng = input.rng("check");
  const keys = input.newKeys;
  // The new keys among a few of the latest known ones, then a handful of words.
  const others = input.knownBefore.filter((k) => !isCapital(k)).slice(-4);
  const prompts = mixedKeys(keys, others, rng, 10, others.length > 0 ? 0.6 : 1);
  const some = unique(words).slice(0, 3);
  const what = keys.every(isPlain) ? listKeys(keys) : "the new keys";
  return {
    kind: "check",
    title: "Key check",
    instruction: `Show what you know: place ${what} on the blank keyboard, pick the finger for each, then type with no hints.`,
    keys: [...keys],
    tokens: toTokens([...prompts, ...some]),
  };
}

/**
 * The steps of a key unit, without ids: the warm-up, the four per-key steps
 * for each new key in turn, then mixed keys, real words, phrases and the key
 * check.
 *
 * The very first key of the course has nothing to be told apart from, so that
 * one step is left out; and the very first unit has no keys to warm up on, so
 * it opens by pressing the home keys as they light up.
 */
export function keyLessonSteps(input: KeyLessonInput): DraftStep[] {
  const layout = input.layout ?? LAYOUT;
  const allowed = new Set([...input.knownBefore, ...input.newKeys]);
  const steps: DraftStep[] = [warmUpStep(input)];

  const met: string[] = [];
  for (const key of input.newKeys) {
    const knownNow = [...input.knownBefore, ...met];
    steps.push(meetStep(key, layout));
    steps.push(reachStep(key, layout));
    steps.push(hintsOffStep(key, input.rng(`hintsOff:${key}`), layout));

    // The newest keys fill in while a key has fewer than two true rivals: letters and digits for a letter or digit.
    const newestFirst = [...met].reverse().concat([...input.knownBefore].reverse());
    const rivals = rivalsOf(key, knownNow, isPlain(key) ? newestFirst.filter(isPlain) : newestFirst, layout);
    if (rivals.length > 0) steps.push(tellApartStep(key, rivals, input.rng(`tellApart:${key}`)));
    met.push(key);
  }

  const known = input.knownBefore;
  steps.push(
    typeStep({
      title: "Mixed keys",
      instruction:
        known.length > 0
          ? "Type each key as it appears, with a space after it: the new keys are mixed with keys you already know."
          : "Type each key as it appears, with a space after it: the two new keys come in no set order.",
      purpose: "mixed",
      items: mixedKeys(input.newKeys, known, input.rng("mixed"), MIXED_PROMPTS),
      focus: input.newKeys,
    }),
  );

  const { items, real } = wordItems(input, allowed);
  steps.push(wordsStep(input, items, real));
  steps.push(phrasesStep(input, allowed));
  steps.push(checkStep(input, items));
  return steps;
}
