import { describe, expect, it } from "vitest";
import { KEYS, KEY_BY_CODE, NUMPAD_KEYS, keysOf } from "@/content/keys";
import { dvorak, qwerty, qwertyUk } from "@/content/layouts";
import type { Row } from "@/content/types";
import {
  DEFAULT_ROWS,
  ISO_EXTRA_KEY,
  blankKeyName,
  bumpCodes,
  insetOutline,
  keyAccessibleName,
  keyLegend,
  keyboardGeometry,
  neighbourCode,
  numpadGeometry,
  rectForCode,
  roundedPath,
  rowEdgeCode,
  type Geometry,
  type Rect,
} from "./keyboard-geometry";

const ALL_ROWS: readonly Row[] = ["function", "number", "top", "home", "bottom", "modifier"];

/** True when two rectangles share an area (touching edges do not count). */
function overlap(a: Rect, b: Rect): boolean {
  const EPS = 1e-9;
  return a.x < b.x + b.w - EPS && b.x < a.x + a.w - EPS && a.y < b.y + b.h - EPS && b.y < a.y + a.h - EPS;
}

function overlappingPairs(geometry: Geometry<unknown>): string[] {
  const found: string[] = [];
  const keys = geometry.keys;
  for (let i = 0; i < keys.length; i++) {
    for (let j = i + 1; j < keys.length; j++) {
      if (keys[i].parts.some((a) => keys[j].parts.some((b) => overlap(a, b)))) {
        found.push(`${keys[i].code}/${keys[j].code}`);
      }
    }
  }
  return found;
}

/** Left and right edge of every drawn row, read from the rectangles themselves. */
function rowSpans(geometry: Geometry<unknown>): { left: number; right: number }[] {
  const tops = [...new Set(geometry.keys.flatMap((k) => k.parts.map((p) => p.y)))].sort((a, b) => a - b);
  return tops.map((top) => {
    const parts = geometry.keys.flatMap((k) => k.parts).filter((p) => p.y === top);
    return {
      left: Math.min(...parts.map((p) => p.x)),
      right: Math.max(...parts.map((p) => p.x + p.w)),
    };
  });
}

const VARIANTS = [
  { name: "ANSI", options: { shape: "ansi", rows: ALL_ROWS } },
  { name: "ISO", options: { shape: "iso", rows: ALL_ROWS } },
  { name: "ANSI in Mac order", options: { shape: "ansi", rows: ALL_ROWS, macOrder: true } },
  { name: "ISO in Mac order", options: { shape: "iso", rows: ALL_ROWS, macOrder: true } },
] as const;

