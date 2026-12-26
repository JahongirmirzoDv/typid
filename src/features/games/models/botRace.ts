/**
 * Bot Race: the learner types a text on the ordinary typing surface while
 * three bots run it at steady speeds set from the learner's own recent pace.
 * Pure model: the bots, the text, the placing and the difficulty factor.
 */
import type { Rng } from "@/engine/rng";
import { letterGroup, lowerLetters, wordsOf } from "./shared";

/** The bots' speeds as shares of the learner's recent average. */
export const BOT_SHARES = [0.9, 1, 1.1] as const;
const BOT_NAMES = ["Steady bot", "Even bot", "Quick bot"] as const;

/** The speed assumed for someone with no runs to go on. */
export const DEFAULT_WPM = 30;
/** How many of the newest runs make up the recent average. */
export const RECENT_RUNS = 10;
/** A run shorter than this is a burst of a few keys; its speed is noise. */
export const SHORTEST_RUN_MS = 10_000;
/** The learner's speed is kept within what a person types, whatever the saved runs say. */
export const MIN_LEARNER_WPM = 8;
export const MAX_LEARNER_WPM = 250;

/** Winning makes the bots this much faster next time; losing this much slower. */
export const WIN_STEP = 1.05;
export const LOSS_STEP = 0.97;
export const MIN_FACTOR = 0.5;
export const MAX_FACTOR = 3;
/** Where the factor is kept in the key-value table. */
export const FACTOR_KEY = "games.botRace.factor";

/** Words in a race built from known words instead of a quote. */
const PRACTICE_WORDS = 16;
/** With fewer known words than this, made-up letter groups fill in. */
const FEW_WORDS = 6;

export interface Bot {
  name: string;
  wpm: number;
}

/**
 * The learner's recent speed: the average of their ten newest runs that say
 * something about speed, kept between 8 and 250 WPM. `rows` is newest first.
 * Failed runs, recall rounds, rounds with no speed (the arcade games) and runs
 * shorter than ten seconds are skipped.
 */
export function averageWpm(
  rows: readonly { wpm: number; kind: string; failed?: boolean; durationMs: number }[],
  fallback: number = DEFAULT_WPM,
): number {
  const speeds: number[] = [];
  for (const r of rows) {
    if (speeds.length >= RECENT_RUNS) break;
    if (r.failed || r.kind === "recall" || !Number.isFinite(r.wpm) || r.wpm <= 0 || r.durationMs < SHORTEST_RUN_MS) continue;
    speeds.push(r.wpm);
  }
  if (speeds.length === 0) return fallback;
  const mean = speeds.reduce((sum, w) => sum + w, 0) / speeds.length;
  return Math.max(MIN_LEARNER_WPM, Math.min(MAX_LEARNER_WPM, mean));
}

/** Three bots at 90%, 100% and 110% of the learner's speed, scaled by the stored factor. */
export function makeBots(learnerWpm: number, factor: number): Bot[] {
  return BOT_SHARES.map((share, i) => ({ name: BOT_NAMES[i], wpm: learnerWpm * factor * share }));
}

/** A stored factor made safe: a number within the limits, or 1. */
export function sanitizeFactor(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 1;
  return Math.max(MIN_FACTOR, Math.min(MAX_FACTOR, value));
}

/** The factor for the next race: 5% up after finishing ahead of all three bots, 3% down otherwise. */
export function nextFactor(factor: number, won: boolean): number {
  return sanitizeFactor(sanitizeFactor(factor) * (won ? WIN_STEP : LOSS_STEP));
}

/** How long a bot takes over `totalChars` characters. One word is five characters. */
export function botFinishMs(wpm: number, totalChars: number): number {
  return wpm > 0 ? (totalChars * 12_000) / wpm : Infinity;
}

/** The characters of a text given as words: the letters plus one space between words. */
export function raceLength(words: readonly string[]): number {
  if (words.length === 0) return 0;
  return words.reduce((sum, w) => sum + w.length, 0) + words.length - 1;
}

/** The learner's place, 1 to 4. A bot that finishes at the same instant is ahead. */
export function placeOf(playerMs: number, bots: readonly Bot[], totalChars: number): number {
  return 1 + bots.filter((b) => botFinishMs(b.wpm, totalChars) <= playerMs).length;
}

export interface Racer {
  chars: number;
  /** 0 to 1. */
  progress: number;
  finishedAtMs: number | null;
}

export interface RaceState {
  status: "racing" | "over";
  /** Characters in the text. */
  total: number;
  elapsedMs: number;
  bots: readonly (Bot & Racer)[];
  player: Racer;
}

