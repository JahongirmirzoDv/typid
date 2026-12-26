/**
 * Word Rain: words fall, and typing a word's first letter locks onto it until
 * it is typed away. Pure model; the view only draws it.
 *
 * Positions are fractions: `x` is how far across the free width a word sits
 * (0 left, 1 right) and `y` how far it has fallen (0 top, 1 the bottom line).
 */
import type { Rng } from "@/engine/rng";
import { isBlank, letterGroup, lowerLetters, wordsOf } from "./shared";

export const WORD_RAIN = {
  lives: 3,
  /** Words in a wave. */
  waveWords: 10,
  /** Each wave falls and spawns this much faster than the one before. */
  ramp: 1.05,
  /** Time for a word to fall from top to bottom in wave 1. */
  fallMs: 11_000,
  /** Gap between two words in wave 1. */
  spawnMs: 3000,
  /** Pause before the first word. */
  firstSpawnMs: 600,
  /** How soon to look again when every first letter is taken. */
  retryMs: 250,
  minLength: 3,
  maxLength: 10,
} as const;

/** With fewer real words than this, made-up letter groups are mixed in so the same words do not keep coming. */
const FEW_WORDS = 12;
/** Made-up groups are harder to read than words, so they stay short. */
const MADE_UP_MAX = 5;

export interface WordRainConfig {
  /** Words to choose from. Only those spelled with `letters` are used. */
  words: readonly string[];
  /** The lower-case letters the learner may be asked to type. */
  letters: readonly string[];
}

export interface WordBank {
  /** Usable words by number of letters. */
  byLength: readonly (readonly string[])[];
  letters: readonly string[];
  /** How many usable words there are. */
  size: number;
}

export interface FallingWord {
  id: number;
  text: string;
  /** Letters already typed. */
  typed: number;
  x: number;
  y: number;
  /** Fall per millisecond, as a fraction of the height. */
  speed: number;
  /** Points its letters have scored so far. */
  earned: number;
}

export type WordRainEvent =
  | { type: "lock"; id: number }
  | { type: "hit"; id: number }
  | { type: "clear"; id: number; text: string; x: number; y: number; points: number }
  | { type: "wrong" }
  | { type: "lost"; id: number; text: string; x: number }
  | { type: "wave"; wave: number }
  | { type: "over" };

export interface WordRainState {
  status: "playing" | "over";
  bank: WordBank;
  words: readonly FallingWord[];
  /** The word being typed, once its first letter was hit. */
  targetId: number | null;
  score: number;
  /** What each letter is worth: 1, and one more for every word cleared without a wrong key. */
  combo: number;
  bestCombo: number;
  lives: number;
  /** 1-based. */
  wave: number;
  /** Words dropped so far. */
  spawned: number;
  cleared: number;
  /** Correct letters typed. */
  letters: number;
  mistakes: number;
  spawnInMs: number;
  elapsedMs: number;
  nextId: number;
  /** The last word dropped, so it does not come twice running. */
  lastText: string;
  /** What happened in the latest call, for sounds and effects. */
  events: readonly WordRainEvent[];
}

/** The wave that the next word belongs to, given how many words were dropped. */
export function waveOf(spawned: number): number {
  return 1 + Math.floor(Math.max(0, spawned) / WORD_RAIN.waveWords);
}

/** How much faster than wave 1 this wave falls and spawns. */
export function speedFactor(wave: number): number {
  return WORD_RAIN.ramp ** (Math.max(1, wave) - 1);
}

/** Milliseconds between two words in this wave. */
export function spawnGapMs(wave: number): number {
  return WORD_RAIN.spawnMs / speedFactor(wave);
}

/** Shortest and longest word of a wave: 3 to 4 letters at first, 7 to 10 in the end. */
export function lengthRange(wave: number): [number, number] {
  const w = Math.max(1, Math.floor(wave));
  const min = Math.min(7, WORD_RAIN.minLength + Math.floor((w - 1) / 2));
  const max = Math.min(WORD_RAIN.maxLength, WORD_RAIN.minLength + w);
  return [min, max];
}

function makeBank(config: WordRainConfig): WordBank {
  const letters = lowerLetters(config.letters);
  const usable = wordsOf(config.words, letters, WORD_RAIN.minLength, WORD_RAIN.maxLength);
  const byLength: string[][] = Array.from({ length: WORD_RAIN.maxLength + 1 }, () => []);
  for (const word of usable) byLength[word.length].push(word);
  return { byLength, letters, size: usable.length };
}

/** A new game. Nothing is on screen yet; the first word drops after a moment. */
export function createWordRain(config: WordRainConfig, _rng?: Rng): WordRainState {
  return {
    status: "playing",
    bank: makeBank(config),
    words: [],
    targetId: null,
    score: 0,
    combo: 1,
    bestCombo: 1,
    lives: WORD_RAIN.lives,
    wave: 1,
    spawned: 0,
    cleared: 0,
    letters: 0,
    mistakes: 0,
    spawnInMs: WORD_RAIN.firstSpawnMs,
    elapsedMs: 0,
    nextId: 1,
    lastText: "",
    events: [],
  };
}

