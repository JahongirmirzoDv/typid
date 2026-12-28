/**
 * Contracts for keyboard content. `keys.ts` is the single source of truth for
 * every physical key: the on-screen keyboard, the hands, teaching cards, recall
 * exercises and the coverage check are all generated from it.
 */

export type Hand = "left" | "right";
export type FingerName = "pinky" | "ring" | "middle" | "index" | "thumb";
/** For example "left-index". */
export type Finger = `${Hand}-${FingerName}`;

export const FINGERS: readonly Finger[] = [
  "left-pinky",
  "left-ring",
  "left-middle",
  "left-index",
  "left-thumb",
  "right-thumb",
  "right-index",
  "right-middle",
  "right-ring",
  "right-pinky",
];

/** Rows of the main block, top to bottom. */
export type Row = "function" | "number" | "top" | "home" | "bottom" | "modifier";

/**
 * - `char`: prints a character that depends on the layout (letters, digits, symbols).
 * - `space`: the space bar.
 * - `action`: does something instead of printing (Enter, Backspace, Tab, Esc, arrows…).
 * - `modifier`: held with another key (Shift, Ctrl, Alt, Meta, Caps Lock).
 */
export type KeyKind = "char" | "space" | "action" | "modifier";

export interface KeyDef {
  /** `KeyboardEvent.code`, e.g. "KeyE", "ShiftLeft", "Digit4". */
  code: string;
  row: Row;
  /** Left edge in key units on an ANSI keyboard (a letter key is 1 unit wide). */
  x: number;
  /** Width in key units. */
  w: number;
  kind: KeyKind;
  /** The touch-typing finger for this key. */
  finger: Finger;
  hand: Hand;
  /** Code of the home-row key this finger rests on; `null` for thumbs. */
  homeCode: string | null;
  /** Legend for non-character keys ("Tab", "Shift"); empty for character keys. */
  label: string;
  /** True for the two keys with a tactile bump (F and J positions). */
  bump?: boolean;
}

export type LayoutId = "qwerty" | "qwerty-uk" | "dvorak" | "colemak" | "colemak-dh" | "workman";

export interface Layout {
  id: LayoutId;
  name: string;
  /**
   * Set for a layout that only keyboards of the ISO shape have: a tall Enter
   * and an extra key beside the left Shift. Such a layout is always drawn and
   * taught in that shape. Without it the learner's own setting decides.
   */
  shape?: "iso";
  /** Physical key code -> [character, character with Shift]. Covers every `char` key. */
  chars: Readonly<Record<string, readonly [string, string]>>;
}

/** Where a character lives on a layout. */
export interface KeyLocation {
  key: KeyDef;
  /** True when the character needs Shift. */
  shift: boolean;
}

/**
 * Every character a learner must be able to type: 94 printable ASCII characters.
 * A UK keyboard types £ and ¬ too; the course teaches neither.
 */
export const PRINTABLE =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789`~!@#$%^&*()-_=+[]{}\\|;:'\",.<>/?";