describe("keyboardGeometry", () => {
  it.each(VARIANTS)("$name: no two keys overlap", ({ options }) => {
    expect(overlappingPairs(keyboardGeometry(options))).toEqual([]);
  });

  it.each(VARIANTS)("$name: every row spans the same width", ({ options }) => {
    const geometry = keyboardGeometry(options);
    const spans = rowSpans(geometry);
    expect(spans).toHaveLength(6);
    for (const span of spans) {
      expect(span.left).toBe(0);
      expect(span.right).toBe(15);
    }
    expect(geometry.width).toBe(15);
  });

  it.each(VARIANTS)("$name: the typing rows leave no gaps", ({ options }) => {
    // Five typing rows, each 15 units wide and 1 unit high, fully covered: 5 × 15 = 75.
    const geometry = keyboardGeometry({ ...options, rows: DEFAULT_ROWS });
    const area = geometry.keys.flatMap((k) => k.parts).reduce((sum, p) => sum + p.w * p.h, 0);
    expect(area).toBeCloseTo(75, 9);
  });

  it("draws every key of KEYS on ANSI, once", () => {
    const geometry = keyboardGeometry({ rows: ALL_ROWS });
    expect(geometry.keys.map((k) => k.code).sort()).toEqual(KEYS.map((k) => k.code).sort());
  });

  it("ISO has one more key than ANSI: the extra key beside the left Shift", () => {
    const ansi = keyboardGeometry({ shape: "ansi" });
    const iso = keyboardGeometry({ shape: "iso" });
    expect(iso.keys.length).toBe(ansi.keys.length + 1);
    const ansiCodes = new Set(ansi.keys.map((k) => k.code));
    expect(iso.keys.filter((k) => !ansiCodes.has(k.code)).map((k) => k.code)).toEqual([ISO_EXTRA_KEY.code]);
  });

  it.each(VARIANTS)("$name: the bump keys are the F and J positions", ({ options }) => {
    const geometry = keyboardGeometry(options);
    expect(bumpCodes(geometry)).toEqual(["KeyF", "KeyJ"]);
    // Fourth and seventh letter key of the home row, after Caps Lock (1.75 wide): 1.75 + 3 and 1.75 + 6.
    expect(rectForCode(geometry, "KeyF")).toMatchObject({ x: 4.75, w: 1, bump: true });
    expect(rectForCode(geometry, "KeyJ")).toMatchObject({ x: 7.75, w: 1, bump: true });
    expect(rectForCode(geometry, "KeyG")?.bump).toBe(false);
  });

  it("defaults to ANSI and the five typing rows", () => {
    const geometry = keyboardGeometry();
    expect(geometry.shape).toBe("ansi");
    expect(geometry.rows).toEqual(["number", "top", "home", "bottom", "modifier"]);
    expect(geometry.width).toBe(15);
    expect(geometry.height).toBe(5);
    expect(rectForCode(geometry, "F1")).toBeNull();
  });

  it("puts a quarter-key gap under the function row", () => {
    const geometry = keyboardGeometry({ rows: ALL_ROWS });
    // 6 rows + 0.25 gap.
    expect(geometry.height).toBe(6.25);
    expect(rectForCode(geometry, "Escape")).toMatchObject({ x: 0, y: 0, w: 1, h: 1 });
    expect(rectForCode(geometry, "Backquote")).toMatchObject({ x: 0, y: 1.25 });
    // The function row alone needs no gap.
    expect(keyboardGeometry({ rows: ["function"] }).height).toBe(1);
  });

  it("gives each key its rectangle, row and position", () => {
    const geometry = keyboardGeometry();
    // Home row is the third drawn row (y = 2); A follows Caps Lock (1.75 wide).
    expect(rectForCode(geometry, "KeyA")).toMatchObject({ x: 1.75, y: 2, w: 1, h: 1, rowIndex: 3, position: 2 });
    expect(rectForCode(geometry, "Space")).toMatchObject({ x: 3.75, y: 4, w: 6.25, h: 1, rowIndex: 5, position: 4 });
    expect(rectForCode(geometry, "KeyA")?.key).toBe(KEY_BY_CODE.get("KeyA"));
    expect(rectForCode(geometry, "Nope")).toBeNull();
  });

  it("draws only the rows asked for, in keyboard order", () => {
    const geometry = keyboardGeometry({ rows: ["bottom", "home", "home"] });
    expect(geometry.rows).toEqual(["home", "bottom"]);
    expect(geometry.height).toBe(2);
    expect(rectForCode(geometry, "KeyA")).toMatchObject({ y: 0, rowIndex: 1 });
    expect(rectForCode(geometry, "KeyZ")).toMatchObject({ y: 1, rowIndex: 2 });
    expect(rectForCode(geometry, "KeyQ")).toBeNull();
  });

  describe("ISO shape", () => {
    const iso = keyboardGeometry({ shape: "iso" });

    it("shortens the left Shift and adds a key beside it", () => {
      expect(rectForCode(iso, "ShiftLeft")).toMatchObject({ x: 0, y: 3, w: 1.25, position: 1 });
      expect(rectForCode(iso, "IntlBackslash")).toMatchObject({ x: 1.25, y: 3, w: 1, position: 2 });
      // Z keeps its place and becomes the third key of the row.
      expect(rectForCode(iso, "KeyZ")).toMatchObject({ x: 2.25, position: 3 });
    });

    it("moves the backslash key down beside the Enter key", () => {
      // Home row: Caps Lock 1.75 + 11 letter keys = 12.75.
      expect(rectForCode(iso, "Backslash")).toMatchObject({ x: 12.75, y: 2, w: 1, h: 1, rowIndex: 3, position: 13 });
    });

    it("draws a tall Enter over the top and home rows", () => {
      const enter = rectForCode(iso, "Enter");
      expect(enter).toMatchObject({ x: 13.5, y: 1, w: 1.5, h: 2, rowIndex: 3, position: 14 });
      expect(enter?.parts).toEqual([
        { x: 13.5, y: 1, w: 1.5, h: 1 },
        { x: 13.75, y: 2, w: 1.25, h: 1 },
      ]);
      expect(enter?.outline).toEqual([
        [13.5, 1],
        [15, 1],
        [15, 3],
        [13.75, 3],
        [13.75, 2],
        [13.5, 2],
      ]);
    });

    it("keeps Enter a plain key when the top row is not drawn", () => {
      const homeOnly = keyboardGeometry({ shape: "iso", rows: ["home"] });
      const enter = rectForCode(homeOnly, "Enter");
      expect(enter).toMatchObject({ x: 13.75, y: 0, w: 1.25, h: 1 });
      expect(enter?.outline).toBeNull();
      expect(overlappingPairs(homeOnly)).toEqual([]);
      expect(rowSpans(homeOnly)).toEqual([{ left: 0, right: 15 }]);
    });

    it("fills the top row when the home row is not drawn", () => {
      const topOnly = keyboardGeometry({ shape: "iso", rows: ["top"] });
      expect(rowSpans(topOnly)).toEqual([{ left: 0, right: 15 }]);
      expect(overlappingPairs(topOnly)).toEqual([]);
    });

    it("leaves ANSI keys rectangular", () => {
      const ansi = keyboardGeometry();
      expect(ansi.keys.every((k) => k.outline === null && k.parts.length === 1)).toBe(true);
      expect(rectForCode(ansi, "Enter")).toMatchObject({ x: 12.75, y: 2, w: 2.25, h: 1 });
    });
  });

  it("swaps Alt and the Windows key into Mac order: control, option, command", () => {
    const mac = keyboardGeometry({ macOrder: true });
    expect(rectForCode(mac, "ControlLeft")).toMatchObject({ x: 0, position: 1 });
    expect(rectForCode(mac, "AltLeft")).toMatchObject({ x: 1.25, position: 2 });
    expect(rectForCode(mac, "MetaLeft")).toMatchObject({ x: 2.5, position: 3 });
    expect(rectForCode(mac, "MetaRight")).toMatchObject({ x: 10, position: 5 });
    expect(rectForCode(mac, "AltRight")).toMatchObject({ x: 11.25, position: 6 });
    const pc = keyboardGeometry();
    expect(rectForCode(pc, "MetaLeft")).toMatchObject({ x: 1.25, position: 2 });
    expect(rectForCode(pc, "AltLeft")).toMatchObject({ x: 2.5, position: 3 });
  });
});

