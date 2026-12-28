/**
 * Every physical key of a US ANSI keyboard: where it is, what kind of key it is,
 * and which finger presses it.
 *
 * This is the single source of truth. The on-screen keyboard, the hands, the
 * teaching cards, the recall exercises and the coverage check are generated
 * from these tables, so a key is described here once and nowhere else.
 *
 * A keyboard of the ISO shape has one key more, and three keys of another size.
 * `keysOf`, `keyOn` and `rowKeys` give the keys of a layout that belongs to one.
 *
 * What a character key prints depends on the layout (`layouts/*.ts`); the
 * helpers that combine keys with a layout live in `keyboard.ts`.
 */
import type { Finger, Hand, KeyDef, KeyKind, Layout, Row } from "./types";

/** Rows of the main block, top to bottom, in the order they are drawn. */
export const ROW_ORDER: readonly Row[] = ["function", "number", "top", "home", "bottom", "modifier"];

/**
 * The home-row key each finger rests on, by key code; `null` for the thumbs,
 * which hover over the space bar.
 */
export const HOME_CODE_BY_FINGER: Readonly<Record<Finger, string | null>> = {
  "left-pinky": "KeyA",
  "left-ring": "KeyS",
  "left-middle": "KeyD",
  "left-index": "KeyF",
  "left-thumb": null,
  "right-thumb": null,
  "right-index": "KeyJ",
  "right-middle": "KeyK",
  "right-ring": "KeyL",
  "right-pinky": "Semicolon",
};

/** The eight home keys, left to right: where the fingers rest between presses. */
export const HOME_CODES: readonly string[] = [
  "KeyA",
  "KeyS",
  "KeyD",
  "KeyF",
  "KeyJ",
  "KeyK",
  "KeyL",
  "Semicolon",
];

/**
 * Some schools type `6` with the left index finger. The default in `KEYS` is the
 * right index; a setting may swap `Digit6` to this finger.
 */
export const SIX_KEY_ALTERNATE_FINGER: Finger = "left-index";

/** The two keys with a tactile bump, found by touch to place the hands. */
const BUMP_CODES: ReadonlySet<string> = new Set(["KeyF", "KeyJ"]);

function handOf(finger: Finger): Hand {
  return finger.startsWith("left") ? "left" : "right";
}

function def(code: string, row: Row, x: number, w: number, kind: KeyKind, finger: Finger, label = ""): KeyDef {
  const key: KeyDef = {
    code,
    row,
    x,
    w,
    kind,
    finger,
    hand: handOf(finger),
    homeCode: HOME_CODE_BY_FINGER[finger],
    label,
  };
  if (BUMP_CODES.has(code)) key.bump = true;
  return key;
}

/** A run of one-unit character keys starting at `x`, one finger per key. */
function chars(row: Row, x: number, keys: readonly (readonly [code: string, finger: Finger])[]): KeyDef[] {
  return keys.map(([code, finger], i) => def(code, row, x + i, 1, "char", finger));
}

/**
 * The function row is "find and press": the hand leaves the home row. Each key
 * gets the finger of the number key under its centre (F1 is over 2); where it
 * sits between two (F6 is over 7 and 8) the right one wins, because finger
 * columns lean left as they go up.
 */
const FUNCTION_ROW: KeyDef[] = [
  def("Escape", "function", 0, 1, "action", "left-pinky", "Esc"),
  def("F1", "function", 2, 1, "action", "left-ring", "F1"),
  def("F2", "function", 3, 1, "action", "left-middle", "F2"),
  def("F3", "function", 4, 1, "action", "left-index", "F3"),
  def("F4", "function", 5, 1, "action", "left-index", "F4"),
  def("F5", "function", 6.5, 1, "action", "right-index", "F5"),
  def("F6", "function", 7.5, 1, "action", "right-middle", "F6"),
  def("F7", "function", 8.5, 1, "action", "right-ring", "F7"),
  def("F8", "function", 9.5, 1, "action", "right-pinky", "F8"),
  def("F9", "function", 11, 1, "action", "right-pinky", "F9"),
  def("F10", "function", 12, 1, "action", "right-pinky", "F10"),
  def("F11", "function", 13, 1, "action", "right-pinky", "F11"),
  def("F12", "function", 14, 1, "action", "right-pinky", "F12"),
];

