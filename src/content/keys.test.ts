import { describe, expect, it } from "vitest";
import {
  CLUSTER_KEY_BY_CODE,
  EXTRA_KEY,
  HOME_CODES,
  HOME_CODE_BY_FINGER,
  KEYS,
  KEY_BY_CODE,
  MAC_LABELS,
  NAV_KEYS,
  NUMPAD_BUMP_CODE,
  NUMPAD_HOME_CODES,
  NUMPAD_KEYS,
  ROW_ORDER,
  SIX_KEY_ALTERNATE_FINGER,
  fingerOfCode,
  keyOn,
  keysOf,
  rowKeys,
  type ClusterKey,
} from "./keys";
import { qwerty } from "./layouts/qwerty";
import { qwertyUk } from "./layouts/qwerty-uk";
import { FINGERS, type Finger, type Row } from "./types";

const codes = (row: Row): string[] => rowKeys(row).map((k) => k.code);
const key = (code: string) => {
  const k = KEY_BY_CODE.get(code);
  if (!k) throw new Error(`no key ${code}`);
  return k;
};

/** The finger table from the brief, by physical position. */
const FINGER_TABLE: Record<Finger, string[]> = {
  "left-pinky": [
    "Backquote",
    "Digit1",
    "KeyQ",
    "KeyA",
    "KeyZ",
    "Tab",
    "CapsLock",
    "ShiftLeft",
    "ControlLeft",
    "Escape",
  ],
  "left-ring": ["Digit2", "KeyW", "KeyS", "KeyX"],
  "left-middle": ["Digit3", "KeyE", "KeyD", "KeyC"],
  "left-index": ["Digit4", "Digit5", "KeyR", "KeyT", "KeyF", "KeyG", "KeyV", "KeyB"],
  "left-thumb": ["AltLeft", "MetaLeft"],
  "right-thumb": ["Space", "AltRight", "MetaRight"],
  "right-index": ["Digit6", "Digit7", "KeyY", "KeyU", "KeyH", "KeyJ", "KeyN", "KeyM"],
  "right-middle": ["Digit8", "KeyI", "KeyK", "Comma"],
  "right-ring": ["Digit9", "KeyO", "KeyL", "Period"],
  "right-pinky": [
    "Digit0",
    "Minus",
    "Equal",
    "KeyP",
    "BracketLeft",
    "BracketRight",
    "Backslash",
    "Semicolon",
    "Quote",
    "Slash",
    "Backspace",
    "Enter",
    "ShiftRight",
    "ControlRight",
    "ContextMenu",
  ],
};

