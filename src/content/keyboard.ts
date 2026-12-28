/**
 * Pure helpers that combine the physical keys (`keys.ts`) with a layout
 * (`layouts/*.ts`): where a character is, which finger and which Shift key type
 * it, how to reach it from the home row, and one sentence that teaches it.
 *
 * Everything a lesson, a quiz or the on-screen keyboard says about a key comes
 * from here, so the wording stays the same across the site.
 *
 * One key has a finger the learner chooses: 6 (see `SixFinger`). The helpers
 * that speak of a finger, a hand, a Shift key or a reach take that choice as
 * their last argument, so that 6 and the ^ above it are taught the same way.
 */
import {
  CLUSTER_KEY_BY_CODE,
  EXTRA_KEY,
  HOME_CODE_BY_FINGER,
  KEYS,
  KEY_BY_CODE,
  NAV_KEYS,
  NUMPAD_HOME_CODES,
  NUMPAD_KEYS,
  ROW_ORDER,
  SIX_KEY_ALTERNATE_FINGER,
  keyOn,
  keysOf,
  rowKeys,
  type ClusterKey,
} from "./keys";
import type { Finger, Hand, KeyDef, KeyLocation, Layout, Row } from "./types";

/** Which of the two Shift keys: the one under the left pinky or the right pinky. */
export type ShiftSide = "left" | "right";

/**
 * Which index finger presses the 6 key: the learner's "Finger for 6" setting
 * (`sixFinger` in `src/store/settings.ts`). The keys are drawn for the right
 * one, and that is what every helper here assumes when it is not told. With
 * "left", the 6 key belongs to the left index finger: it is reached from that
 * finger's home key, and the character above it (^) takes the right Shift.
 */
export type SixFinger = "left" | "right";

/** A direction on the keyboard, for neighbour questions. */
export type Direction = "up" | "down" | "left" | "right";

/** Where a key is relative to the home key of its finger. */
export interface Reach {
  /**
   * The character on the home key of this key's finger in the given layout,
   * upper case for letters ("D", ";"); `null` for thumbs and keys with no home key.
   */
  homeChar: string | null;
  /** True when the key is itself a home key. */
  isHome: boolean;
  /** For example "home key", "up from D", "two rows up and left from J". Empty for an unknown key. */
  text: string;
}

/** A key that does something instead of printing, explained for a beginner. */
export interface SpecialKey {
  /** `KeyboardEvent.code`. */
  code: string;
  /** What to call the key in a sentence: "Left Shift", "Caps Lock", "Up arrow". */
  name: string;
  /** What the key does and when to use it, in one or two plain sentences. */
  does: string;
}

/**
 * How far each row sits to the right of the home row, in key units, when you
 * follow one finger's column: the top row is a quarter key to the left, the
 * number row three quarters, the bottom row half a key to the right. Subtract
 * it from a key's centre to compare columns across rows. The function row
 * lines up with the number row and the modifier row with the bottom row.
 */
export const ROW_STAGGER: Readonly<Record<Row, number>> = {
  function: -0.75,
  number: -0.75,
  top: -0.25,
  home: 0,
  bottom: 0.5,
  modifier: 0.5,
};

/**
 * The theme colour token for each finger ("finger-1" … "finger-4",
 * "finger-thumb"). The two hands mirror each other, so both pinkies share a
 * colour, both ring fingers, and so on; both thumbs share "finger-thumb".
 */
export const FINGER_TOKEN: Readonly<Record<Finger, string>> = {
  "left-pinky": "finger-1",
  "left-ring": "finger-2",
  "left-middle": "finger-3",
  "left-index": "finger-4",
  "left-thumb": "finger-thumb",
  "right-thumb": "finger-thumb",
  "right-index": "finger-4",
  "right-middle": "finger-3",
  "right-ring": "finger-2",
  "right-pinky": "finger-1",
};

const SAME_AS_WINDOWS = "Works like the left Windows key. On a Mac this is the right Command key.";
const NO_JOB = "Has no job of its own in most programs. Some programs and laptops give it one.";