const NUMBER_ROW: KeyDef[] = [
  ...chars("number", 0, [
    ["Backquote", "left-pinky"],
    ["Digit1", "left-pinky"],
    ["Digit2", "left-ring"],
    ["Digit3", "left-middle"],
    ["Digit4", "left-index"],
    ["Digit5", "left-index"],
    ["Digit6", "right-index"],
    ["Digit7", "right-index"],
    ["Digit8", "right-middle"],
    ["Digit9", "right-ring"],
    ["Digit0", "right-pinky"],
    ["Minus", "right-pinky"],
    ["Equal", "right-pinky"],
  ]),
  def("Backspace", "number", 13, 2, "action", "right-pinky", "Backspace"),
];

const TOP_ROW: KeyDef[] = [
  def("Tab", "top", 0, 1.5, "action", "left-pinky", "Tab"),
  ...chars("top", 1.5, [
    ["KeyQ", "left-pinky"],
    ["KeyW", "left-ring"],
    ["KeyE", "left-middle"],
    ["KeyR", "left-index"],
    ["KeyT", "left-index"],
    ["KeyY", "right-index"],
    ["KeyU", "right-index"],
    ["KeyI", "right-middle"],
    ["KeyO", "right-ring"],
    ["KeyP", "right-pinky"],
    ["BracketLeft", "right-pinky"],
    ["BracketRight", "right-pinky"],
  ]),
  def("Backslash", "top", 13.5, 1.5, "char", "right-pinky"),
];

const HOME_ROW: KeyDef[] = [
  def("CapsLock", "home", 0, 1.75, "modifier", "left-pinky", "Caps Lock"),
  ...chars("home", 1.75, [
    ["KeyA", "left-pinky"],
    ["KeyS", "left-ring"],
    ["KeyD", "left-middle"],
    ["KeyF", "left-index"],
    ["KeyG", "left-index"],
    ["KeyH", "right-index"],
    ["KeyJ", "right-index"],
    ["KeyK", "right-middle"],
    ["KeyL", "right-ring"],
    ["Semicolon", "right-pinky"],
    ["Quote", "right-pinky"],
  ]),
  def("Enter", "home", 12.75, 2.25, "action", "right-pinky", "Enter"),
];

const BOTTOM_ROW: KeyDef[] = [
  def("ShiftLeft", "bottom", 0, 2.25, "modifier", "left-pinky", "Shift"),
  ...chars("bottom", 2.25, [
    ["KeyZ", "left-pinky"],
    ["KeyX", "left-ring"],
    ["KeyC", "left-middle"],
    ["KeyV", "left-index"],
    ["KeyB", "left-index"],
    ["KeyN", "right-index"],
    ["KeyM", "right-index"],
    ["Comma", "right-middle"],
    ["Period", "right-ring"],
    ["Slash", "right-pinky"],
  ]),
  def("ShiftRight", "bottom", 12.25, 2.75, "modifier", "right-pinky", "Shift"),
];

/** PC order and legends: Ctrl, Win, Alt. See `MAC_LABELS` for the Mac legends. */
const MODIFIER_ROW: KeyDef[] = [
  def("ControlLeft", "modifier", 0, 1.25, "modifier", "left-pinky", "Ctrl"),
  def("MetaLeft", "modifier", 1.25, 1.25, "modifier", "left-thumb", "Win"),
  def("AltLeft", "modifier", 2.5, 1.25, "modifier", "left-thumb", "Alt"),
  def("Space", "modifier", 3.75, 6.25, "space", "right-thumb", "Space"),
  def("AltRight", "modifier", 10, 1.25, "modifier", "right-thumb", "Alt"),
  def("MetaRight", "modifier", 11.25, 1.25, "modifier", "right-thumb", "Win"),
  def("ContextMenu", "modifier", 12.5, 1.25, "action", "right-pinky", "Menu"),
  def("ControlRight", "modifier", 13.75, 1.25, "modifier", "right-pinky", "Ctrl"),
];

/**
 * Every key of the main block, function row included, row by row from the top
 * and left to right within a row. Geometry is in key units (a letter key is 1
 * wide); every typing row spans 0 to 15.
 */