describe("KEYS", () => {
  it("lists every row in order, left to right", () => {
    expect(ROW_ORDER).toEqual(["function", "number", "top", "home", "bottom", "modifier"]);
    expect(codes("function")).toEqual([
      "Escape",
      "F1",
      "F2",
      "F3",
      "F4",
      "F5",
      "F6",
      "F7",
      "F8",
      "F9",
      "F10",
      "F11",
      "F12",
    ]);
    expect(codes("number")).toEqual([
      "Backquote",
      "Digit1",
      "Digit2",
      "Digit3",
      "Digit4",
      "Digit5",
      "Digit6",
      "Digit7",
      "Digit8",
      "Digit9",
      "Digit0",
      "Minus",
      "Equal",
      "Backspace",
    ]);
    expect(codes("top")).toEqual([
      "Tab",
      "KeyQ",
      "KeyW",
      "KeyE",
      "KeyR",
      "KeyT",
      "KeyY",
      "KeyU",
      "KeyI",
      "KeyO",
      "KeyP",
      "BracketLeft",
      "BracketRight",
      "Backslash",
    ]);
    expect(codes("home")).toEqual([
      "CapsLock",
      "KeyA",
      "KeyS",
      "KeyD",
      "KeyF",
      "KeyG",
      "KeyH",
      "KeyJ",
      "KeyK",
      "KeyL",
      "Semicolon",
      "Quote",
      "Enter",
    ]);
    expect(codes("bottom")).toEqual([
      "ShiftLeft",
      "KeyZ",
      "KeyX",
      "KeyC",
      "KeyV",
      "KeyB",
      "KeyN",
      "KeyM",
      "Comma",
      "Period",
      "Slash",
      "ShiftRight",
    ]);
    expect(codes("modifier")).toEqual([
      "ControlLeft",
      "MetaLeft",
      "AltLeft",
      "Space",
      "AltRight",
      "MetaRight",
      "ContextMenu",
      "ControlRight",
    ]);
  });

  it("has 74 keys with unique codes", () => {
    // 13 function + 14 number + 14 top + 13 home + 12 bottom + 8 modifier = 74
    expect(KEYS).toHaveLength(74);
    expect(new Set(KEYS.map((k) => k.code)).size).toBe(74);
    expect(KEY_BY_CODE.size).toBe(74);
    for (const k of KEYS) expect(KEY_BY_CODE.get(k.code)).toBe(k);
  });

  it("is ordered row by row, so KEYS can be drawn as it is", () => {
    expect(KEYS.map((k) => k.code)).toEqual(ROW_ORDER.flatMap((row) => codes(row)));
  });

  it("fills each typing row from 0 to 15 key units with no gap or overlap", () => {
    // number 13×1 + 2 = 15; top 1.5 + 12 + 1.5 = 15; home 1.75 + 11 + 2.25 = 15;
    // bottom 2.25 + 10 + 2.75 = 15; modifier 3×1.25 + 6.25 + 4×1.25 = 15.
    for (const row of ["number", "top", "home", "bottom", "modifier"] as const) {
      let edge = 0;
      for (const k of rowKeys(row)) {
        expect(k.x, `${k.code} starts where the key before it ends`).toBeCloseTo(edge, 10);
        edge = k.x + k.w;
      }
      expect(edge, row).toBeCloseTo(15, 10);
    }
  });

  it("places the function row in its three groups of four", () => {
    const xs = Object.fromEntries(rowKeys("function").map((k) => [k.code, k.x]));
    expect(xs).toEqual({
      Escape: 0,
      F1: 2,
      F2: 3,
      F3: 4,
      F4: 5,
      F5: 6.5,
      F6: 7.5,
      F7: 8.5,
      F8: 9.5,
      F9: 11,
      F10: 12,
      F11: 13,
      F12: 14,
    });
    for (const k of rowKeys("function")) expect(k.w).toBe(1);
  });

  it("matches the ANSI geometry of the brief", () => {
    const at = (code: string) => [key(code).x, key(code).w];
    expect(at("Backquote")).toEqual([0, 1]);
    expect(at("Digit1")).toEqual([1, 1]);
    expect(at("Digit0")).toEqual([10, 1]);
    expect(at("Minus")).toEqual([11, 1]);
    expect(at("Equal")).toEqual([12, 1]);
    expect(at("Backspace")).toEqual([13, 2]);
    expect(at("Tab")).toEqual([0, 1.5]);
    expect(at("KeyQ")).toEqual([1.5, 1]);
    expect(at("KeyP")).toEqual([10.5, 1]);
    expect(at("BracketLeft")).toEqual([11.5, 1]);
    expect(at("BracketRight")).toEqual([12.5, 1]);
    expect(at("Backslash")).toEqual([13.5, 1.5]);
    expect(at("CapsLock")).toEqual([0, 1.75]);
    expect(at("KeyA")).toEqual([1.75, 1]);
    expect(at("KeyL")).toEqual([9.75, 1]);
    expect(at("Semicolon")).toEqual([10.75, 1]);
    expect(at("Quote")).toEqual([11.75, 1]);
    expect(at("Enter")).toEqual([12.75, 2.25]);
    expect(at("ShiftLeft")).toEqual([0, 2.25]);
    expect(at("KeyZ")).toEqual([2.25, 1]);
    expect(at("KeyM")).toEqual([8.25, 1]);
    expect(at("Comma")).toEqual([9.25, 1]);
    expect(at("Period")).toEqual([10.25, 1]);
    expect(at("Slash")).toEqual([11.25, 1]);
    expect(at("ShiftRight")).toEqual([12.25, 2.75]);
    expect(at("ControlLeft")).toEqual([0, 1.25]);
    expect(at("MetaLeft")).toEqual([1.25, 1.25]);
    expect(at("AltLeft")).toEqual([2.5, 1.25]);
    expect(at("Space")).toEqual([3.75, 6.25]);
    expect(at("AltRight")).toEqual([10, 1.25]);
    expect(at("MetaRight")).toEqual([11.25, 1.25]);
    expect(at("ContextMenu")).toEqual([12.5, 1.25]);
    expect(at("ControlRight")).toEqual([13.75, 1.25]);
  });

  it("gives every listed key the finger of the standard touch-typing table", () => {
    for (const finger of FINGERS) {
      for (const code of FINGER_TABLE[finger]) {
        expect(key(code).finger, code).toBe(finger);
      }
    }
  });

  it("gives each function key the finger of the number key below it", () => {
    // A function key sits over one number key (F1 over 2) or between two (F6 over 7 and 8).
    // Between two, the right one wins: finger columns lean left as they go up
    // (K 9.25 → I 9.0 → 8 8.5 → F6 8.0, by key centre).
    const below: Record<string, string> = {
      F1: "Digit2",
      F2: "Digit3",
      F3: "Digit4",
      F4: "Digit5",
      F5: "Digit7",
      F6: "Digit8",
      F7: "Digit9",
      F8: "Digit0",
      F9: "Minus",
      F10: "Equal",
      F11: "Backspace",
      F12: "Backspace",
    };
    for (const [fn, num] of Object.entries(below)) {
      const f = key(fn);
      const n = key(num);
      const centre = f.x + f.w / 2;
      expect(centre, `${fn} is over ${num}`).toBeGreaterThanOrEqual(n.x);
      expect(centre, `${fn} is over ${num}`).toBeLessThan(n.x + n.w);
      expect(f.finger, fn).toBe(n.finger);
    }
    expect(rowKeys("function").map((k) => k.finger)).toEqual([
      "left-pinky",
      "left-ring",
      "left-middle",
      "left-index",
      "left-index",
      "right-index",
      "right-middle",
      "right-ring",
      "right-pinky",
      "right-pinky",
      "right-pinky",
      "right-pinky",
      "right-pinky",
    ]);
  });

  it("derives the hand and the home key from the finger", () => {
    expect(HOME_CODE_BY_FINGER).toEqual({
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
    });
    for (const k of KEYS) {
      expect(k.hand, k.code).toBe(k.finger.split("-")[0]);
      expect(k.homeCode, k.code).toBe(HOME_CODE_BY_FINGER[k.finger]);
      if (k.homeCode) expect(key(k.homeCode).finger, k.code).toBe(k.finger);
    }
  });

  it("names the eight home keys left to right and marks the two bumps", () => {
    expect(HOME_CODES).toEqual(["KeyA", "KeyS", "KeyD", "KeyF", "KeyJ", "KeyK", "KeyL", "Semicolon"]);
    for (const code of HOME_CODES) expect(key(code).homeCode).toBe(code);
    expect(KEYS.filter((k) => k.bump).map((k) => k.code)).toEqual(["KeyF", "KeyJ"]);
  });

  it("sorts keys into kinds", () => {
    const ofKind = (kind: string) => KEYS.filter((k) => k.kind === kind).map((k) => k.code);
    // 13 number-row + 13 top-row + 11 home-row + 10 bottom-row character keys = 47
    expect(ofKind("char")).toHaveLength(47);
    expect(ofKind("space")).toEqual(["Space"]);
    expect(ofKind("modifier").sort()).toEqual(
      [
        "CapsLock",
        "ShiftLeft",
        "ShiftRight",
        "ControlLeft",
        "ControlRight",
        "AltLeft",
        "AltRight",
        "MetaLeft",
        "MetaRight",
      ].sort(),
    );
    expect(ofKind("action").sort()).toEqual(
      [
        "Escape",
        "F1",
        "F2",
        "F3",
        "F4",
        "F5",
        "F6",
        "F7",
        "F8",
        "F9",
        "F10",
        "F11",
        "F12",
        "Backspace",
        "Tab",
        "Enter",
        "ContextMenu",
      ].sort(),
    );
  });

  it("labels every key that prints no character, and no key that does", () => {
    for (const k of KEYS) {
      if (k.kind === "char") expect(k.label, k.code).toBe("");
      else expect(k.label, k.code).not.toBe("");
    }
    expect(key("Tab").label).toBe("Tab");
    expect(key("ShiftLeft").label).toBe("Shift");
    expect(key("ShiftRight").label).toBe("Shift");
    expect(key("Escape").label).toBe("Esc");
    expect(key("F11").label).toBe("F11");
  });

  it("offers Mac legends only for keys that exist", () => {
    for (const code of Object.keys(MAC_LABELS)) expect(KEY_BY_CODE.has(code), code).toBe(true);
    expect(MAC_LABELS.MetaLeft).toBe("command");
    expect(MAC_LABELS.AltRight).toBe("option");
  });

  it("types 6 with the right index by default and names the alternative", () => {
    expect(key("Digit6").finger).toBe("right-index");
    expect(SIX_KEY_ALTERNATE_FINGER).toBe("left-index");
  });
});

