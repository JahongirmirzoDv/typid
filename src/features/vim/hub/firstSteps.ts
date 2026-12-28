/** The box on the front page: change one word, then let the dot do it twice more. Pure. */
import { parseKeys } from "@/engine/vim/keys";
import type { VimKey, VimState } from "@/engine/vim/types";

export const START = "Paint the door ▮green.\nPaint the gate green.\nPaint the wall green.";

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

export interface FirstPlace {
  /** Which step is next. As many as there are: all done. */
  step: number;
  /** Which of its keys is next. */
  at: number;
}

export const begin = (): FirstPlace => ({ step: 0, at: 0 });

/** How many lines have another colour than green now. Whatever word the learner took is right. */
function changed(state: VimState): number {
  let n = 0;
  for (const noun of ["door", "gate", "wall"]) {
    const word = new RegExp(`^Paint the ${noun} (\\S+)\\.$`).exec(state.lines[n] ?? "")?.[1];
    if (!word || word === "green") break;
    n++;
  }
  return n;
}

export function take(place: FirstPlace, key: VimKey, before: VimState, after: VimState): FirstPlace {
  if (after.mode === "normal" && after.pending === "") {
    const step = changed(after);
    if (step !== place.step) return { step, at: 0 };
  }
  if (place.step >= STEPS.length) return place;
  const keys = parseKeys(STEPS[place.step].keys);
  if (key === keys[place.at]) return { ...place, at: place.at + 1 };
  // Their own word, or a slip in it: Esc still comes last.
  if (before.mode === "insert" && after.mode === "insert") return place;
  return { ...place, at: key === keys[0] ? 1 : 0 };
}