/** Name and description for every key in `SPECIAL_KEYS`, by key code. */
const DESCRIBED: Readonly<Record<string, readonly [name: string, does: string]>> = {
  Escape: ["Esc", "Cancels or closes what is open, like a menu or a pop-up. Press it when you want to back out."],
  F1: ["F1", "Opens help in most programs. Press it when you are stuck and want to read how something works."],
  F2: ["F2", "Renames the selected file or folder on Windows. Press it instead of looking for Rename in a menu."],
  F3: ["F3", "Opens search, or jumps to the next match, in many programs. Use it to look for a word on a page."],
  F4: ["F4", "Does little on its own. With Alt held down, Alt + F4 closes the window you are in on Windows."],
  F5: ["F5", "Reloads the page in a web browser. Press it when a page looks stuck or out of date."],
  F6: ["F6", "Jumps to the address bar in most web browsers, so you can type a new address."],
  F7: ["F7", "Starts the spelling check in some writing programs. Many programs do not use it."],
  F8: ["F8", NO_JOB],
  F9: ["F9", NO_JOB],
  F10: ["F10", "Moves to the menu bar in many Windows programs, so you can open menus without the mouse."],
  F11: ["F11", "Switches a web browser to full screen. Press it again to leave full screen."],
  F12: ["F12", "Opens the developer tools in a web browser. You only need it if you build web pages."],
  Backspace: [
    "Backspace",
    "Deletes the character to the left of the cursor. Use it to fix a mistake you have just typed.",
  ],
  Tab: [
    "Tab",
    "Jumps to the next box in a form, or indents a line in a text editor. Use it to move on without the mouse.",
  ],
  CapsLock: [
    "Caps Lock",
    "Turns capital letters on until you press it again. Use Shift for one capital, and Caps Lock only for a long run of them.",
  ],
  Enter: [
    "Enter",
    "Starts a new line, or sends what you have typed. Press it at the end of a paragraph or to say yes to a choice.",
  ],
  ShiftLeft: [
    "Left Shift",
    "Hold it to type a capital letter or the upper symbol on a key. Use it for keys your right hand presses.",
  ],
  ShiftRight: [
    "Right Shift",
    "Hold it to type a capital letter or the upper symbol on a key. Use it for keys your left hand presses.",
  ],
  ControlLeft: [
    "Left Ctrl",
    "Hold it with another key for a shortcut, like Ctrl + C to copy and Ctrl + V to paste. On a Mac, most shortcuts use Command instead.",
  ],
  MetaLeft: [
    "Left Windows key",
    "Opens the Start menu on Windows. On a Mac this is the Command key, held with another key for shortcuts like Command + C to copy.",
  ],
  AltLeft: [
    "Left Alt",
    "Hold it with another key for a shortcut, like Alt + Tab to switch windows. On a Mac this key is called Option.",
  ],
  Space: ["Space", "Makes a space. Tap it once between words."],
  AltRight: [
    "Right Alt",
    "Works like the left Alt key. On some keyboards it is marked AltGr and types extra symbols.",
  ],
  MetaRight: ["Right Windows key", SAME_AS_WINDOWS],
  ContextMenu: [
    "Menu",
    "Opens the same menu as a right click, for whatever is selected. Use it to reach that menu without the mouse.",
  ],
  ControlRight: ["Right Ctrl", "Works like the left Ctrl key. Use it for shortcuts with keys your left hand presses."],
  Insert: ["Insert", "Switches between adding new text and typing over old text. You will rarely need it."],
  Home: ["Home", "Moves the cursor to the start of the line. Use it instead of holding the left arrow."],
  PageUp: ["Page Up", "Moves up one screen. Use it to read back through a long page."],
  Delete: [
    "Delete",
    "Deletes the character to the right of the cursor. Use it to remove text that comes after the cursor.",
  ],
  End: ["End", "Moves the cursor to the end of the line. Use it instead of holding the right arrow."],
  PageDown: ["Page Down", "Moves down one screen. Use it to read on through a long page."],
  ArrowUp: ["Up arrow", "Moves the cursor up one line. Use it to go back to a line above without the mouse."],
  ArrowLeft: [
    "Left arrow",
    "Moves the cursor one character to the left. Use it to step back to a mistake without deleting anything.",
  ],
  ArrowDown: ["Down arrow", "Moves the cursor down one line. Use it to go to a line below without the mouse."],
  ArrowRight: [
    "Right arrow",
    "Moves the cursor one character to the right. Use it to step forward without typing anything.",
  ],
  NumLock: [
    "Num Lock",
    "Switches the number pad between typing numbers and moving the cursor. Keep it on when you type numbers.",
  ],
  NumpadEnter: [
    "Enter on the number pad",
    "Works like the main Enter key. Use it to finish a number without leaving the number pad.",
  ],
};