/** Every grid cell a cluster key covers, as "col,row". */
const cells = (k: ClusterKey): string[] => {
  const out: string[] = [];
  for (let c = k.col; c < k.col + k.w; c++) for (let r = k.row; r < k.row + k.h; r++) out.push(`${c},${r}`);
  return out;
};

describe("NAV_KEYS", () => {
  it("has the ten navigation keys, each once", () => {
    expect(NAV_KEYS.map((k) => k.code).sort()).toEqual(
      [
        "Delete",
        "Home",
        "End",
        "PageUp",
        "PageDown",
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
        "Insert",
      ].sort(),
    );
  });

  it("lays them out as the block above the arrows, with no two keys in one cell", () => {
    const at = Object.fromEntries(NAV_KEYS.map((k) => [k.code, [k.col, k.row]]));
    expect(at).toEqual({
      Insert: [0, 0],
      Home: [1, 0],
      PageUp: [2, 0],
      Delete: [0, 1],
      End: [1, 1],
      PageDown: [2, 1],
      ArrowUp: [1, 3],
      ArrowLeft: [0, 4],
      ArrowDown: [1, 4],
      ArrowRight: [2, 4],
    });
    const all = NAV_KEYS.flatMap(cells);
    expect(new Set(all).size).toBe(all.length);
  });

  it("uses the right hand, one finger per column, and labels every key", () => {
    const byCol = ["right-index", "right-middle", "right-ring"];
    for (const k of NAV_KEYS) {
      expect(k.finger, k.code).toBe(byCol[k.col]);
      expect(k.label, k.code).not.toBe("");
    }
  });
});