export const KEYS: readonly KeyDef[] = [
  ...FUNCTION_ROW,
  ...NUMBER_ROW,
  ...TOP_ROW,
  ...HOME_ROW,
  ...BOTTOM_ROW,
  ...MODIFIER_ROW,
];

/** Looks up a main-block key by its `KeyboardEvent.code`. */
export const KEY_BY_CODE: ReadonlyMap<string, KeyDef> = new Map(KEYS.map((k) => [k.code, k]));

const KEYS_BY_ROW: Readonly<Record<Row, readonly KeyDef[]>> = {
  function: FUNCTION_ROW,
  number: NUMBER_ROW,
  top: TOP_ROW,
  home: HOME_ROW,
  bottom: BOTTOM_ROW,
  modifier: MODIFIER_ROW,
};

/**
 * The key an ISO keyboard has between the left Shift and Z. It is not in
 * `KEYS`, which describes a US keyboard. The left pinky presses it.
 */
export const EXTRA_KEY: KeyDef = def("IntlBackslash", "bottom", 1.25, 1, "char", "left-pinky");

const moved = (code: string, place: Partial<KeyDef>): KeyDef => ({ ...(KEY_BY_CODE.get(code) as KeyDef), ...place });

/** The keys an ISO keyboard has in another place or size, besides the one it has more. */
const ISO_KEYS = {
  Backslash: moved("Backslash", { row: "home", x: 12.75, w: 1 }),
  /** The lower half of the tall key: the half beside the home row, which the pinky reaches for. */
  Enter: moved("Enter", { x: 13.75, w: 1.25 }),
  ShiftLeft: moved("ShiftLeft", { w: 1.25 }),
};

const ISO_BY_ROW: Readonly<Record<Row, readonly KeyDef[]>> = {
  ...KEYS_BY_ROW,
  top: TOP_ROW.filter((k) => k.code !== "Backslash"),
  home: [...HOME_ROW.filter((k) => k.code !== "Enter"), ISO_KEYS.Backslash, ISO_KEYS.Enter],
  bottom: [ISO_KEYS.ShiftLeft, EXTRA_KEY, ...BOTTOM_ROW.filter((k) => k.code !== "ShiftLeft")],
};
const ISO_LIST: readonly KeyDef[] = ROW_ORDER.flatMap((row) => ISO_BY_ROW[row]);
const ISO_BY_CODE: ReadonlyMap<string, KeyDef> = new Map(ISO_LIST.map((k) => [k.code, k]));

/** The part of a layout that decides which keys there are. */
type Board = Pick<Layout, "shape">;

/** Every key of the main block of the keyboard a layout belongs to, in the order of `KEYS`. */
export function keysOf(layout: Board): readonly KeyDef[] {
  return layout.shape === "iso" ? ISO_LIST : KEYS;
}

/** The key with this code on the keyboard a layout belongs to, or `undefined` when that keyboard has none. */
export function keyOn(layout: Board, code: string): KeyDef | undefined {
  return (layout.shape === "iso" ? ISO_BY_CODE : KEY_BY_CODE).get(code);
}

/** The keys of one row of the main block, left to right: of a US keyboard unless a layout says otherwise. */
export function rowKeys(row: Row, layout?: Board): readonly KeyDef[] {
  return (layout?.shape === "iso" ? ISO_BY_ROW : KEYS_BY_ROW)[row];
}

/**
 * Legends for a Mac keyboard, by key code, for the keys whose name differs from
 * `KeyDef.label`. A code that is missing here keeps its normal label.
 *
 * This renames keys; it does not move them. `KEYS` has the PC order beside the
 * space bar (Ctrl, Win, Alt). A real Mac has control, option, command, so a
 * Mac drawing must also swap the positions of AltLeft/MetaLeft and of
 * AltRight/MetaRight.
 */
export const MAC_LABELS: Readonly<Record<string, string>> = {
  Backspace: "delete",
  Enter: "return",
  ControlLeft: "control",
  ControlRight: "control",
  AltLeft: "option",
  AltRight: "option",
  MetaLeft: "command",
  MetaRight: "command",
};