/**
 * Every key that does something instead of printing a character: the action
 * and modifier keys of the main block and the space bar (in `KEYS` order), the
 * navigation keys, then Num Lock and the number-pad Enter. Each has a name and
 * a beginner's description of what it does and when to use it.
 */
export const SPECIAL_KEYS: readonly SpecialKey[] = [
  ...KEYS.filter((k) => k.kind !== "char").map((k) => k.code),
  ...NAV_KEYS.map((k) => k.code),
  "NumLock",
  "NumpadEnter",
].map((code) => ({ code, name: DESCRIBED[code][0], does: DESCRIBED[code][1] }));

/** Looks up a `SPECIAL_KEYS` record by key code. */
export const SPECIAL_KEY_BY_CODE: ReadonlyMap<string, SpecialKey> = new Map(SPECIAL_KEYS.map((k) => [k.code, k]));

const NAV_CODES: ReadonlySet<string> = new Set(NAV_KEYS.map((k) => k.code));

/** Character -> location, built once per layout. */
const LOCATIONS = new WeakMap<Layout, Map<string, KeyLocation>>();

function locationsOf(layout: Layout): Map<string, KeyLocation> {
  let index = LOCATIONS.get(layout);
  if (!index) {
    index = new Map();
    for (const key of keysOf(layout)) {
      if (key.kind !== "char") continue;
      const [plain, shifted] = layout.chars[key.code];
      index.set(plain, { key, shift: false });
      index.set(shifted, { key, shift: true });
    }
    index.set(" ", { key: keyOn(layout, "Space") as KeyDef, shift: false });
    index.set("\n", { key: keyOn(layout, "Enter") as KeyDef, shift: false });
    LOCATIONS.set(layout, index);
  }
  return index;
}

/**
 * Where a character is typed on a layout: its key and whether Shift is held.
 * A space is the space bar and "\n" is Enter. `null` when the layout cannot
 * type the character directly.
 */
export function locate(layout: Layout, ch: string): KeyLocation | null {
  return locationsOf(layout).get(ch) ?? null;
}

/** The one key whose finger is the learner's choice. */
const SIX_CODE = "Digit6";

/** The finger that presses a key of the main block for this learner. */
function fingerOfKey(key: KeyDef, six: SixFinger): Finger {
  return six === "left" && key.code === SIX_CODE ? SIX_KEY_ALTERNATE_FINGER : key.finger;
}

/** The hand that finger is on. */
function handOfKey(key: KeyDef, six: SixFinger): Hand {
  return fingerOfKey(key, six).startsWith("left") ? "left" : "right";
}

/**
 * The finger that types a character on a layout, or `null` if it is not on the
 * keyboard. `six` is the learner's finger for the 6 key, which 6 and ^ follow.
 */
export function fingerFor(layout: Layout, ch: string, six: SixFinger = "right"): Finger | null {
  const key = locate(layout, ch)?.key;
  return key ? fingerOfKey(key, six) : null;
}

/** The hand that types a character on a layout, or `null` if it is not on the keyboard. `six` as in `fingerFor`. */
export function handFor(layout: Layout, ch: string, six: SixFinger = "right"): Hand | null {
  const key = locate(layout, ch)?.key;
  return key ? handOfKey(key, six) : null;
}

