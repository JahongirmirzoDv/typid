/**
 * Climber: every correct character is one step up a wall of text, a mistake
 * drops you to the last checkpoint, and lava rises from below. Pure model; the
 * view only draws it.
 *
 * Heights are counted in characters: `pos` is the climber, `lava` the surface
 * of the lava (it starts below zero, which gives a head start).
 */
import type { Rng } from "@/engine/rng";
import { letterGroup, lowerLetters, wordsOf } from "./shared";

export const CLIMBER = {
  /** A checkpoint every this many characters. */
  checkpointEvery: 10,
  /** Where the lava starts, in steps. */
  lavaStart: -12,
  /** Steps per second before the first checkpoint. */
  lavaSpeed: 0.8,
  /** The lava gets this much faster with every checkpoint reached. */
  lavaRamp: 1.03,
  /** Height at which letter groups give way to real words. */
  wordsFrom: 60,
  /** Height at which capitals and punctuation join in. */
  sentencesFrom: 200,
  /** Characters of text kept ready above the climber. */
  ahead: 120,
} as const;

/** Marks that can follow a word. */
const TRAILING = [",", ".", "?", "!", ";", ":"];
const CAPITAL_SHARE = 0.35;
const MARK_SHARE = 0.25;

export interface ClimberConfig {
  /** The lower-case letters the learner may be asked to type. */
  letters: readonly string[];
  /** Capital letters that were taught; empty leaves capitals out. */
  capitals: readonly string[];
  /** Punctuation that was taught; empty leaves it out. */
  punctuation: readonly string[];
  /** Words to choose from. Only those spelled with `letters` are used. */
  words: readonly string[];
}

export interface ClimberBank {
  letters: readonly string[];
  capitals: ReadonlySet<string>;
  marks: readonly string[];
  words: readonly string[];
}

export type ClimberZone = "letters" | "words" | "sentences";

export type ClimberEvent =
  | { type: "step"; height: number }
  | { type: "checkpoint"; height: number }
  /** A wrong key. `from` equals `to` when it was pressed at a checkpoint. */
  | { type: "fall"; from: number; to: number }
  | { type: "over" };

export interface ClimberState {
  status: "playing" | "over";
  bank: ClimberBank;
  /** The wall, bottom first. It grows as the climber nears its end. */
  text: string;
  /** Characters typed: where the climber stands. */
  pos: number;
  /** The highest `pos` so far. This is the score. */
  peak: number;
  score: number;
  lava: number;
  /** Correct keys pressed. */
  steps: number;
  mistakes: number;
  elapsedMs: number;
  /** What happened in the latest call, for sounds and effects. */
  events: readonly ClimberEvent[];
}

/** The checkpoint at or below a height. */
export function checkpointBelow(pos: number): number {
  return Math.floor(Math.max(0, pos) / CLIMBER.checkpointEvery) * CLIMBER.checkpointEvery;
}

/** Lava speed in steps per second once `checkpoints` checkpoints have been reached. */
export function lavaSpeed(checkpoints: number): number {
  return CLIMBER.lavaSpeed * CLIMBER.lavaRamp ** Math.max(0, checkpoints);
}

/** What the wall is made of at a height. */
export function zoneAt(height: number): ClimberZone {
  if (height < CLIMBER.wordsFrom) return "letters";
  return height < CLIMBER.sentencesFrom ? "words" : "sentences";
}

function makeBank(config: ClimberConfig): ClimberBank {
  const letters = lowerLetters(config.letters);
  return {
    letters,
    capitals: new Set(config.capitals.filter((c) => c.length === 1 && c >= "A" && c <= "Z")),
    marks: TRAILING.filter((m) => config.punctuation.includes(m)),
    words: wordsOf(config.words, letters, 2, 9),
  };
}

/** The next thing to climb at this height: a letter group, a word, or a word dressed as part of a sentence. */
function token(bank: ClimberBank, height: number, rng: Rng): string {
  const zone = zoneAt(height);
  if (zone === "letters" || bank.words.length === 0) {
    const longest = zone === "letters" ? 4 : 5;
    return letterGroup(bank.letters, 2 + rng.int(longest - 1), rng);
  }
  let word = rng.pick(bank.words);
  if (zone === "sentences") {
    const capital = word[0].toUpperCase();
    if (bank.capitals.has(capital) && rng.next() < CAPITAL_SHARE) word = capital + word.slice(1);
    if (bank.marks.length > 0 && rng.next() < MARK_SHARE) word += rng.pick(bank.marks);
  }
  return word;
}

/** Adds text until the wall is at least `until` characters high. Every token is followed by a space. */
function extend(text: string, bank: ClimberBank, until: number, rng: Rng): string {
  if (bank.letters.length === 0) return text;
  let out = text;
  let last = "";
  while (out.length < until) {
    let next = token(bank, out.length, rng);
    // The same token twice running reads like a stutter; one more try is enough.
    if (next === last) next = token(bank, out.length, rng);
    out += `${next} `;
    last = next;
  }
  return out;
}

export function createClimber(config: ClimberConfig, rng: Rng): ClimberState {
  const bank = makeBank(config);
  return {
    status: "playing",
    bank,
    text: extend("", bank, CLIMBER.ahead * 2, rng),
    pos: 0,
    peak: 0,
    score: 0,
    lava: CLIMBER.lavaStart,
    steps: 0,
    mistakes: 0,
    elapsedMs: 0,
    events: [],
  };
}

/** Moves time on: the lava rises, and the wall grows when the climber nears its top. */
export function stepClimber(state: ClimberState, dtMs: number, rng: Rng): ClimberState {
  if (state.status === "over") return state.events.length === 0 ? state : { ...state, events: [] };
  const dt = Math.max(0, dtMs);
  const checkpoints = Math.floor(state.peak / CLIMBER.checkpointEvery);
  const lava = state.lava + (lavaSpeed(checkpoints) * dt) / 1000;
  const text =
    state.text.length - state.pos < CLIMBER.ahead
      ? extend(state.text, state.bank, state.pos + CLIMBER.ahead * 2, rng)
      : state.text;
  const next = { ...state, lava, text, elapsedMs: state.elapsedMs + dt };
  if (lava >= state.pos) return { ...next, status: "over", events: [{ type: "over" }] };
  return { ...next, events: [] };
}

/** One key press. Space is a step like any other character; Enter is not part of the wall. */
export function keyClimber(state: ClimberState, ch: string): ClimberState {
  const idle = state.status === "over" || ch === "\n" || ch === "\r" || ch === "\t" || state.pos >= state.text.length;
  if (idle) return state.events.length === 0 ? state : { ...state, events: [] };

  if (ch !== state.text[state.pos]) {
    const to = checkpointBelow(state.pos);
    return { ...state, pos: to, mistakes: state.mistakes + 1, events: [{ type: "fall", from: state.pos, to }] };
  }

  const pos = state.pos + 1;
  const peak = Math.max(state.peak, pos);
  const events: ClimberEvent[] = [{ type: "step", height: pos }];
  if (pos % CLIMBER.checkpointEvery === 0) events.push({ type: "checkpoint", height: pos });
  return { ...state, pos, peak, score: peak, steps: state.steps + 1, events };
}