describe("neighbourCode", () => {
  const ansi = keyboardGeometry({ rows: ALL_ROWS });
  const iso = keyboardGeometry({ shape: "iso" });

  it("steps along a row", () => {
    expect(neighbourCode(ansi, "KeyF", "right")).toBe("KeyG");
    expect(neighbourCode(ansi, "KeyF", "left")).toBe("KeyD");
    expect(neighbourCode(ansi, "CapsLock", "left")).toBeNull();
    expect(neighbourCode(ansi, "Enter", "right")).toBeNull();
  });

  it("follows the finger column up and down", () => {
    // F is centred at 5.25: R covers 4.5–5.5 above, V covers 5.25–6.25 below.
    expect(neighbourCode(ansi, "KeyF", "up")).toBe("KeyR");
    expect(neighbourCode(ansi, "KeyF", "down")).toBe("KeyV");
    // J is centred at 8.25: U covers 7.5–8.5 above, M covers 8.25–9.25 below.
    expect(neighbourCode(ansi, "KeyJ", "up")).toBe("KeyU");
    expect(neighbourCode(ansi, "KeyJ", "down")).toBe("KeyM");
    expect(neighbourCode(ansi, "Space", "down")).toBeNull();
    expect(neighbourCode(ansi, "Escape", "up")).toBeNull();
  });

  it("crosses the gaps of the function row to the nearest key", () => {
    // 1 is centred at 1.5, between Esc (0–1) and F1 (2–3): a tie, the left one wins.
    expect(neighbourCode(ansi, "Digit1", "up")).toBe("Escape");
    // 5 is centred at 5.5, inside F4 (5–6).
    expect(neighbourCode(ansi, "Digit5", "up")).toBe("F4");
    expect(neighbourCode(ansi, "F4", "right")).toBe("F5");
  });

  it("treats the tall ISO Enter as one key", () => {
    expect(neighbourCode(iso, "BracketRight", "right")).toBe("Enter");
    expect(neighbourCode(iso, "Backslash", "right")).toBe("Enter");
    expect(neighbourCode(iso, "Enter", "left")).toBe("Backslash");
    expect(neighbourCode(iso, "Enter", "up")).toBe("Backspace");
    expect(neighbourCode(iso, "Enter", "down")).toBe("ShiftRight");
    expect(neighbourCode(iso, "BracketRight", "down")).toBe("Backslash");
    expect(neighbourCode(iso, "Backspace", "down")).toBe("Enter");
    expect(neighbourCode(iso, "ShiftLeft", "right")).toBe("IntlBackslash");
  });

  it("returns null for a key that is not drawn", () => {
    expect(neighbourCode(iso, "F1", "right")).toBeNull();
  });

  it("finds the ends of a row", () => {
    expect(rowEdgeCode(ansi, "KeyF", "start")).toBe("CapsLock");
    expect(rowEdgeCode(ansi, "KeyF", "end")).toBe("Enter");
    expect(rowEdgeCode(iso, "KeyP", "end")).toBe("Enter");
    expect(rowEdgeCode(iso, "KeyP", "start")).toBe("Tab");
    expect(rowEdgeCode(ansi, "Nope", "start")).toBeNull();
  });
});