function opposite(hand: Hand): Hand {
  return hand === "left" ? "right" : "left";
}

/**
 * Which Shift key to hold for a character: the one on the hand opposite the
 * key, so one hand holds Shift while the other presses. `null` when the
 * character needs no Shift (or is not on the keyboard). The hand that presses
 * the 6 key follows `six`, so ^ takes the left Shift by default and the right
 * Shift for a learner whose left index finger presses 6.
 *
 * `pressed` is the key that typed the character, where that is known. The
 * keyboard on the desk may have it on another key than the layout, as with "
 * on a UK and a US keyboard: Shift is then for the hand opposite that key.
 */
export function shiftSideFor(layout: Layout, ch: string, six: SixFinger = "right", pressed?: string): ShiftSide | null {
  const loc = locate(layout, ch);
  if (!loc?.shift) return null;
  const typed = pressed === undefined ? undefined : pressed === EXTRA_KEY.code ? EXTRA_KEY : keyOn(layout, pressed);
  return opposite(handOfKey(typed?.kind === "char" ? typed : loc.key, six));
}

/**
 * Whether the Shift key that was held (`side`, from `KeyMeta.shift`) is the
 * right one for this character. A character that needs no Shift is never
 * wrong. A character that needs Shift is right only with the opposite-hand
 * Shift; no Shift at all (`null`, e.g. Caps Lock was used) counts as wrong.
 * `six` and `pressed` as in `shiftSideFor`.
 */
export function isCorrectShift(
  layout: Layout,
  ch: string,
  side: ShiftSide | null | undefined,
  six: SixFinger = "right",
  pressed?: string,
): boolean {
  const wanted = shiftSideFor(layout, ch, six, pressed);
  return wanted === null || wanted === side;
}

/**
 * What a physical key prints on a layout, for emulating a layout the computer
 * is not set to. Space gives " " and Enter gives "\n"; `null` for every key
 * that prints nothing or does not depend on the layout (Tab, Shift, number pad…).
 */
export function codeToChar(layout: Layout, code: string, shift: boolean): string | null {
  if (code === "Space") return " ";
  if (code === "Enter") return "\n";
  if (keyOn(layout, code)?.kind !== "char") return null;
  return layout.chars[code][shift ? 1 : 0];
}

/**
 * What to call a key in a sentence. A character key is named by its unshifted
 * character on the layout, upper case for letters ("D", ";", "4"); other keys
 * by their name ("Left Shift", "Up arrow", "7 on the number pad"). Empty for
 * an unknown code.
 */
export function keyName(layout: Layout, code: string): string {
  if (keyOn(layout, code)?.kind === "char") {
    const plain = layout.chars[code][0];
    return /^[a-z]$/.test(plain) ? plain.toUpperCase() : plain;
  }
  const special = SPECIAL_KEY_BY_CODE.get(code);
  if (special) return special.name;
  const pad = CLUSTER_KEY_BY_CODE.get(code);
  return pad ? `${pad.label} on the number pad` : "";
}

/** A finger in words: "left middle finger", "right pinky", "right thumb". */
export function fingerLabel(finger: Finger): string {
  const [hand, name] = finger.split("-");
  return name === "pinky" || name === "thumb" ? `${hand} ${name}` : `${hand} ${name} finger`;
}

const COUNT_WORDS = ["zero", "one", "two", "three", "four", "five", "six"];

function countWord(n: number): string {
  return COUNT_WORDS[n] ?? String(n);
}

/**
 * "up from D", "two rows up and left from J", "right from F".
 * `rows` is negative for up; `cols` is negative for left.
 */
function relative(rows: number, cols: number, home: string): string {
  const parts: string[] = [];
  if (rows !== 0) {
    const way = rows < 0 ? "up" : "down";
    const n = Math.abs(rows);
    parts.push(n === 1 ? way : `${countWord(n)} rows ${way}`);
  }
  if (cols !== 0) {
    const way = cols < 0 ? "left" : "right";
    const n = Math.abs(cols);
    parts.push(n === 1 ? way : `${countWord(n)} keys ${way}`);
  }
  return parts.length > 0 ? `${parts.join(" and ")} from ${home}` : `beside ${home}`;
}

