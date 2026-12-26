/**
 * Pure geometry and wording for the keyboard pictures: it turns the key tables
 * of `src/content/keys.ts` into drawing rectangles (ANSI and ISO shapes, PC and
 * Mac order), finds a key's neighbours for arrow-key movement, and works out
 * what is written on a key and what a screen reader calls it.
 *
 * Everything is in key units: a letter key is 1 wide and 1 high, and the main
 * block is 15 wide. Nothing here touches the DOM.
 */
import { keyName, type Direction } from "@/content/keyboard";
import { KEYS, MAC_LABELS, NUMPAD_BUMP_CODE, NUMPAD_KEYS, ROW_ORDER, type ClusterKey } from "@/content/keys";
import { qwerty } from "@/content/layouts";
import type { KeyDef, Layout, Row } from "@/content/types";

export type KeyboardShape = "ansi" | "iso";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Point = readonly [x: number, y: number];

/** One key placed in a picture. `x`, `y`, `w`, `h` are its bounding box. */
export interface PlacedKey<K = KeyDef> extends Rect {
  code: string;
  /** The key's record in `keys.ts` (or `ISO_EXTRA_KEY`). */
  key: K;
  /** Row of the picture the key belongs to, 1 at the top. */
  rowIndex: number;
  /** Place in that row, 1 at the left. */
  position: number;
  /** True for the keys with a tactile bump. */
  bump: boolean;
  /** The rectangles that make up the key: one, or two for the tall ISO Enter. */
  parts: readonly Rect[];
  /** Corner points, clockwise from the top left, for a key that is not a rectangle; otherwise `null`. */
  outline: readonly Point[] | null;
}

export interface Geometry<K = KeyDef> {
  /** Total size in key units. */
  width: number;
  height: number;
  /** Row by row from the top, left to right within a row. */
  keys: readonly PlacedKey<K>[];
  byCode: ReadonlyMap<string, PlacedKey<K>>;
}

export interface KeyboardGeometry extends Geometry<KeyDef> {
  shape: KeyboardShape;
  /** The rows drawn, top to bottom. */
  rows: readonly Row[];
}

export interface KeyboardGeometryOptions {
  shape?: KeyboardShape;
  /** Rows to draw. They are always drawn in keyboard order, each once. */
  rows?: readonly Row[];
  /** Put the keys beside the space bar in Mac order: control, option, command. */
  macOrder?: boolean;
}

/** Width of the main block in key units. */
export const KEYBOARD_WIDTH = 15;

/** The rows drawn when none are named: every row but the function row. */
export const DEFAULT_ROWS: readonly Row[] = ["number", "top", "home", "bottom", "modifier"];

/** Space between the function row and the number row, in key units. */
export const FUNCTION_ROW_GAP = 0.25;

/**
 * The key an ISO keyboard has between the left Shift and Z. It is not in
 * `KEYS` (which describes an ANSI keyboard); with a US layout it prints the
 * same as the backslash key. The left pinky presses it.
 */
export const ISO_EXTRA_KEY: KeyDef = {
  code: "IntlBackslash",
  row: "bottom",
  x: 1.25,
  w: 1,
  kind: "char",
  finger: "left-pinky",
  hand: "left",
  homeCode: "KeyA",
  label: "",
};

/** Where the ISO shape differs from ANSI, in key units. */
const ISO = {
  leftShiftWidth: 1.25,
  /** The backslash key sits on the home row, between the quote key and Enter. */
  backslashX: 12.75,
  /** Upper arm of Enter, on the top row. */
  enterTopX: 13.5,
  /** Lower arm of Enter, on the home row. */
  enterHomeX: 13.75,
};

const MAC_SWAPS: readonly (readonly [string, string])[] = [
  ["AltLeft", "MetaLeft"],
  ["AltRight", "MetaRight"],
];

interface Slot {
  key: KeyDef;
  x: number;
  w: number;
}