export function createRace(totalChars: number, bots: readonly Bot[]): RaceState {
  const still: Racer = { chars: 0, progress: 0, finishedAtMs: null };
  return { status: "racing", total: Math.max(0, totalChars), elapsedMs: 0, bots: bots.map((b) => ({ ...b, ...still })), player: still };
}

/** Moves time on: every bot advances at its own steady speed until it reaches the end. */
export function stepRace(state: RaceState, dtMs: number, _rng?: Rng): RaceState {
  if (state.status === "over") return state;
  const elapsedMs = state.elapsedMs + Math.max(0, dtMs);
  const bots = state.bots.map((b) => {
    const chars = Math.min(state.total, (b.wpm * 5 * elapsedMs) / 60_000);
    const done = chars >= state.total;
    return {
      ...b,
      chars,
      progress: state.total > 0 ? chars / state.total : 1,
      finishedAtMs: done ? botFinishMs(b.wpm, state.total) : null,
    };
  });
  return { ...state, elapsedMs, bots };
}

/** Records how many characters the learner has typed. Reaching the end finishes the race. */
export function playerTyped(state: RaceState, chars: number): RaceState {
  if (state.status === "over") return state;
  const typed = Math.max(0, Math.min(state.total, chars));
  const done = typed >= state.total;
  const player: Racer = {
    chars: typed,
    progress: state.total > 0 ? typed / state.total : 1,
    finishedAtMs: done ? state.elapsedMs : null,
  };
  return { ...state, player, status: done ? "over" : "racing" };
}

export interface RaceQuote {
  id: string;
  text: string;
  length: string;
  source?: string;
  author?: string;
}

export interface RaceTextInput {
  /** Passages to choose from; only short and medium ones are raced. May be empty. */
  quotes: readonly RaceQuote[];
  /** Words for a race without a quote. Only those spelled with `letters` are used. */
  words: readonly string[];
  letters: readonly string[];
  /** Capital letters that were taught. */
  capitals: readonly string[];
  /** Punctuation and symbols that were taught. */
  symbols: readonly string[];
  /** True while the learner does not know all the letters yet: no quote can be typed. */
  learning: boolean;
}

export interface RaceText {
  text: string;
  /** The quote the text came from, or `null` for a run of words. */
  quoteId: string | null;
  source?: string;
  author?: string;
}

/** A quote with everything the learner was not taught taken out: capitals become small letters, unknown marks go. */
function simplify(text: string, input: RaceTextInput): string {
  const letters = new Set(input.letters);
  const capitals = new Set(input.capitals);
  const symbols = new Set(input.symbols);
  let out = "";
  for (const ch of text) {
    if (/\s/.test(ch)) out += " ";
    else if (ch >= "a" && ch <= "z") out += letters.has(ch) ? ch : "";
    else if (ch >= "A" && ch <= "Z") out += capitals.has(ch) ? ch : letters.has(ch.toLowerCase()) ? ch.toLowerCase() : "";
    else if (symbols.has(ch)) out += ch;
    // A dash that goes still separates two words; other unknown marks simply drop out.
    else if (ch === "-") out += " ";
  }
  return out.split(" ").filter((w) => w.length > 0).join(" ");
}

/** A run of known words, with made-up letter groups when too few real words fit the keys. */
function practiceText(input: RaceTextInput, rng: Rng): string {
  const letters = lowerLetters(input.letters);
  if (letters.length === 0) return "";
  const pool = wordsOf(input.words, letters, 2, 8);
  const out: string[] = [];
  while (out.length < PRACTICE_WORDS) {
    const real = pool.length >= FEW_WORDS || (pool.length > 0 && rng.next() < 0.5);
    let next = real ? rng.pick(pool) : letterGroup(letters, 3 + rng.int(2), rng);
    if (next === out[out.length - 1]) next = real ? rng.pick(pool) : letterGroup(letters, 3 + rng.int(2), rng);
    out.push(next);
  }
  return out.join(" ");
}

/**
 * The text of a race. Someone who knows the letters gets a short or medium
 * quote, trimmed to the capitals and marks they were taught; a learner still
 * on the letters gets a run of words from the keys they know.
 */
export function raceText(input: RaceTextInput, rng: Rng): RaceText {
  const fitting = input.learning ? [] : input.quotes.filter((q) => q.length === "short" || q.length === "medium");
  if (fitting.length > 0) {
    const quote = rng.pick(fitting);
    const text = simplify(quote.text, input);
    if (text.split(" ").length >= 3) return { text, quoteId: quote.id, source: quote.source, author: quote.author };
  }
  return { text: practiceText(input, rng), quoteId: null };
}