/** The centre of a key in its finger's column: the row stagger is taken out. */
function column(key: KeyDef): number {
  return key.x + key.w / 2 - ROW_STAGGER[key.row];
}

/** Rounds to whole keys, halves away from zero, so left and right behave alike. */
function wholeKeys(distance: number): number {
  return Math.sign(distance) * Math.round(Math.abs(distance));
}

interface Described {
  reach: Reach;
  instruction: string;
}

const UNKNOWN: Described = { reach: { homeChar: null, isHome: false, text: "" }, instruction: "" };

/**
 * A character key: the reach is worked out from the geometry, from the home
 * key of the finger that presses it (the key's own finger unless told another).
 */
function describeChar(layout: Layout, key: KeyDef, by: Finger = key.finger): Described {
  const name = keyName(layout, key.code);
  const finger = fingerLabel(by);
  const home = KEY_BY_CODE.get(HOME_CODE_BY_FINGER[by] ?? "");
  if (!home) return UNKNOWN;
  const homeChar = keyName(layout, home.code);
  if (home.code === key.code) {
    return {
      reach: { homeChar, isHome: true, text: "home key" },
      instruction: `${name} — ${finger}. This is a home key: your finger rests here.`,
    };
  }
  const rows = ROW_ORDER.indexOf(key.row) - ROW_ORDER.indexOf(home.row);
  const cols = wholeKeys(column(key) - column(home));
  const text = relative(rows, cols, homeChar);
  return {
    reach: { homeChar, isHome: false, text },
    instruction: `${name} — ${finger}. Reach ${text}, then come back to ${homeChar}.`,
  };
}

/** The number keys a function key sits over: "the 2 key", "the 6 and 7 keys", "the Backspace key". */
function numberKeysBelow(layout: Layout, key: KeyDef): string {
  const names = rowKeys("number")
    .filter((n) => Math.min(n.x + n.w, key.x + key.w) - Math.max(n.x, key.x) > 0)
    .map((n) => keyName(layout, n.code));
  return `the ${names.join(" and ")} ${names.length === 1 ? "key" : "keys"}`;
}

/**
 * The wide keys, the corners and the function row: their reach and their
 * instruction are written by hand, because "two keys left" means little for a
 * key that is two and a quarter keys wide.
 */
