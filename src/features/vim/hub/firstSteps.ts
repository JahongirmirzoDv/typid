/** The box on the front page: change one word, then let the dot do it twice more. Pure. */
import { parseKeys } from "@/engine/vim/keys";
import type { VimKey, VimState } from "@/engine/vim/types";

/** Six letters, so that j comes down inside it also when the learner took a longer word than blue. */
const OLD = "yellow";
const NOUNS = ["door", "gate", "wall"];
const LINES = NOUNS.map((noun) => `Paint the ${noun} ${OLD}.`);
/** The columns of the colour. */
const FIRST = LINES[0].indexOf(OLD);
const LAST = FIRST + OLD.length - 1;
/** The old colour, or what is left of it when letters were taken out. */
const NO_NEW = new RegExp(`^${[...OLD].map((letter) => `${letter}?`).join("")}$`);

export const START = LINES.join("\n").replace(OLD, `▮${OLD}`);

export interface FirstStep {
  /** `backticks` are keys. */
  say: string;
  keys: string;
}

export const STEPS: readonly FirstStep[] = [
  { say: "The door should be blue. Press `ciw` (change inside word), type blue, and press `Esc`.", keys: "ciwblue<Esc>" },
  { say: "The gate too. Press `j` to go down one line, then `.` to do the same again.", keys: "j." },
  { say: "And the wall. `j` and `.` once more.", keys: "j." },
];
export const DONE = "Three changes, and you typed the word once. That is what Vim feels like.";
export const LOST = "Not quite. Press Start again.";

export interface FirstPlace {
  /** Which step is next. As many as there are: all done. */
  step: number;
  /** Which of its keys is next. */
  at: number;
  /** The keys of the step no longer lead on from here. */
  lost: boolean;
}

export const begin = (): FirstPlace => ({ step: 0, at: 0, lost: false });

/** The colour on a line, however far it is typed. Null when something else has changed there. */
function colourOn(state: VimState, line: number): string | null {
  const colour = new RegExp(`^Paint the ${NOUNS[line]} (\\S*)\\.$`).exec(state.lines[line] ?? "")?.[1] ?? null;
  // The new word was typed beside the old one.
  return colour !== OLD && colour?.includes(OLD) ? null : colour;
}

/** How many lines have another colour than at the start. Whatever word the learner took is right. */
function changed(state: VimState): number {
  const next = NOUNS.findIndex((_, line) => NO_NEW.test(colourOn(state, line) ?? ""));
  return next < 0 ? NOUNS.length : next;
}

/** Whether the keys of a step do what they should from here. */
function leadsOn(step: number, state: VimState): boolean {
  if (step >= STEPS.length || state.pending !== "") return true;
  const { mode, lines, cursor } = state;
  const rest = (from: number) => lines.length === LINES.length && LINES.slice(from).every((line, i) => lines[from + i] === line);
  if (mode === "insert") return rest(step + 1) && ![null, OLD].includes(colourOn(state, step));
  if (mode !== "normal" || !rest(step)) return false;
  return cursor.line === step - 1 || (cursor.line === step && cursor.col >= FIRST && cursor.col <= LAST);
}

export function take(place: FirstPlace, key: VimKey, before: VimState, after: VimState): FirstPlace {
  const resting = after.mode === "normal" && after.pending === "";
  const step = resting ? changed(after) : place.step;
  const lost = !leadsOn(step, after);
  if (step >= STEPS.length) return { step, at: 0, lost };
  // After the j, or another way down, the dot is next.
  if (resting) return { step, at: step > 0 && after.cursor.line === step ? 1 : 0, lost };
  const keys = parseKeys(STEPS[step].keys);
  if (key === keys[place.at]) return { step, at: place.at + 1, lost };
  // Their own word, or a slip in it: Esc still comes last.
  if (before.mode === "insert" && after.mode === "insert") return { ...place, lost };
  return { step, at: key === keys[0] ? 1 : 0, lost };
}