/** A word for this wave whose first letter no word on screen has, or `null` when every letter is taken. */
function pickText(state: WordRainState, taken: ReadonlySet<string>, rng: Rng): string | null {
  const { bank } = state;
  const free = bank.letters.filter((l) => !taken.has(l));
  if (free.length === 0) return null;

  const [min, max] = lengthRange(state.wave);
  const fitting = (lo: number, hi: number): string[] => {
    const out: string[] = [];
    for (let n = lo; n <= hi; n++) for (const w of bank.byLength[n] ?? []) if (!taken.has(w[0])) out.push(w);
    return out;
  };
  let candidates = fitting(min, max);
  if (candidates.length === 0) candidates = fitting(WORD_RAIN.minLength, max);
  const fresh = candidates.filter((w) => w !== state.lastText);
  if (fresh.length > 0) candidates = fresh;

  if (candidates.length > 0 && (bank.size >= FEW_WORDS || rng.next() < 0.5)) return rng.pick(candidates);

  const lo = Math.min(min, MADE_UP_MAX);
  const hi = Math.min(max, MADE_UP_MAX);
  return letterGroup(bank.letters, lo + rng.int(hi - lo + 1), rng, rng.pick(free));
}

/** Moves time on: words fall, one may reach the bottom, and new ones drop. */
export function stepWordRain(state: WordRainState, dtMs: number, rng: Rng): WordRainState {
  if (state.status === "over") return state.events.length === 0 ? state : { ...state, events: [] };
  const dt = Math.max(0, dtMs);
  const events: WordRainEvent[] = [];

  let { lives, combo, targetId, spawned, nextId, lastText, wave } = state;
  const words: FallingWord[] = [];
  for (const w of state.words) {
    const y = w.y + w.speed * dt;
    if (y < 1) {
      words.push(y === w.y ? w : { ...w, y });
      continue;
    }
    lives--;
    combo = 1;
    if (targetId === w.id) targetId = null;
    events.push({ type: "lost", id: w.id, text: w.text, x: w.x });
  }

  const base = { ...state, elapsedMs: state.elapsedMs + dt, words, lives: Math.max(0, lives), combo, targetId };
  if (lives <= 0) {
    events.push({ type: "over" });
    return { ...base, status: "over", events };
  }

  let spawnInMs = state.spawnInMs - dt;
  while (spawnInMs <= 0) {
    const taken = new Set(words.map((w) => w.text[0]));
    const text = pickText({ ...state, wave, lastText }, taken, rng);
    if (text === null) {
      spawnInMs = WORD_RAIN.retryMs;
      break;
    }
    words.push({ id: nextId++, text, typed: 0, x: rng.next(), y: 0, speed: speedFactor(wave) / WORD_RAIN.fallMs, earned: 0 });
    lastText = text;
    spawned++;
    spawnInMs += spawnGapMs(wave);
    const next = waveOf(spawned);
    if (next !== wave) {
      wave = next;
      events.push({ type: "wave", wave });
    }
  }

  return { ...base, spawned, nextId, lastText, wave, spawnInMs, events };
}

/** One key press. */
export function keyWordRain(state: WordRainState, ch: string): WordRainState {
  if (state.status === "over" || isBlank(ch)) return state.events.length === 0 ? state : { ...state, events: [] };

  const events: WordRainEvent[] = [];
  let target = state.targetId === null ? undefined : state.words.find((w) => w.id === state.targetId);
  if (!target) {
    target = state.words.find((w) => w.typed === 0 && w.text[0] === ch);
    if (target) events.push({ type: "lock", id: target.id });
  }

  if (!target || target.text[target.typed] !== ch) {
    return { ...state, combo: 1, mistakes: state.mistakes + 1, events: [{ type: "wrong" }] };
  }

  const hit: FallingWord = { ...target, typed: target.typed + 1, earned: target.earned + state.combo };
  events.push({ type: "hit", id: hit.id });
  const score = state.score + state.combo;
  const letters = state.letters + 1;

  if (hit.typed < hit.text.length) {
    return { ...state, words: state.words.map((w) => (w.id === hit.id ? hit : w)), targetId: hit.id, score, letters, events };
  }

  events.push({ type: "clear", id: hit.id, text: hit.text, x: hit.x, y: hit.y, points: hit.earned });
  const combo = state.combo + 1;
  return {
    ...state,
    words: state.words.filter((w) => w.id !== hit.id),
    targetId: null,
    score,
    letters,
    combo,
    bestCombo: Math.max(state.bestCombo, combo),
    cleared: state.cleared + 1,
    events,
  };
}