function describeWritten(layout: Layout, key: KeyDef): Described {
  const name = keyName(layout, key.code);
  const who = `${name} — ${fingerLabel(key.finger)}.`;
  const homeChar = key.homeCode ? keyName(layout, key.homeCode) : null;
  const a = keyName(layout, "KeyA");
  const semi = keyName(layout, "Semicolon");
  const bumps = `find the bumps on ${keyName(layout, "KeyF")} and ${keyName(layout, "KeyJ")} again`;
  const make = (text: string, instruction: string): Described => ({
    reach: { homeChar, isHome: false, text },
    instruction,
  });

  switch (key.code) {
    case "Space":
      return make("the long bar at the bottom, under your thumbs", "Space — tap it with a thumb.");
    case "Enter": {
      // On a keyboard of the ISO shape one more key sits between ; and Enter.
      const away = `${layout.shape === "iso" ? "three" : "two"} keys right from ${semi}`;
      return make(`at the right edge of the keyboard, ${away}`, `${who} Reach ${away}, then come back to ${semi}.`);
    }
    case "Backspace":
      return make(
        `at the right end of the number row, far up and right from ${semi}`,
        `${who} Reach far up and right from ${semi} to the end of the number row, then come back to ${semi}.`,
      );
    case "Tab":
      return make(
        `at the left edge of the keyboard, up and left from ${a}`,
        `${who} Reach up and left from ${a} to the edge of the keyboard, then come back to ${a}.`,
      );
    case "CapsLock":
      return make(
        `at the left edge of the keyboard, left from ${a}`,
        `${who} Reach left from ${a}, then come back to ${a}.`,
      );
    case "ShiftLeft":
      return make(
        `at the left edge of the keyboard, down and left from ${a}`,
        // The extra key of the ISO shape is down and left from A as well, and comes first.
        layout.shape === "iso"
          ? `${who} Reach down and left from ${a}, past the ${keyName(layout, EXTRA_KEY.code)} key, and hold it while your right hand presses a key.`
          : `${who} Reach down and left from ${a} and hold it while your right hand presses a key.`,
      );
    case "ShiftRight":
      return make(
        `at the right edge of the keyboard, down and right from ${semi}`,
        `${who} Reach down and right from ${semi} and hold it while your left hand presses a key.`,
      );
    case "ControlLeft":
      return make(
        "the bottom left corner of the keyboard",
        `${who} It is the bottom left corner key: hold it while you press another key.`,
      );
    case "ControlRight":
      return make(
        "the bottom right corner of the keyboard",
        `${who} It is the bottom right corner key: hold it while you press another key.`,
      );
    case "MetaLeft":
      return make(
        "in the bottom row, second key from the left",
        `${who} It is in the bottom row, the second key from the left.`,
      );
    case "AltLeft":
      return make(
        "in the bottom row, just left of the space bar",
        `${who} It is just left of the space bar: hold it while you press another key.`,
      );
    case "AltRight":
      return make(
        "in the bottom row, just right of the space bar",
        `${who} It is just right of the space bar: hold it while you press another key.`,
      );
    case "MetaRight":
      return make(
        "in the bottom row, two keys right of the space bar",
        `${who} It is in the bottom row, two keys right of the space bar.`,
      );
    case "ContextMenu":
      return make(
        "in the bottom row, second key from the right",
        `${who} It is in the bottom row, the second key from the right.`,
      );
    case "Escape":
      return make(
        "the top left corner of the keyboard",
        `${who} It is the top left corner key: look, press it, then ${bumps}.`,
      );
    default: {
      if (key.row !== "function") return UNKNOWN;
      const where = `in the row at the very top, above ${numberKeysBelow(layout, key)}`;
      return make(where, `${who} It is ${where}: look, press it, then ${bumps}.`);
    }
  }
}

const NAV_WHERE: Readonly<Record<string, string>> = {
  Insert: "top left key of the six above the arrow keys",
  Home: "top middle key of the six above the arrow keys",
  PageUp: "top right key of the six above the arrow keys",
  Delete: "bottom left key of the six above the arrow keys",
  End: "bottom middle key of the six above the arrow keys",
  PageDown: "bottom right key of the six above the arrow keys",
  ArrowUp: "arrow key on top, above the down arrow",
  ArrowLeft: "left one of the three arrow keys in a row",
  ArrowDown: "middle one of the three arrow keys in a row",
  ArrowRight: "right one of the three arrow keys in a row",
};

/** A navigation key: the right hand leaves the home row, so there is no home key. */
function describeNav(layout: Layout, key: ClusterKey): Described {
  const where = NAV_WHERE[key.code];
  return {
    reach: { homeChar: null, isHome: false, text: `the ${where}` },
    instruction: `${keyName(layout, key.code)} — ${fingerLabel(key.finger)}. Move your right hand over to it: it is the ${where}.`,
  };
}

const NUMPAD_HOMES: readonly ClusterKey[] = NUMPAD_KEYS.filter((k) => NUMPAD_HOME_CODES.includes(k.code));