describe("numpadGeometry", () => {
  const pad = numpadGeometry();

  it("places every number-pad key on a 4 × 5 grid with no overlap and no gap", () => {
    expect(pad.width).toBe(4);
    expect(pad.height).toBe(5);
    expect(pad.keys.map((k) => k.code)).toEqual(NUMPAD_KEYS.map((k) => k.code));
    expect(overlappingPairs(pad)).toEqual([]);
    // 4 × 5 cells, all covered.
    expect(pad.keys.reduce((sum, k) => sum + k.w * k.h, 0)).toBe(20);
  });

  it("keeps the tall and wide keys", () => {
    expect(rectForCode(pad, "NumpadAdd")).toMatchObject({ x: 3, y: 1, w: 1, h: 2 });
    expect(rectForCode(pad, "NumpadEnter")).toMatchObject({ x: 3, y: 3, w: 1, h: 2 });
    expect(rectForCode(pad, "Numpad0")).toMatchObject({ x: 0, y: 4, w: 2, h: 1, rowIndex: 5, position: 1 });
    expect(rectForCode(pad, "Numpad6")).toMatchObject({ rowIndex: 3, position: 3 });
  });

  it("has its bump on 5", () => {
    expect(bumpCodes(pad)).toEqual(["Numpad5"]);
  });

  it("moves between keys with the arrows", () => {
    expect(neighbourCode(pad, "Numpad5", "up")).toBe("Numpad8");
    expect(neighbourCode(pad, "Numpad5", "down")).toBe("Numpad2");
    expect(neighbourCode(pad, "Numpad6", "right")).toBe("NumpadAdd");
    expect(neighbourCode(pad, "Numpad9", "right")).toBe("NumpadAdd");
    expect(neighbourCode(pad, "Numpad2", "down")).toBe("Numpad0");
    expect(neighbourCode(pad, "NumpadAdd", "down")).toBe("NumpadEnter");
    expect(neighbourCode(pad, "NumpadEnter", "left")).toBe("Numpad3");
  });
});