/** The keys of one row with their left edge and width for the given shape and order. */
function rowSlots(row: Row, shape: KeyboardShape, macOrder: boolean, drawn: ReadonlySet<Row>): Slot[] {
  let slots: Slot[] = KEYS.filter((k) => k.row === row).map((key) => ({ key, x: key.x, w: key.w }));

  if (shape === "iso") {
    if (row === "bottom") {
      slots = slots.map((s) => (s.key.code === "ShiftLeft" ? { ...s, w: ISO.leftShiftWidth } : s));
      slots.push({ key: ISO_EXTRA_KEY, x: ISO_EXTRA_KEY.x, w: ISO_EXTRA_KEY.w });
    }
    if (row === "top") {
      slots = slots.filter((s) => s.key.code !== "Backslash");
      // With no home row to hang from, Enter is drawn here as a plain key.
      if (!drawn.has("home")) {
        const enter = KEYS.find((k) => k.code === "Enter");
        if (enter) slots.push({ key: enter, x: ISO.enterTopX, w: KEYBOARD_WIDTH - ISO.enterTopX });
      }
    }
    if (row === "home") {
      const backslash = KEYS.find((k) => k.code === "Backslash");
      slots = slots.map((s) =>
        s.key.code === "Enter" ? { ...s, x: ISO.enterHomeX, w: KEYBOARD_WIDTH - ISO.enterHomeX } : s,
      );
      if (backslash) slots.push({ key: backslash, x: ISO.backslashX, w: 1 });
    }
  }

  if (macOrder && row === "modifier") {
    for (const [a, b] of MAC_SWAPS) {
      const first = slots.find((s) => s.key.code === a);
      const second = slots.find((s) => s.key.code === b);
      if (first && second) [first.x, second.x] = [second.x, first.x];
    }
  }

  return slots.sort((a, b) => a.x - b.x);
}

/**
 * Drawing rectangles for the main block.
 *
 * ISO differs from ANSI in three places: the left Shift is shorter and has an
 * extra key beside it, the backslash key moves down to the home row, and Enter
 * is tall, covering the end of the top row and of the home row.
 */
export function keyboardGeometry(options: KeyboardGeometryOptions = {}): KeyboardGeometry {
  const shape = options.shape ?? "ansi";
  const macOrder = options.macOrder ?? false;
  const wanted = new Set(options.rows ?? DEFAULT_ROWS);
  const rows = ROW_ORDER.filter((row) => wanted.has(row));
  const drawn: ReadonlySet<Row> = new Set(rows);

  const keys: PlacedKey[] = [];
  let y = 0;
  rows.forEach((row, index) => {
    rowSlots(row, shape, macOrder, drawn).forEach((slot, i) => {
      const rect: Rect = { x: slot.x, y, w: slot.w, h: 1 };
      const placed: PlacedKey = {
        ...rect,
        code: slot.key.code,
        key: slot.key,
        rowIndex: index + 1,
        position: i + 1,
        bump: slot.key.bump === true,
        parts: [rect],
        outline: null,
      };
      // The tall ISO Enter: its home-row arm grows an upper arm over the top row.
      if (shape === "iso" && slot.key.code === "Enter" && row === "home" && drawn.has("top")) {
        const top: Rect = { x: ISO.enterTopX, y: y - 1, w: KEYBOARD_WIDTH - ISO.enterTopX, h: 1 };
        placed.x = top.x;
        placed.y = top.y;
        placed.w = top.w;
        placed.h = 2;
        placed.parts = [top, rect];
        placed.outline = [
          [top.x, top.y],
          [top.x + top.w, top.y],
          [rect.x + rect.w, rect.y + rect.h],
          [rect.x, rect.y + rect.h],
          [rect.x, rect.y],
          [top.x, rect.y],
        ];
      }
      keys.push(placed);
    });
    y += 1;
    if (row === "function" && index < rows.length - 1) y += FUNCTION_ROW_GAP;
  });

  return {
    shape,
    rows,
    width: KEYBOARD_WIDTH,
    height: y,
    keys,
    byCode: new Map(keys.map((k) => [k.code, k])),
  };
}

/** Drawing rectangles for a key cluster laid out on a grid (the number pad, the navigation keys). */
export function clusterGeometry(cluster: readonly ClusterKey[], bumpCode?: string): Geometry<ClusterKey> {
  const keys: PlacedKey<ClusterKey>[] = cluster.map((key) => {
    const rect: Rect = { x: key.col, y: key.row, w: key.w, h: key.h };
    const position = cluster.filter((other) => other.row === key.row && other.col < key.col).length + 1;
    return {
      ...rect,
      code: key.code,
      key,
      rowIndex: key.row + 1,
      position,
      bump: key.code === bumpCode,
      parts: [rect],
      outline: null,
    };
  });
  return {
    width: Math.max(0, ...keys.map((k) => k.x + k.w)),
    height: Math.max(0, ...keys.map((k) => k.y + k.h)),
    keys,
    byCode: new Map(keys.map((k) => [k.code, k])),
  };
}

/** Drawing rectangles for the number pad: a 4 × 5 grid with its bump on 5. */
export function numpadGeometry(): Geometry<ClusterKey> {
  return clusterGeometry(NUMPAD_KEYS, NUMPAD_BUMP_CODE);
}