/** A number-pad key: worked out from the 4 5 6 home keys, or written by hand for the big keys. */
function describeNumpad(layout: Layout, key: ClusterKey): Described {
  const name = keyName(layout, key.code);
  const who = `${name} — ${fingerLabel(key.finger)}.`;
  const written = (text: string, instruction: string): Described => ({
    reach: { homeChar: null, isHome: false, text },
    instruction,
  });

  switch (key.code) {
    case "Numpad0":
      return written("the wide key at the bottom of the number pad", `${name} — tap it with your right thumb.`);
    case "NumpadAdd":
      return written("the tall key just right of 6", `${who} It is the tall key just right of 6.`);
    case "NumpadSubtract":
      return written(
        "the top right corner of the number pad",
        `${who} It is the top right corner key of the number pad.`,
      );
    case "NumpadEnter":
      return written(
        "the tall key in the bottom right corner of the number pad",
        `${who} It is the tall key in the bottom right corner of the number pad.`,
      );
  }

  const home = NUMPAD_HOMES.find((h) => h.finger === key.finger);
  if (!home) return UNKNOWN;
  if (home.code === key.code) {
    return {
      reach: { homeChar: home.label, isHome: true, text: "number pad home key" },
      instruction: `${who} This is a number pad home key: your finger rests here.`,
    };
  }
  const text = relative(key.row - home.row, key.col - home.col, home.label);
  return {
    reach: { homeChar: home.label, isHome: false, text },
    instruction: `${who} Reach ${text}, then come back to ${home.label}.`,
  };
}

/** Reach and instruction for every code, built once per layout. */
const DESCRIPTIONS = new WeakMap<Layout, Map<string, Described>>();

function describe(layout: Layout, code: string, six: SixFinger): Described {
  let known = DESCRIPTIONS.get(layout);
  if (!known) {
    known = new Map();
    DESCRIPTIONS.set(layout, known);
  }
  // The 6 key as the left index finger reaches it is kept beside the usual one, under a name of its own.
  const name = six === "left" && code === SIX_CODE ? `${code}, left index` : code;
  let found = known.get(name);
  if (!found) {
    const key = keyOn(layout, code);
    const other = CLUSTER_KEY_BY_CODE.get(code);
    if (key) found = key.kind === "char" ? describeChar(layout, key, fingerOfKey(key, six)) : describeWritten(layout, key);
    else if (other) found = NAV_CODES.has(code) ? describeNav(layout, other) : describeNumpad(layout, other);
    else return UNKNOWN;
    known.set(name, found);
  }
  return found;
}

/**
 * Where a physical key is relative to its finger's home key, for any key code:
 * main block, navigation keys and number pad. Character keys are worked out
 * from the geometry ("up from D"); wide keys, corners and the function row
 * have hand-written texts. The text is empty for an unknown code.
 *
 * `six` is the learner's finger for the 6 key: that key is "two rows up and
 * left from J" for the right index finger and "two rows up and two keys right
 * from F" for the left one. No other key depends on it.
 */
export function reachForCode(layout: Layout, code: string, six: SixFinger = "right"): Reach {
  return describe(layout, code, six).reach;
}

/**
 * Where the key for a character is relative to its finger's home key. A
 * shifted character has the reach of its key ("?" is "down from ;"). The text
 * is empty when the layout cannot type the character. `six` as in `reachForCode`.
 */
export function reachFor(layout: Layout, ch: string, six: SixFinger = "right"): Reach {
  const loc = locate(layout, ch);
  return loc ? reachForCode(layout, loc.key.code, six) : UNKNOWN.reach;
}

/**
 * One plain instruction for pressing a physical key, for any key code:
 * "E — left middle finger. Reach up from D, then come back to D." A character
 * key gets the instruction of its unshifted character. Empty for an unknown code.
 * `six` as in `reachForCode`: with "left" the 6 key reads "6 — left index
 * finger. Reach two rows up and two keys right from F, then come back to F."
 */
export function instructionForCode(layout: Layout, code: string, six: SixFinger = "right"): string {
  return describe(layout, code, six).instruction;
}

/**
 * One plain instruction for typing a character. Unshifted characters, space
 * and Enter ("\n") read like `instructionForCode`; a character that needs
 * Shift says which Shift key to hold and which key to press:
 * "? — hold the left Shift key with your left pinky, then press the / key with
 * your right pinky (down from ;)." Capital letters start with "Capital E".
 * Empty when the layout cannot type the character.
 *
 * `six` is the learner's finger for the 6 key. With "left", ^ reads "^ — hold
 * the right Shift key with your right pinky, then press the 6 key with your
 * left index finger (two rows up and two keys right from F)."
 */
