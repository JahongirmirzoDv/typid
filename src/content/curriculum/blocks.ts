/**
 * Small constructors for the steps that are written by hand rather than
 * generated: explanation cards and their blocks, press steps, and the
 * blank-keyboard rounds. They only save typing; they add no rules.
 */
import { SPECIAL_KEY_BY_CODE, instructionForCode, reachForCode } from "@/content/keyboard";
import type { Finger, Layout } from "@/content/types";
import { LAYOUT, type Draft } from "./teach";
import type { Block, EditorStep, EditorTask, FingerStep, PlaceStep, PressStep, ReadStep } from "./types";

export const p = (text: string): Block => ({ type: "p", text });
export const tip = (text: string): Block => ({ type: "tip", text });
export const list = (...items: string[]): Block => ({ type: "list", items });
export const keycaps = (...keys: string[]): Block => ({ type: "keys", keys });

/** A keyboard picture with the given key codes marked. One picture shows one part of the keyboard. */
export const keyboard = (highlight: readonly string[], caption: string, opts: { fingerColors?: boolean } = {}): Block => ({
  type: "keyboard",
  highlight: [...highlight],
  caption,
  ...opts,
});

export const hands = (highlight: readonly Finger[], caption: string): Block => ({
  type: "hands",
  highlight: [...highlight],
  caption,
});

export const read = (title: string, instruction: string, ...blocks: Block[]): Draft<ReadStep> => ({
  kind: "read",
  title,
  instruction,
  blocks,
});

export const press = (title: string, instruction: string, codes: readonly string[]): Draft<PressStep> => ({
  kind: "press",
  title,
  instruction,
  codes: [...codes],
});

export const place = (title: string, instruction: string, keys: readonly string[]): Draft<PlaceStep> => ({
  kind: "place",
  title,
  instruction,
  keys: [...keys],
});

export const finger = (title: string, instruction: string, keys: readonly string[]): Draft<FingerStep> => ({
  kind: "finger",
  title,
  instruction,
  keys: [...keys],
});

export const editor = (title: string, instruction: string, ...tasks: EditorTask[]): Draft<EditorStep> => ({
  kind: "editor",
  title,
  instruction,
  tasks,
});

export const task = (start: string, goal: string, keys: string[], explain: string): EditorTask => ({
  start,
  goal,
  keys,
  explain,
});

/** What a special key does, in the words of `keyboard.ts`. */
export const does = (code: string): string => SPECIAL_KEY_BY_CODE.get(code)?.does ?? "";
/** How to press a key, in the words of `keyboard.ts`. */
export const how = (code: string, layout: Layout = LAYOUT): string => instructionForCode(layout, code);
/** Where a key is, in the words of `keyboard.ts`. */
export const where = (code: string, layout: Layout = LAYOUT): string => reachForCode(layout, code).text;
