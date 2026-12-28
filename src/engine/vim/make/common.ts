/** What the makers of practice share: texts, places in them, and playing keys. */
import type { Scene } from "@/content/vim/scenes";
import type { MarkedText, VimTask } from "@/content/vim/types";
import type { Rng } from "@/engine/rng";
import { formatMarked, parseKeys, press, type Pos, type VimEvent, type VimKey, type VimState } from "../index";
import { startTask } from "../task";
import { charClass, indentLen } from "../text";

export type Met = ReadonlySet<string>;

/** How often a maker tries again when a text does not fit a command. */
export const TRIES = 60;

/** The first answer that is not null. */
export function firstOf<T>(times: number, make: () => T | null): T | null {
  for (let i = 0; i < times; i++) {
    const made = make();
    if (made !== null) return made;
  }
  return null;
}

export interface Played {
  state: VimState;
  events: readonly VimEvent[];
  /** Every command worked, and the last one is finished. */
  fine: boolean;
}

export function play(from: VimState, keys: string | readonly VimKey[]): Played {
  let state = from;
  const events: VimEvent[] = [];
  for (const key of typeof keys === "string" ? parseKeys(keys) : keys) {
    const pressed = press(state, key);
    state = pressed.state;
    events.push(...pressed.events);
  }
  const failed = events.some((e) => e.type === "command" && e.failed);
  return { state, events, fine: !failed && state.pending === "" && state.prompt === "" };
}

/** The box as a learner gets it for an item. */
export const begin = (item: Pick<VimTask, "start" | "before">): VimState => startTask(item);

export const mark = (state: Pick<VimState, "lines" | "cursor">): MarkedText => formatMarked(state.lines, state.cursor);

export const sameLines = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((line, i) => line === b[i]);

/** A place in a text with what stands around it. Columns are counted from 0, and `to` is the last one of its word. */
export interface Spot {
  lines: readonly string[];
  line: number;
  col: number;
  row: string;
  ch: string;
  /** 0: a blank or nothing. 1: a sign. 2: a letter, a digit or "_". */
  kind: number;
  word: { from: number; to: number };
  /** All up to the next blank. */
  big: { from: number; to: number };
  indent: number;
}

export function spotAt(lines: readonly string[], { line, col }: Pos): Spot {
  const row = lines[line];
  const kind = charClass(row[col] ?? "");
  const run = (same: (ch: string) => boolean) => {
    let from = col;
    let to = col;
    while (from > 0 && same(row[from - 1])) from--;
    while (to + 1 < row.length && same(row[to + 1])) to++;
    return { from, to };
  };
  return { lines, line, col, row, ch: row[col] ?? "", kind, word: run((ch) => charClass(ch) === kind), big: run((ch) => (charClass(ch) === 0) === (kind === 0)), indent: indentLen(row) };
}

/** All places of a text in a chance order. Empty lines have none. */
export function places(rng: Rng, lines: readonly string[]): Pos[] {
  return rng.shuffle(lines.flatMap((row, line) => Array.from({ length: row.length }, (_, col) => ({ line, col }))));
}

/** Where words of letters begin. */
export function wordStarts(lines: readonly string[]): Pos[] {
  return lines.flatMap((row, line) => Array.from(row.matchAll(/[A-Za-z]{2,}/g), (m) => ({ line, col: m.index })));
}

/** Some lines of a text that stand together, never with an empty one at an end. */
export function crop(rng: Rng, { lines }: Scene, size: number): string[] {
  if (lines.length <= size) return [...lines];
  const from = rng.int(lines.length - size + 1);
  const part = lines.slice(from, from + size);
  while (part[0] === "") part.shift();
  while (part.at(-1) === "") part.pop();
  return part;
}

/** A line of a bank with its one place that is wrong. */
export interface Cut {
  before: string;
  old: string;
  new: string;
  after: string;
}

export function cut(line: string): Cut {
  const found = /^(.*)«([^|]*)\|([^»]*)»(.*)$/.exec(line);
  if (!found) throw new Error(`No «old|new» in: ${line}`);
  return { before: found[1], old: found[2], new: found[3], after: found[4] };
}
export const oldLine = (c: Cut): string => c.before + c.old + c.after;
export const newLine = (c: Cut): string => c.before + c.new + c.after;

/** Whether a line of a bank is code, so that code stands beside code. */
export const isCode = (line: string): boolean => /[;{}<>=]|\w\(|^\s*(?:#|\/\/|import|for \w+ in|while|if)\b|^\s+\S|:$/.test(line);

const NUMBERS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
export const numberWord = (n: number): string => NUMBERS[n] ?? String(n);

const SIGNS: Readonly<Record<string, string>> = {
  ",": "comma", ".": "full stop", ";": "semicolon", ":": "colon", "(": "opening bracket", ")": "closing bracket", "=": "equals sign", '"': "quote", "'": "single quote",
  "!": "exclamation mark", "?": "question mark", "{": "opening brace", "}": "closing brace", "[": "opening square bracket", "]": "closing square bracket", "-": "hyphen", "/": "slash", "<": "<", ">": ">",
};
/** "comma", or "letter k". Null for what has no plain name. */
export function signName(ch: string): string | null {
  if (/[a-z]/.test(ch)) return `letter ${ch}`;
  return SIGNS[ch] ?? null;
}

/** A small number that stands for a text, for ids. */
export function shortHash(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

export const small = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);
export const unique = <T>(xs: readonly T[]): T[] => [...new Set(xs)];