/**
 * A key outside the main block. Clusters are drawn on their own small grid:
 * `col` and `row` are the top-left cell (row 0 at the top), `w` and `h` the
 * size in cells. `label` is what the key prints (number-pad digits and signs)
 * or its legend ("Home", "Enter").
 */
export interface ClusterKey {
  code: string;
  label: string;
  col: number;
  row: number;
  w: number;
  h: number;
  finger: Finger;
}

function cluster(code: string, label: string, col: number, row: number, finger: Finger, w = 1, h = 1): ClusterKey {
  return { code, label, col, row, w, h, finger };
}

/**
 * The navigation keys, on a 3 × 5 grid: the block of six on rows 0–1, an empty
 * row 2, and the arrows on rows 3–4. The right hand moves over to them, one
 * finger per column: index, middle, ring.
 */
export const NAV_KEYS: readonly ClusterKey[] = [
  cluster("Insert", "Insert", 0, 0, "right-index"),
  cluster("Home", "Home", 1, 0, "right-middle"),
  cluster("PageUp", "Page Up", 2, 0, "right-ring"),
  cluster("Delete", "Delete", 0, 1, "right-index"),
  cluster("End", "End", 1, 1, "right-middle"),
  cluster("PageDown", "Page Down", 2, 1, "right-ring"),
  cluster("ArrowUp", "↑", 1, 3, "right-middle"),
  cluster("ArrowLeft", "←", 0, 4, "right-index"),
  cluster("ArrowDown", "↓", 1, 4, "right-middle"),
  cluster("ArrowRight", "→", 2, 4, "right-ring"),
];

/**
 * The number pad, on a 4 × 5 grid, row by row. The right hand rests on 4, 5 and
 * 6; each finger covers its own column, the pinky the tall keys on the right
 * and the thumb the wide 0.
 */
export const NUMPAD_KEYS: readonly ClusterKey[] = [
  cluster("NumLock", "Num Lock", 0, 0, "right-index"),
  cluster("NumpadDivide", "/", 1, 0, "right-middle"),
  cluster("NumpadMultiply", "*", 2, 0, "right-ring"),
  cluster("NumpadSubtract", "-", 3, 0, "right-pinky"),
  cluster("Numpad7", "7", 0, 1, "right-index"),
  cluster("Numpad8", "8", 1, 1, "right-middle"),
  cluster("Numpad9", "9", 2, 1, "right-ring"),
  cluster("NumpadAdd", "+", 3, 1, "right-pinky", 1, 2),
  cluster("Numpad4", "4", 0, 2, "right-index"),
  cluster("Numpad5", "5", 1, 2, "right-middle"),
  cluster("Numpad6", "6", 2, 2, "right-ring"),
  cluster("Numpad1", "1", 0, 3, "right-index"),
  cluster("Numpad2", "2", 1, 3, "right-middle"),
  cluster("Numpad3", "3", 2, 3, "right-ring"),
  cluster("NumpadEnter", "Enter", 3, 3, "right-pinky", 1, 2),
  cluster("Numpad0", "0", 0, 4, "right-thumb", 2, 1),
  cluster("NumpadDecimal", ".", 2, 4, "right-ring"),
];

/** The number-pad home keys, left to right: right index, middle and ring rest here. */
export const NUMPAD_HOME_CODES: readonly string[] = ["Numpad4", "Numpad5", "Numpad6"];

/** The number-pad key with a tactile bump, found by touch to place the hand. */
export const NUMPAD_BUMP_CODE = "Numpad5";

/** Looks up a navigation or number-pad key by its `KeyboardEvent.code`. */
export const CLUSTER_KEY_BY_CODE: ReadonlyMap<string, ClusterKey> = new Map(
  [...NAV_KEYS, ...NUMPAD_KEYS].map((k) => [k.code, k]),
);

/** The finger for any key code (main block, navigation keys or number pad), or `null` if unknown. */
export function fingerOfCode(code: string): Finger | null {
  if (code === EXTRA_KEY.code) return EXTRA_KEY.finger;
  return KEY_BY_CODE.get(code)?.finger ?? CLUSTER_KEY_BY_CODE.get(code)?.finger ?? null;
}