/** The placed key with this code, or `null` when the picture does not draw it. */
export function rectForCode<K>(geometry: Geometry<K>, code: string): PlacedKey<K> | null {
  return geometry.byCode.get(code) ?? null;
}

/** Codes of the keys with a tactile bump, in drawing order. */
export function bumpCodes(geometry: Geometry<unknown>): string[] {
  return geometry.keys.filter((k) => k.bump).map((k) => k.code);
}

/* ------------------------------------------------------------------ */
/* Moving between keys with the arrow keys                              */
/* ------------------------------------------------------------------ */

const EPS = 1e-6;

/** The rectangle a key is "in" for movement: the home-row arm of the tall Enter, else the key itself. */
function anchorOf(key: PlacedKey<unknown>): Rect {
  return key.parts[key.parts.length - 1];
}

/** The line a key sits on: the middle of its first unit row, so a tall key counts as its upper cell. */
function anchorY(anchor: Rect): number {
  return anchor.y + Math.min(anchor.h, 1) / 2;
}

interface Candidate {
  code: string;
  part: Rect;
}

function otherParts(geometry: Geometry<unknown>, code: string): Candidate[] {
  return geometry.keys.filter((k) => k.code !== code).flatMap((k) => k.parts.map((part) => ({ code: k.code, part })));
}

/**
 * The key one step away in a direction, or `null` at the edge of the picture.
 * Left and right stay on the key's row. Up and down go to the nearest row and
 * pick the key over or under the middle of this one (the key a finger would
 * reach), or the nearest key when there is a gap.
 */
export function neighbourCode(geometry: Geometry<unknown>, code: string, direction: Direction): string | null {
  const from = geometry.byCode.get(code);
  if (!from) return null;
  const anchor = anchorOf(from);
  const others = otherParts(geometry, code);

  if (direction === "left" || direction === "right") {
    const line = anchorY(anchor);
    const onRow = others.filter(({ part }) => part.y <= line && line < part.y + part.h);
    if (direction === "right") {
      const after = onRow.filter(({ part }) => part.x >= anchor.x + anchor.w - EPS);
      return after.sort((a, b) => a.part.x - b.part.x)[0]?.code ?? null;
    }
    const before = onRow.filter(({ part }) => part.x + part.w <= anchor.x + EPS);
    return before.sort((a, b) => b.part.x + b.part.w - (a.part.x + a.part.w))[0]?.code ?? null;
  }

  const beyond =
    direction === "up"
      ? others.filter(({ part }) => part.y + part.h <= from.y + EPS)
      : others.filter(({ part }) => part.y >= from.y + from.h - EPS);
  if (beyond.length === 0) return null;
  // Distance from this key's edge to each candidate; keep the closest band of keys.
  const gap = ({ part }: Candidate) => (direction === "up" ? from.y - (part.y + part.h) : part.y - (from.y + from.h));
  const nearest = Math.min(...beyond.map(gap));
  const band = beyond.filter((c) => gap(c) <= nearest + EPS).sort((a, b) => a.part.x - b.part.x);

  const centre = anchor.x + anchor.w / 2;
  const under = band.find(({ part }) => part.x <= centre && centre < part.x + part.w);
  if (under) return under.code;
  const distance = ({ part }: Candidate) => Math.abs(part.x + part.w / 2 - centre);
  return band.reduce((best, c) => (distance(c) < distance(best) - EPS ? c : best)).code;
}

/** The first or last key on the row a key sits on, or `null` when the key is not drawn. */
export function rowEdgeCode(geometry: Geometry<unknown>, code: string, edge: "start" | "end"): string | null {
  const from = geometry.byCode.get(code);
  if (!from) return null;
  const line = anchorY(anchorOf(from));
  const onRow = geometry.keys
    .flatMap((k) => k.parts.map((part) => ({ code: k.code, part })))
    .filter(({ part }) => part.y <= line && line < part.y + part.h)
    .sort((a, b) => a.part.x - b.part.x);
  const found = edge === "start" ? onRow[0] : onRow[onRow.length - 1];
  return found?.code ?? null;
}

/* ------------------------------------------------------------------ */
/* Outlines for keys that are not rectangles                            */
/* ------------------------------------------------------------------ */

function unit(from: Point, to: Point): Point {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const length = Math.hypot(dx, dy) || 1;
  return [dx / length, dy / length];
}

/**
 * Moves every edge of an outline inwards by `gap`, to leave room between
 * neighbouring keys. The outline must have only horizontal and vertical edges
 * and list its corners clockwise on screen (y grows downwards).
 */
