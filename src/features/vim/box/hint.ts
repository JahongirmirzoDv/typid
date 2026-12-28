/** Which key to light on the picture of the keyboard, and the finger that presses it. */
import { fingerLabel, keyName, locate, shiftSideFor, type SixFinger } from "@/content/keyboard";
import { fingerOfCode, SIX_KEY_ALTERNATE_FINGER } from "@/content/keys";
import type { Layout } from "@/content/types";
import type { VimKey } from "@/engine/vim/types";

export interface FingerHint {
  codes: string[];
  say: string;
}

const CODES: Readonly<Record<string, string>> = { "<Esc>": "Escape", "<CR>": "Enter", "<BS>": "Backspace", "<Tab>": "Tab", " ": "Space" };

/** Null when the key is not on the picture, or the learner's layout cannot type it. */
export function fingerHint(layout: Layout, key: VimKey, six: SixFinger = "right"): FingerHint | null {
  const chord = /^<C-(.)>$/u.exec(key)?.[1];
  const char = chord ?? key;
  const named = CODES[key];
  const at = named ? null : locate(layout, char);
  const code = named ?? at?.key.code;
  if (!code) return null;

  const finger = code === "Digit6" && six === "left" ? SIX_KEY_ALTERNATE_FINGER : fingerOfCode(code);
  if (!finger) return null;
  const withFinger = finger.endsWith("thumb") ? "your thumb" : `your ${fingerLabel(finger)}`;
  if (chord) return { codes: ["ControlLeft", code], say: `Hold Ctrl, then press ${chord} with ${withFinger}.` };

  const side = named ? null : shiftSideFor(layout, char, six);
  if (side === null) return { codes: [code], say: `Press ${named ? keyName(layout, code) : char} with ${withFinger}.` };
  return {
    codes: [code, side === "left" ? "ShiftLeft" : "ShiftRight"],
    say: `Hold the ${side} Shift, then press ${keyName(layout, code)} with ${withFinger}.`,
  };
}

const isLetter = (ch: string) => /^[a-z0-9]$/i.test(ch);

/**
 * Whether a character stands on another key than in the picture. `seen` holds those that the learner's own keyboard has
 * already typed with a key where the layout has something else.
 */
export function isElsewhere(key: VimKey, seen: ReadonlySet<string>): boolean {
  if (seen.size === 0 || [...key].length > 1) return false;
  if (isLetter(key)) return seen.has(key.toLowerCase());
  return key !== " " && [...seen].some((ch) => !isLetter(ch));
}