describe("NUMPAD_KEYS", () => {
  it("has the seventeen number-pad keys, each once", () => {
    expect(NUMPAD_KEYS.map((k) => k.code)).toEqual([
      "NumLock",
      "NumpadDivide",
      "NumpadMultiply",
      "NumpadSubtract",
      "Numpad7",
      "Numpad8",
      "Numpad9",
      "NumpadAdd",
      "Numpad4",
      "Numpad5",
      "Numpad6",
      "Numpad1",
      "Numpad2",
      "Numpad3",
      "NumpadEnter",
      "Numpad0",
      "NumpadDecimal",
    ]);
  });

  it("fills a 4 × 5 grid exactly", () => {
    // 14 single keys + tall Add (2) + tall Enter (2) + wide 0 (2) = 20 cells = 4 columns × 5 rows
    const all = NUMPAD_KEYS.flatMap(cells);
    expect(all).toHaveLength(20);
    expect(new Set(all).size).toBe(20);
    const pad = Object.fromEntries(NUMPAD_KEYS.map((k) => [k.code, [k.col, k.row, k.w, k.h]]));
    expect(pad.NumLock).toEqual([0, 0, 1, 1]);
    expect(pad.NumpadSubtract).toEqual([3, 0, 1, 1]);
    expect(pad.Numpad7).toEqual([0, 1, 1, 1]);
    expect(pad.NumpadAdd).toEqual([3, 1, 1, 2]);
    expect(pad.Numpad5).toEqual([1, 2, 1, 1]);
    expect(pad.Numpad3).toEqual([2, 3, 1, 1]);
    expect(pad.NumpadEnter).toEqual([3, 3, 1, 2]);
    expect(pad.Numpad0).toEqual([0, 4, 2, 1]);
    expect(pad.NumpadDecimal).toEqual([2, 4, 1, 1]);
  });

  it("assigns the number-pad fingers of the brief", () => {
    const finger = Object.fromEntries(NUMPAD_KEYS.map((k) => [k.code, k.finger]));
    for (const code of ["Numpad4", "Numpad7", "Numpad1"]) expect(finger[code], code).toBe("right-index");
    for (const code of ["Numpad5", "Numpad8", "Numpad2", "NumpadDivide"])
      expect(finger[code], code).toBe("right-middle");
    for (const code of ["Numpad6", "Numpad9", "Numpad3", "NumpadDecimal", "NumpadMultiply"])
      expect(finger[code], code).toBe("right-ring");
    for (const code of ["NumpadSubtract", "NumpadAdd", "NumpadEnter"])
      expect(finger[code], code).toBe("right-pinky");
    expect(finger.Numpad0).toBe("right-thumb");
    expect(finger.NumLock).toBe("right-index");
  });

  it("labels each key with what it prints or does", () => {
    const label = Object.fromEntries(NUMPAD_KEYS.map((k) => [k.code, k.label]));
    expect(label.Numpad7).toBe("7");
    expect(label.Numpad0).toBe("0");
    expect(label.NumpadDivide).toBe("/");
    expect(label.NumpadMultiply).toBe("*");
    expect(label.NumpadSubtract).toBe("-");
    expect(label.NumpadAdd).toBe("+");
    expect(label.NumpadDecimal).toBe(".");
    expect(label.NumpadEnter).toBe("Enter");
    expect(label.NumLock).toBe("Num Lock");
  });

  it("rests on 4, 5 and 6, with the bump on 5", () => {
    expect(NUMPAD_HOME_CODES).toEqual(["Numpad4", "Numpad5", "Numpad6"]);
    expect(NUMPAD_BUMP_CODE).toBe("Numpad5");
  });
});

