/**
 * The practice Vim: a modal editor as a pure machine (docs/VIM.md). `createVim` makes a state, `press` gives
 * the next one for one key, `run` for a text of keys. Real Vim is the judge of what they do.
 */
import { parseKeys } from "./keys";
import { parseMarked } from "./marked";
import { press } from "./press";
import { showCursor } from "./scroll";
import { newEd, type Ed } from "./state";
import type { Pos, Pressed, Register, VimEvent, VimOptions, VimState } from "./types";

export * from "./types";
export { formatKeys, isTextKey, parseKeys } from "./keys";
export { formatMarked, parseMarked } from "./marked";
export { press } from "./press";

/** A state in Normal mode. A text may carry its cursor as "▮". */
export function createVim(start: string | { lines: readonly string[]; cursor: Pos }, options: Partial<VimOptions> = {}): VimState {
  const { lines, cursor } = typeof start === "string" ? parseMarked(start) : start;
  const ed = newEd(lines, cursor ?? { line: 0, col: 0 }, options);
  showCursor(ed as Ed);
  return ed as unknown as VimState;
}

/** Presses the keys of a text one after the other ("ciwnew<Esc>") and collects all events. */
export function run(state: VimState, keys: string): Pressed {
  const events: VimEvent[] = [];
  let now = state;
  for (const key of parseKeys(keys)) {
    const next = press(now, key);
    now = next.state;
    for (const event of next.events) events.push(event);
  }
  return { state: now, events };
}

/** What a register holds; an empty text when it holds nothing. */
export function registerOf(state: VimState, name: string): Register {
  const slot = state.registers[name === "*" ? "+" : name.toLowerCase()];
  return slot ? { text: slot.text, kind: slot.kind } : { text: "", kind: "char" };
}