describe("drawing helpers", () => {
  it("insets a rectangle on every side", () => {
    expect(
      insetOutline(
        [
          [0, 0],
          [2, 0],
          [2, 1],
          [0, 1],
        ],
        0.1,
      ),
    ).toEqual([
      [0.1, 0.1],
      [1.9, 0.1],
      [1.9, 0.9],
      [0.1, 0.9],
    ]);
  });

  it("insets the tall Enter, pushing the inner corner out", () => {
    const enter = rectForCode(keyboardGeometry({ shape: "iso" }), "Enter");
    const inset = insetOutline(enter?.outline ?? [], 0.05).map(([x, y]) => [Number(x.toFixed(4)), Number(y.toFixed(4))]);
    expect(inset).toEqual([
      [13.55, 1.05],
      [14.95, 1.05],
      [14.95, 2.95],
      [13.8, 2.95],
      // The inner corner moves right and up, so both arms stay the same distance from their neighbours.
      [13.8, 1.95],
      [13.55, 1.95],
    ]);
  });

  it("writes a closed path with one rounded corner per point", () => {
    const d = roundedPath(
      [
        [0, 0],
        [100, 0],
        [100, 100],
        [0, 100],
      ],
      10,
    );
    expect(d).toBe("M0 10Q0 0 10 0L90 0Q100 0 100 10L100 90Q100 100 90 100L10 100Q0 100 0 90Z");
  });
});

describe("keyLegend", () => {
  it("writes letters in upper case, once", () => {
    expect(keyLegend(qwerty, KEY_BY_CODE.get("KeyE")!)).toEqual({ kind: "char", main: "E" });
    expect(keyLegend(qwerty, KEY_BY_CODE.get("KeyE")!, { shifted: true })).toEqual({ kind: "char", main: "E" });
  });

  it("writes both legends on number and symbol keys, the shifted one above", () => {
    expect(keyLegend(qwerty, KEY_BY_CODE.get("Digit4")!)).toEqual({ kind: "pair", main: "4", upper: "$" });
    expect(keyLegend(qwerty, KEY_BY_CODE.get("Semicolon")!)).toEqual({ kind: "pair", main: ";", upper: ":" });
  });

  it("writes only the shifted legend when asked", () => {
    expect(keyLegend(qwerty, KEY_BY_CODE.get("Digit4")!, { shifted: true })).toEqual({ kind: "char", main: "$" });
  });

  it("follows the layout, not the key code", () => {
    // On Dvorak the S position prints o, and the Q position prints the quotes.
    expect(keyLegend(dvorak, KEY_BY_CODE.get("KeyS")!)).toEqual({ kind: "char", main: "O" });
    expect(keyLegend(dvorak, KEY_BY_CODE.get("KeyQ")!)).toEqual({ kind: "pair", main: "'", upper: '"' });
  });

  it("uses the label of a key that prints nothing, with Mac names when asked", () => {
    expect(keyLegend(qwerty, KEY_BY_CODE.get("Backspace")!)).toEqual({ kind: "word", main: "Backspace" });
    expect(keyLegend(qwerty, KEY_BY_CODE.get("Backspace")!, { legends: "mac" })).toEqual({ kind: "word", main: "delete" });
    expect(keyLegend(qwerty, KEY_BY_CODE.get("MetaLeft")!)).toEqual({ kind: "word", main: "Win" });
    expect(keyLegend(qwerty, KEY_BY_CODE.get("MetaLeft")!, { legends: "mac" })).toEqual({ kind: "word", main: "command" });
    expect(keyLegend(qwerty, KEY_BY_CODE.get("Tab")!, { legends: "mac" })).toEqual({ kind: "word", main: "Tab" });
  });

  it("gives the extra ISO key the backslash legends of the layout", () => {
    expect(keyLegend(qwerty, ISO_EXTRA_KEY)).toEqual({ kind: "pair", main: "\\", upper: "|" });
  });
});