export function insetOutline(points: readonly Point[], gap: number): Point[] {
  const n = points.length;
  return points.map((point, i) => {
    const before = unit(points[(i + n - 1) % n], point);
    const after = unit(point, points[(i + 1) % n]);
    // Travelling clockwise on screen, the inside is to the right: (dx, dy) -> (-dy, dx).
    const x = point[0] + gap * (-before[1] - after[1]);
    const y = point[1] + gap * (before[0] + after[0]);
    return [x, y];
  });
}

function fmt(value: number): string {
  return String(Number(value.toFixed(2)));
}

/** An SVG path through the points, closed, with every corner rounded by `radius`. */
export function roundedPath(points: readonly Point[], radius: number): string {
  const n = points.length;
  if (n < 3) return "";
  const segments = points.map((point, i) => {
    const prev = points[(i + n - 1) % n];
    const next = points[(i + 1) % n];
    const r = Math.min(
      radius,
      Math.hypot(point[0] - prev[0], point[1] - prev[1]) / 2,
      Math.hypot(next[0] - point[0], next[1] - point[1]) / 2,
    );
    const towardPrev = unit(point, prev);
    const towardNext = unit(point, next);
    const start = `${fmt(point[0] + towardPrev[0] * r)} ${fmt(point[1] + towardPrev[1] * r)}`;
    const end = `${fmt(point[0] + towardNext[0] * r)} ${fmt(point[1] + towardNext[1] * r)}`;
    return `${i === 0 ? "M" : "L"}${start}Q${fmt(point[0])} ${fmt(point[1])} ${end}`;
  });
  return `${segments.join("")}Z`;
}

/* ------------------------------------------------------------------ */
/* What is written on a key, and what it is called                      */
/* ------------------------------------------------------------------ */

/**
 * The writing on a key cap.
 * - `char`: one large character (`main`).
 * - `pair`: two characters, the shifted one (`upper`) above the plain one (`main`).
 * - `word`: a small label such as "Shift" (`main`).
 */
export interface KeyLegend {
  kind: "char" | "pair" | "word";
  main: string;
  upper?: string;
}

export interface KeyLegendOptions {
  /** Show what the key prints with Shift held. */
  shifted?: boolean;
  legends?: "mac" | "pc";
}

function charsOf(layout: Layout, key: KeyDef): readonly [string, string] | undefined {
  return layout.chars[key.code] ?? (key.code === ISO_EXTRA_KEY.code ? layout.chars.Backslash : undefined);
}

/**
 * What to write on a key for a layout. Letters are written once, in upper
 * case, as on a real keyboard; number and symbol keys carry both characters.
 * Keys that print nothing use their label, with the Mac name where it differs.
 */
export function keyLegend(layout: Layout, key: KeyDef, options: KeyLegendOptions = {}): KeyLegend {
  const pair = key.kind === "char" ? charsOf(layout, key) : undefined;
  if (pair) {
    const [plain, shifted] = pair;
    const isLetter = plain !== shifted && plain.toUpperCase() === shifted;
    if (isLetter || options.shifted) return { kind: "char", main: shifted };
    return { kind: "pair", main: plain, upper: shifted };
  }
  const mac = options.legends === "mac" ? MAC_LABELS[key.code] : undefined;
  return { kind: "word", main: mac ?? key.label };
}

function titleCase(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/**
 * What a screen reader calls a key: the character it prints ("D", ";") or its
 * name ("Left Shift"). With Mac legends the renamed keys get their Mac name
 * ("Left Command", "Return").
 */
export function keyAccessibleName(layout: Layout, key: KeyDef, legends: "mac" | "pc" = "pc"): string {
  if (key.code === ISO_EXTRA_KEY.code) {
    return `Extra ${charsOf(layout, key)?.[0] ?? ""} key`.replace("  ", " ");
  }
  const mac = legends === "mac" ? MAC_LABELS[key.code] : undefined;
  if (mac) {
    const side = key.code.endsWith("Left") ? "Left " : key.code.endsWith("Right") ? "Right " : "";
    return `${side}${titleCase(mac)}`;
  }
  return keyName(layout, key.code) || key.label || key.code;
}

/** What a screen reader calls a number-pad or navigation key: "7 on the number pad", "Num Lock". */
export function clusterKeyName(key: ClusterKey): string {
  // The layout does not matter for keys outside the main block.
  return keyName(qwerty, key.code) || key.label;
}

/** The name of a key on a blank keyboard, which must not give its legend away. */
export function blankKeyName(rowIndex: number, position: number): string {
  return `blank key, row ${rowIndex} position ${position}`;
}