describe("cluster lookups", () => {
  it("finds every navigation and number-pad key by code, and no main-block key", () => {
    expect(CLUSTER_KEY_BY_CODE.size).toBe(NAV_KEYS.length + NUMPAD_KEYS.length);
    for (const k of [...NAV_KEYS, ...NUMPAD_KEYS]) {
      expect(CLUSTER_KEY_BY_CODE.get(k.code)).toBe(k);
      expect(KEY_BY_CODE.has(k.code), `${k.code} is not also a main-block key`).toBe(false);
    }
  });

  it("answers the finger for any key code", () => {
    expect(fingerOfCode("KeyE")).toBe("left-middle");
    expect(fingerOfCode("ArrowDown")).toBe("right-middle");
    expect(fingerOfCode("Numpad0")).toBe("right-thumb");
    expect(fingerOfCode("NoSuchKey")).toBeNull();
    // Not in the list of a US keyboard, but the left pinky presses it wherever it exists.
    expect(fingerOfCode("IntlBackslash")).toBe("left-pinky");
  });
});

describe("the keys of a UK keyboard", () => {
  const uk = keysOf(qwertyUk);

  it("leaves the list of every other layout as it is", () => {
    expect(keysOf(qwerty)).toBe(KEYS);
    expect(keyOn(qwerty, "Backslash")).toBe(KEY_BY_CODE.get("Backslash"));
    expect(keyOn(qwerty, EXTRA_KEY.code)).toBeUndefined();
    for (const row of ROW_ORDER) expect(rowKeys(row, qwerty)).toBe(rowKeys(row));
  });

  it("has one key more, the one beside the left Shift", () => {
    // 74 keys of a US keyboard and one.
    expect(uk).toHaveLength(75);
    expect(new Set(uk.map((k) => k.code)).size).toBe(75);
    expect(uk.filter((k) => !KEY_BY_CODE.has(k.code))).toEqual([EXTRA_KEY]);
    expect(EXTRA_KEY).toMatchObject({ code: "IntlBackslash", kind: "char", finger: "left-pinky", hand: "left", homeCode: "KeyA" });
  });

  it("puts # beside Enter on the home row and \\ between the left Shift and Z", () => {
    const row = (name: Row) => rowKeys(name, qwertyUk).map((k) => k.code);
    expect(row("top").at(-1)).toBe("BracketRight");
    expect(row("home").slice(-4)).toEqual(["Semicolon", "Quote", "Backslash", "Enter"]);
    expect(row("bottom").slice(0, 3)).toEqual(["ShiftLeft", "IntlBackslash", "KeyZ"]);
    expect(row("number")).toEqual(codes("number"));
    expect(row("modifier")).toEqual(codes("modifier"));
  });

  it("moves only the keys whose shape differs, and leaves no gap in a row", () => {
    // Home row: A starts at 1.75, eleven keys on is 12.75, where # starts; Enter takes 13.75 to 15.
    expect(keyOn(qwertyUk, "Backslash")).toMatchObject({ row: "home", x: 12.75, w: 1 });
    expect(keyOn(qwertyUk, "Enter")).toMatchObject({ row: "home", x: 13.75, w: 1.25 });
    expect(keyOn(qwertyUk, "ShiftLeft")).toMatchObject({ x: 0, w: 1.25 });
    const moved = uk.filter((k) => KEY_BY_CODE.has(k.code) && KEY_BY_CODE.get(k.code) !== k).map((k) => k.code);
    expect(moved.sort()).toEqual(["Backslash", "Enter", "ShiftLeft"]);
    for (const name of ["number", "home", "bottom", "modifier"] as const) {
      let x = 0;
      for (const k of rowKeys(name, qwertyUk)) {
        expect(k.x, k.code).toBe(x);
        x += k.w;
      }
      expect(x, name).toBe(15);
    }
  });

  it("lists the keys row by row, as KEYS does", () => {
    expect(uk).toEqual(ROW_ORDER.flatMap((row) => rowKeys(row, qwertyUk)));
    for (const k of uk) expect(keyOn(qwertyUk, k.code)).toBe(k);
  });
});
