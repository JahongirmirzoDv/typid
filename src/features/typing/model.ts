import type { WordState } from "@/engine/types";

export type LetterState = "pending" | "correct" | "incorrect" | "extra" | "mark";

export interface LetterView {
  text: string;
  state: LetterState;
}

export interface WordView {
  letters: LetterView[];
  /** How many of the letters can hold the caret (excludes the Enter mark). */
  typeable: number;
  /** True when the word was submitted wrong and should be underlined. */
  error: boolean;
}

/** The mark drawn after a word that must be followed by Enter. */
export const ENTER_MARK = "↵";

/**
 * What to draw for one word. Pure, so the rules for colouring letters can be
 * tested without a browser. `blind` hides every sign of a mistake.
 */
export function letterModel(w: WordState, blind: boolean): WordView {
  const letters: LetterView[] = [];
  const n = Math.max(w.target.length, w.typed.length);
  for (let i = 0; i < n; i++) {
    if (i >= w.target.length) {
      letters.push({ text: w.typed[i], state: blind ? "correct" : "extra" });
    } else if (i >= w.typed.length) {
      letters.push({ text: w.target[i], state: "pending" });
    } else {
      const right = w.typed[i] === w.target[i];
      letters.push({ text: w.target[i], state: right || blind ? "correct" : "incorrect" });
    }
  }
  const typeable = letters.length;
  if (w.sep === "\n") letters.push({ text: ENTER_MARK, state: "mark" });
  return { letters, typeable, error: !blind && w.committed && w.typed !== w.target };
}