export function instructionFor(layout: Layout, ch: string, six: SixFinger = "right"): string {
  const loc = locate(layout, ch);
  if (!loc) return "";
  const { key, shift } = loc;
  if (!shift) return instructionForCode(layout, key.code, six);
  const side = opposite(handOfKey(key, six));
  const head = /^[A-Z]$/.test(ch) ? `Capital ${ch}` : ch;
  const press = `press the ${keyName(layout, key.code)} key with your ${fingerLabel(fingerOfKey(key, six))}`;
  return `${head} — hold the ${side} Shift key with your ${side} pinky, then ${press} (${reachForCode(layout, key.code, six).text}).`;
}

/**
 * The unshifted characters a finger owns on a layout, from the number row down
 * and left to right within a row. Thumbs own no characters (only the space bar).
 * `six` is the learner's finger for the 6 key: with "left", 6 is listed for
 * the left index finger instead of the right one.
 */
export function charsForFinger(layout: Layout, finger: Finger, six: SixFinger = "right"): string[] {
  return keysOf(layout).filter((k) => k.kind === "char" && fingerOfKey(k, six) === finger).map((k) => layout.chars[k.code][0]);
}

/** Left and right follow the row; up and down follow the finger's column. */
function mainNeighbour(key: KeyDef, direction: Direction, layout?: Layout): string | null {
  if (direction === "left" || direction === "right") {
    const row = rowKeys(key.row, layout);
    // The tall Enter of the ISO shape stands at the end of the top row too.
    if (layout?.shape === "iso" && direction === "right" && key === row.at(-1) && key.row === "top") return "Enter";
    return row[row.indexOf(key) + (direction === "left" ? -1 : 1)]?.code ?? null;
  }
  const target = ROW_ORDER[ROW_ORDER.indexOf(key.row) + (direction === "up" ? -1 : 1)];
  if (!target) return null;
  const centre = column(key);
  let best: KeyDef | null = null;
  let bestGap = Infinity;
  for (const k of rowKeys(target, layout)) {
    const start = k.x - ROW_STAGGER[k.row];
    const end = start + k.w;
    if (centre >= start && centre < end) return k.code;
    const gap = centre < start ? start - centre : centre - end;
    if (gap < bestGap) {
      best = k;
      bestGap = gap;
    }
  }
  // A key that only touches the column (the function row has gaps) still counts
  // when it is less than half a key away; otherwise there is nothing there.
  return best && bestGap < 0.5 ? best.code : null;
}

/** Neighbours inside the navigation keys or the number pad, by grid cell. */
function clusterNeighbour(key: ClusterKey, direction: Direction): string | null {
  const keys = NAV_CODES.has(key.code) ? NAV_KEYS : NUMPAD_KEYS;
  const col = direction === "left" ? key.col - 1 : direction === "right" ? key.col + key.w : key.col;
  const row = direction === "up" ? key.row - 1 : direction === "down" ? key.row + key.h : key.row;
  const found = keys.find((k) => col >= k.col && col < k.col + k.w && row >= k.row && row < k.row + k.h);
  return found?.code ?? null;
}

/**
 * The code of the key next to a key, or `null` at an edge or a gap: for "what
 * is above D?" questions. Left and right are the next key in the row. Up and
 * down follow the finger's column, the way a typist thinks of it (above D is
 * E, below D is C). Navigation and number-pad keys use their own grid. The keys
 * are those of a US keyboard, or of the one that `layout` belongs to.
 */
export function neighbour(code: string, direction: Direction, layout?: Layout): string | null {
  const key = layout ? keyOn(layout, code) : KEY_BY_CODE.get(code);
  if (key) return mainNeighbour(key, direction, layout);
  const other = CLUSTER_KEY_BY_CODE.get(code);
  return other ? clusterNeighbour(other, direction) : null;
}