describe("key names", () => {
  it("names a character key by what it prints", () => {
    expect(keyAccessibleName(qwerty, KEY_BY_CODE.get("KeyD")!)).toBe("D");
    expect(keyAccessibleName(qwerty, KEY_BY_CODE.get("Semicolon")!)).toBe(";");
    expect(keyAccessibleName(dvorak, KEY_BY_CODE.get("KeyS")!)).toBe("O");
  });

  it("names other keys in words", () => {
    expect(keyAccessibleName(qwerty, KEY_BY_CODE.get("ShiftLeft")!)).toBe("Left Shift");
    expect(keyAccessibleName(qwerty, KEY_BY_CODE.get("Space")!)).toBe("Space");
    expect(keyAccessibleName(qwerty, KEY_BY_CODE.get("MetaRight")!)).toBe("Right Windows key");
  });

  it("uses Mac names when the legends are Mac", () => {
    expect(keyAccessibleName(qwerty, KEY_BY_CODE.get("Backspace")!, "mac")).toBe("Delete");
    expect(keyAccessibleName(qwerty, KEY_BY_CODE.get("Enter")!, "mac")).toBe("Return");
    expect(keyAccessibleName(qwerty, KEY_BY_CODE.get("ControlLeft")!, "mac")).toBe("Left Control");
    expect(keyAccessibleName(qwerty, KEY_BY_CODE.get("MetaRight")!, "mac")).toBe("Right Command");
    expect(keyAccessibleName(qwerty, KEY_BY_CODE.get("AltLeft")!, "mac")).toBe("Left Option");
    expect(keyAccessibleName(qwerty, KEY_BY_CODE.get("ShiftLeft")!, "mac")).toBe("Left Shift");
  });

  it("names the extra ISO key", () => {
    expect(keyAccessibleName(qwerty, ISO_EXTRA_KEY)).toBe("Extra \\ key");
  });

  it("names a blank key by where it is", () => {
    expect(blankKeyName(3, 5)).toBe("blank key, row 3 position 5");
  });
});

describe("a UK keyboard", () => {
  const geometry = keyboardGeometry({ shape: "iso", rows: ALL_ROWS });
  const on = (code: string) => rectForCode(geometry, code)!.key;

  it("is drawn where the key table of the layout has its keys, so the words and the picture agree", () => {
    for (const key of keysOf(qwertyUk)) {
      const placed = rectForCode(geometry, key.code);
      const lower = placed?.parts.at(-1);
      expect([lower?.x, lower?.w], key.code).toEqual([key.x, key.w]);
    }
    expect(geometry.keys).toHaveLength(keysOf(qwertyUk).length);
  });

  it("has its own marks on the keys, and calls each key by what it prints", () => {
    expect(keyLegend(qwertyUk, on("Digit2"))).toEqual({ kind: "pair", main: "2", upper: '"' });
    expect(keyLegend(qwertyUk, on("Quote"))).toEqual({ kind: "pair", main: "'", upper: "@" });
    expect(keyLegend(qwertyUk, on("Backslash"))).toEqual({ kind: "pair", main: "#", upper: "~" });
    expect(keyLegend(qwertyUk, on(ISO_EXTRA_KEY.code))).toEqual({ kind: "pair", main: "\\", upper: "|" });
    expect(keyAccessibleName(qwertyUk, on("Backslash"))).toBe("#");
    expect(keyAccessibleName(qwertyUk, on(ISO_EXTRA_KEY.code))).toBe("\\");
    // In the US layout it is the second key with a backslash, so it is told apart.
    expect(keyAccessibleName(qwerty, on(ISO_EXTRA_KEY.code))).toBe("Extra \\ key");
  });
});
