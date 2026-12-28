import { describe, expect, it } from "vitest";
import {
  FINGER_TOKEN,
  ROW_STAGGER,
  SPECIAL_KEYS,
  SPECIAL_KEY_BY_CODE,
  charsForFinger,
  codeToChar,
  fingerFor,
  fingerLabel,
  handFor,
  instructionFor,
  instructionForCode,
  isCorrectShift,
  keyName,
  locate,
  neighbour,
  reachFor,
  reachForCode,
  shiftSideFor,
} from "./keyboard";
import { KEYS, KEY_BY_CODE, NAV_KEYS, NUMPAD_KEYS } from "./keys";
import { LAYOUTS, LAYOUT_IDS } from "./layouts";
import { FINGERS, PRINTABLE, type Finger } from "./types";

const qwerty = LAYOUTS.qwerty;
const dvorak = LAYOUTS.dvorak;
const ALL_CODES = [...KEYS, ...NAV_KEYS, ...NUMPAD_KEYS].map((k) => k.code);

describe("locate", () => {
  it("finds every printable character on every layout, on the key that prints it", () => {
    for (const id of LAYOUT_IDS) {
      const layout = LAYOUTS[id];
      for (const ch of PRINTABLE) {
        const loc = locate(layout, ch);
        expect(loc, `${id} ${ch}`).not.toBeNull();
        expect(loc!.key.kind).toBe("char");
        expect(layout.chars[loc!.key.code][loc!.shift ? 1 : 0], `${id} ${ch}`).toBe(ch);
      }
    }
  });

  it("knows which characters need Shift", () => {
    expect(locate(qwerty, "e")).toEqual({ key: KEY_BY_CODE.get("KeyE"), shift: false });
    expect(locate(qwerty, "E")).toEqual({ key: KEY_BY_CODE.get("KeyE"), shift: true });
    expect(locate(qwerty, "$")).toEqual({ key: KEY_BY_CODE.get("Digit4"), shift: true });
    expect(locate(dvorak, "e")).toEqual({ key: KEY_BY_CODE.get("KeyD"), shift: false });
  });

  it("puts a space on the space bar and a line break on Enter", () => {
    expect(locate(qwerty, " ")).toEqual({ key: KEY_BY_CODE.get("Space"), shift: false });
    expect(locate(qwerty, "\n")).toEqual({ key: KEY_BY_CODE.get("Enter"), shift: false });
  });

  it("returns null for anything the keyboard cannot type directly", () => {
    expect(locate(qwerty, "é")).toBeNull();
    expect(locate(qwerty, "")).toBeNull();
    expect(locate(qwerty, "ab")).toBeNull();
    expect(locate(qwerty, "\t")).toBeNull();
  });
});

describe("fingerFor and handFor", () => {
  /** The finger table of the brief, as the characters QWERTY prints on those keys. */
  const QWERTY_FINGERS: Record<Finger, string> = {
    "left-pinky": "`1qaz",
    "left-ring": "2wsx",
    "left-middle": "3edc",
    "left-index": "45rtfgvb",
    "left-thumb": "",
    "right-thumb": " ",
    "right-index": "67yuhjnm",
    "right-middle": "8ik,",
    "right-ring": "9ol.",
    "right-pinky": "0-=p[]\\;'/\n",
  };

  it("follows the standard touch-typing table on QWERTY", () => {
    for (const finger of FINGERS) {
      for (const ch of QWERTY_FINGERS[finger]) {
        expect(fingerFor(qwerty, ch), JSON.stringify(ch)).toBe(finger);
        expect(handFor(qwerty, ch), JSON.stringify(ch)).toBe(finger.split("-")[0]);
      }
    }
  });

  it("covers all 47 unshifted characters in that table", () => {
    // 5 + 4 + 4 + 8 + 8 + 4 + 4 + 10 = 47 (space and Enter are extra)
    const chars = Object.values(QWERTY_FINGERS).join("").replace(/[ \n]/g, "");
    expect(new Set(chars).size).toBe(47);
  });

  it("gives a shifted character the finger of its key", () => {
    expect(fingerFor(qwerty, "E")).toBe("left-middle");
    expect(fingerFor(qwerty, "?")).toBe("right-pinky");
    expect(fingerFor(qwerty, "^")).toBe("right-index");
    expect(handFor(qwerty, "!")).toBe("left");
  });

  it("goes by the physical key, so a letter changes finger with the layout", () => {
    // Dvorak prints e on the D-position (left middle) and t on the K-position (right middle).
    expect(fingerFor(dvorak, "e")).toBe("left-middle");
    expect(fingerFor(dvorak, "t")).toBe("right-middle");
    expect(fingerFor(LAYOUTS.colemak, "n")).toBe("right-index");
  });

  it("returns null for a character that is not on the keyboard", () => {
    expect(fingerFor(qwerty, "é")).toBeNull();
    expect(handFor(qwerty, "é")).toBeNull();
  });
});

describe("shiftSideFor and isCorrectShift", () => {
  it("picks the Shift key on the hand opposite the key", () => {
    expect(shiftSideFor(qwerty, "A")).toBe("right");
    expect(shiftSideFor(qwerty, "J")).toBe("left");
    expect(shiftSideFor(qwerty, "?")).toBe("left");
    expect(shiftSideFor(qwerty, "!")).toBe("right");
    expect(shiftSideFor(qwerty, "T")).toBe("right");
    expect(shiftSideFor(qwerty, "Y")).toBe("left");
  });

  it("needs no Shift for plain characters, space or Enter", () => {
    expect(shiftSideFor(qwerty, "a")).toBeNull();
    expect(shiftSideFor(qwerty, "7")).toBeNull();
    expect(shiftSideFor(qwerty, " ")).toBeNull();
    expect(shiftSideFor(qwerty, "\n")).toBeNull();
    expect(shiftSideFor(qwerty, "é")).toBeNull();
  });

  it("follows the layout", () => {
    // Dvorak: capital E is on the D-position (left hand), capital H on the J-position (right hand).
    expect(shiftSideFor(dvorak, "E")).toBe("right");
    expect(shiftSideFor(dvorak, "H")).toBe("left");
  });

  it("accepts only the opposite-hand Shift for a character that needs one", () => {
    expect(isCorrectShift(qwerty, "A", "right")).toBe(true);
    expect(isCorrectShift(qwerty, "A", "left")).toBe(false);
    expect(isCorrectShift(qwerty, "J", "left")).toBe(true);
    expect(isCorrectShift(qwerty, "J", "right")).toBe(false);
    expect(isCorrectShift(qwerty, "A", null)).toBe(false);
    expect(isCorrectShift(qwerty, "A", undefined)).toBe(false);
  });

  it("goes by the key that was pressed where the keyboard has the character on another one", () => {
    // A UK keyboard has " on the 2, which the left hand presses: Shift is for the right hand.
    expect(shiftSideFor(qwerty, '"', "right", "Digit2")).toBe("right");
    // It has | beside the left Shift. No US keyboard has that key, and the left pinky presses it.
    expect(shiftSideFor(qwerty, "|", "right", "IntlBackslash")).toBe("right");
    expect(shiftSideFor(qwerty, '"', "right", "Quote")).toBe("left");
    expect(shiftSideFor(qwerty, "a", "right", "KeyQ")).toBeNull();
    // A key the table does not know says nothing about hands.
    expect(shiftSideFor(qwerty, '"', "right", "")).toBe("left");
    expect(isCorrectShift(qwerty, '"', "right", "right", "Digit2")).toBe(true);
    expect(isCorrectShift(qwerty, '"', "left", "right", "Digit2")).toBe(false);
  });

  it("has nothing to object to when no Shift is needed", () => {
    expect(isCorrectShift(qwerty, "a", null)).toBe(true);
    expect(isCorrectShift(qwerty, "a", undefined)).toBe(true);
    expect(isCorrectShift(qwerty, " ", "left")).toBe(true);
    expect(isCorrectShift(qwerty, "\n", "right")).toBe(true);
  });
});

describe("codeToChar", () => {
  it("prints what the layout puts on a key", () => {
    expect(codeToChar(qwerty, "KeyE", false)).toBe("e");
    expect(codeToChar(qwerty, "KeyE", true)).toBe("E");
    expect(codeToChar(qwerty, "Digit4", true)).toBe("$");
    expect(codeToChar(dvorak, "KeyD", false)).toBe("e");
    expect(codeToChar(LAYOUTS["colemak-dh"], "KeyH", true)).toBe("M");
  });

  it("types a space and a line break on every layout", () => {
    for (const id of LAYOUT_IDS) {
      expect(codeToChar(LAYOUTS[id], "Space", false)).toBe(" ");
      expect(codeToChar(LAYOUTS[id], "Space", true)).toBe(" ");
      expect(codeToChar(LAYOUTS[id], "Enter", false)).toBe("\n");
    }
  });

  it("returns null for keys that print nothing", () => {
    for (const code of ["Tab", "ShiftLeft", "Backspace", "Escape", "F5", "ArrowUp", "NoSuchKey"]) {
      expect(codeToChar(qwerty, code, false), code).toBeNull();
    }
  });

  it("is the inverse of locate for every printable character", () => {
    for (const id of LAYOUT_IDS) {
      for (const ch of PRINTABLE + " \n") {
        const loc = locate(LAYOUTS[id], ch)!;
        expect(codeToChar(LAYOUTS[id], loc.key.code, loc.shift), `${id} ${JSON.stringify(ch)}`).toBe(ch);
      }
    }
  });
});

describe("reachFor", () => {
  /*
   * How the expected texts were worked out by hand. A key's column is its centre
   * (x + w/2) minus the stagger of its row (number −0.75, top −0.25, home 0,
   * bottom +0.5); the sideways distance is that column minus the home key's centre.
   *
   *   home centres: A 2.25, S 3.25, D 4.25, F 5.25, J 8.25, K 9.25, L 10.25, ; 11.25
   *   E  3.5 + 0.5 + 0.25 = 4.25  → D + 0        T  5.5 + 0.5 + 0.25 = 6.25  → F + 1
   *   Y  6.5 + 0.5 + 0.25 = 7.25  → J − 1        V  5.25 + 0.5 − 0.5 = 5.25  → F + 0
   *   B  6.25 + 0.5 − 0.5 = 6.25  → F + 1        N  7.25 + 0.5 − 0.5 = 7.25  → J − 1
   *   M  8.25 + 0.5 − 0.5 = 8.25  → J + 0        G  5.75 + 0.5 = 6.25        → F + 1
   *   H  6.75 + 0.5 = 7.25        → J − 1        4  4 + 0.5 + 0.75 = 5.25    → F + 0
   *   5  5 + 0.5 + 0.75 = 6.25    → F + 1        6  6 + 0.5 + 0.75 = 7.25    → J − 1
   *   `  0 + 0.5 + 0.75 = 1.25    → A − 1        =  12 + 0.5 + 0.75 = 13.25  → ; + 2
   *   ]  12.5 + 0.5 + 0.25 = 13.25 → ; + 2       \  13.5 + 0.75 + 0.25 = 14.5 → ; + 3.25 ≈ 3
   *   '  11.75 + 0.5 = 12.25      → ; + 1        /  11.25 + 0.5 − 0.5 = 11.25 → ; + 0
   */
  const QWERTY_REACH: Record<string, string> = {
    "`": "two rows up and left from A",
    "1": "two rows up from A",
    "2": "two rows up from S",
    "3": "two rows up from D",
    "4": "two rows up from F",
    "5": "two rows up and right from F",
    "6": "two rows up and left from J",
    "7": "two rows up from J",
    "8": "two rows up from K",
    "9": "two rows up from L",
    "0": "two rows up from ;",
    "-": "two rows up and right from ;",
    "=": "two rows up and two keys right from ;",
    q: "up from A",
    w: "up from S",
    e: "up from D",
    r: "up from F",
    t: "up and right from F",
    y: "up and left from J",
    u: "up from J",
    i: "up from K",
    o: "up from L",
    p: "up from ;",
    "[": "up and right from ;",
    "]": "up and two keys right from ;",
    "\\": "up and three keys right from ;",
    a: "home key",
    s: "home key",
    d: "home key",
    f: "home key",
    g: "right from F",
    h: "left from J",
    j: "home key",
    k: "home key",
    l: "home key",
    ";": "home key",
    "'": "right from ;",
    z: "down from A",
    x: "down from S",
    c: "down from D",
    v: "down from F",
    b: "down and right from F",
    n: "down and left from J",
    m: "down from J",
    ",": "down from K",
    ".": "down from L",
    "/": "down from ;",
  };

  it("uses the stagger of a real keyboard", () => {
    expect(ROW_STAGGER).toEqual({ function: -0.75, number: -0.75, top: -0.25, home: 0, bottom: 0.5, modifier: 0.5 });
  });

  it("describes all 47 QWERTY character keys from their geometry", () => {
    expect(Object.keys(QWERTY_REACH)).toHaveLength(47);
    for (const [ch, text] of Object.entries(QWERTY_REACH)) {
      expect(reachFor(qwerty, ch).text, ch).toBe(text);
    }
  });

  it("passes the eleven checks of the brief", () => {
    const text = (ch: string) => reachFor(qwerty, ch).text;
    expect(text("e")).toBe("up from D");
    expect(text("t")).toBe("up and right from F");
    expect(text("v")).toBe("down from F");
    expect(text("b")).toBe("down and right from F");
    expect(text("n")).toBe("down and left from J");
    expect(text("m")).toBe("down from J");
    expect(text("y")).toBe("up and left from J");
    expect(text("g")).toBe("right from F");
    expect(text("h")).toBe("left from J");
    expect(text("4")).toBe("two rows up from F");
    expect(text("6")).toBe("two rows up and left from J");
  });

  it("marks the eight home keys and names the home key of every other key", () => {
    for (const ch of "asdfjkl;") {
      expect(reachFor(qwerty, ch), ch).toEqual({ homeChar: ch.toUpperCase(), isHome: true, text: "home key" });
    }
    expect(reachFor(qwerty, "e")).toEqual({ homeChar: "D", isHome: false, text: "up from D" });
    expect(reachFor(qwerty, "/")).toEqual({ homeChar: ";", isHome: false, text: "down from ;" });
    expect(reachFor(qwerty, "g").isHome).toBe(false);
  });

  it("gives a shifted character the reach of its key", () => {
    expect(reachFor(qwerty, "E")).toEqual(reachFor(qwerty, "e"));
    expect(reachFor(qwerty, "?")).toEqual({ homeChar: ";", isHome: false, text: "down from ;" });
    expect(reachFor(qwerty, ":")).toEqual({ homeChar: ";", isHome: true, text: "home key" });
    expect(reachFor(qwerty, "$").text).toBe("two rows up from F");
  });

  it("names the home key by what the layout prints on it", () => {
    // Dvorak: p is on the R-position, above the F-position, which prints u.
    expect(reachFor(dvorak, "p")).toEqual({ homeChar: "U", isHome: false, text: "up from U" });
    // Dvorak: s is on the ;-position, a home key; l is on the P-position above it.
    expect(reachFor(dvorak, "s")).toEqual({ homeChar: "S", isHome: true, text: "home key" });
    expect(reachFor(dvorak, "l").text).toBe("up from S");
    // Colemak: ; is on the P-position, above the ;-position, which prints o.
    expect(reachFor(LAYOUTS.colemak, ";").text).toBe("up from O");
  });

  it("has a reach text for every printable character on every layout", () => {
    for (const id of LAYOUT_IDS) {
      for (const ch of PRINTABLE) {
        const reach = reachFor(LAYOUTS[id], ch);
        expect(reach.text, `${id} ${ch}`).not.toBe("");
        expect(reach.homeChar, `${id} ${ch}`).not.toBeNull();
        expect(reach.text === "home key", `${id} ${ch}`).toBe(reach.isHome);
      }
    }
  });

  it("uses hand-written texts for space, Enter and the other wide keys", () => {
    expect(reachFor(qwerty, " ")).toEqual({
      homeChar: null,
      isHome: false,
      text: "the long bar at the bottom, under your thumbs",
    });
    expect(reachFor(qwerty, "\n")).toEqual({
      homeChar: ";",
      isHome: false,
      text: "at the right edge of the keyboard, two keys right from ;",
    });
    const text = (code: string) => reachForCode(qwerty, code).text;
    expect(text("Tab")).toBe("at the left edge of the keyboard, up and left from A");
    expect(text("CapsLock")).toBe("at the left edge of the keyboard, left from A");
    expect(text("ShiftLeft")).toBe("at the left edge of the keyboard, down and left from A");
    expect(text("ShiftRight")).toBe("at the right edge of the keyboard, down and right from ;");
    expect(text("Backspace")).toBe("at the right end of the number row, far up and right from ;");
    expect(text("ControlLeft")).toBe("the bottom left corner of the keyboard");
    expect(text("ControlRight")).toBe("the bottom right corner of the keyboard");
    expect(text("Escape")).toBe("the top left corner of the keyboard");
  });

  it("says which number keys a function key is above", () => {
    // F1 spans x 2–3, exactly over 2; F5 spans 6.5–7.5, over half of 6 and half of 7;
    // F9 spans 11–12, over the - key; F12 spans 14–15, over the right half of Backspace.
    expect(reachForCode(qwerty, "F1").text).toBe("in the row at the very top, above the 2 key");
    expect(reachForCode(qwerty, "F5").text).toBe("in the row at the very top, above the 6 and 7 keys");
    expect(reachForCode(qwerty, "F9").text).toBe("in the row at the very top, above the - key");
    expect(reachForCode(dvorak, "F9").text).toBe("in the row at the very top, above the [ key");
    expect(reachForCode(qwerty, "F12").text).toBe("in the row at the very top, above the Backspace key");
  });

  it("describes number-pad keys from the 4 5 6 home keys", () => {
    expect(reachForCode(qwerty, "Numpad5")).toEqual({ homeChar: "5", isHome: true, text: "number pad home key" });
    expect(reachForCode(qwerty, "Numpad7")).toEqual({ homeChar: "4", isHome: false, text: "up from 4" });
    expect(reachForCode(qwerty, "Numpad2").text).toBe("down from 5");
    expect(reachForCode(qwerty, "NumpadDivide").text).toBe("two rows up from 5");
    expect(reachForCode(qwerty, "NumpadDecimal").text).toBe("two rows down from 6");
    expect(reachForCode(qwerty, "Numpad0").homeChar).toBeNull();
  });

  it("has a reach text for every key there is", () => {
    for (const id of LAYOUT_IDS) {
      for (const code of ALL_CODES) {
        const reach = reachForCode(LAYOUTS[id], code);
        expect(reach.text, `${id} ${code}`).not.toBe("");
        expect(reach.text, `${id} ${code}`).not.toMatch(/undefined|null/);
      }
    }
  });

  it("returns an empty text for a character or key that does not exist", () => {
    expect(reachFor(qwerty, "é")).toEqual({ homeChar: null, isHome: false, text: "" });
    expect(reachForCode(qwerty, "NoSuchKey")).toEqual({ homeChar: null, isHome: false, text: "" });
  });
});

describe("keyName", () => {
  it("names a character key by what the layout prints, letters in upper case", () => {
    expect(keyName(qwerty, "KeyD")).toBe("D");
    expect(keyName(qwerty, "Semicolon")).toBe(";");
    expect(keyName(qwerty, "Digit4")).toBe("4");
    expect(keyName(dvorak, "KeyD")).toBe("E");
  });

  it("names every other key in words", () => {
    expect(keyName(qwerty, "Space")).toBe("Space");
    expect(keyName(qwerty, "ShiftLeft")).toBe("Left Shift");
    expect(keyName(qwerty, "CapsLock")).toBe("Caps Lock");
    expect(keyName(qwerty, "ArrowUp")).toBe("Up arrow");
    expect(keyName(qwerty, "Numpad7")).toBe("7 on the number pad");
    expect(keyName(qwerty, "NumpadAdd")).toBe("+ on the number pad");
    expect(keyName(qwerty, "NoSuchKey")).toBe("");
  });
});

describe("fingerLabel", () => {
  it("names each finger the way the lessons say it", () => {
    expect(FINGERS.map(fingerLabel)).toEqual([
      "left pinky",
      "left ring finger",
      "left middle finger",
      "left index finger",
      "left thumb",
      "right thumb",
      "right index finger",
      "right middle finger",
      "right ring finger",
      "right pinky",
    ]);
  });
});

describe("instructionFor", () => {
  it("speaks in the voice of the brief", () => {
    expect(instructionFor(qwerty, "e")).toBe("E — left middle finger. Reach up from D, then come back to D.");
    expect(instructionFor(qwerty, "f")).toBe("F — left index finger. This is a home key: your finger rests here.");
    expect(instructionFor(qwerty, "?")).toBe(
      "? — hold the left Shift key with your left pinky, then press the / key with your right pinky (down from ;).",
    );
    expect(instructionFor(qwerty, " ")).toBe("Space — tap it with a thumb.");
  });

  it("teaches numbers, symbols and the other home keys the same way", () => {
    expect(instructionFor(qwerty, "4")).toBe("4 — left index finger. Reach two rows up from F, then come back to F.");
    expect(instructionFor(qwerty, "g")).toBe("G — left index finger. Reach right from F, then come back to F.");
    expect(instructionFor(qwerty, "a")).toBe("A — left pinky. This is a home key: your finger rests here.");
    expect(instructionFor(qwerty, ";")).toBe("; — right pinky. This is a home key: your finger rests here.");
    expect(instructionFor(qwerty, "$")).toBe(
      "$ — hold the right Shift key with your right pinky, then press the 4 key with your left index finger (two rows up from F).",
    );
    expect(instructionFor(qwerty, ":")).toBe(
      ": — hold the left Shift key with your left pinky, then press the ; key with your right pinky (home key).",
    );
  });

  it("calls a capital a capital, so it cannot be mistaken for the plain key", () => {
    expect(instructionFor(qwerty, "E")).toBe(
      "Capital E — hold the right Shift key with your right pinky, then press the E key with your left middle finger (up from D).",
    );
    expect(instructionFor(qwerty, "J")).toBe(
      "Capital J — hold the left Shift key with your left pinky, then press the J key with your right index finger (home key).",
    );
  });

  it("follows the layout", () => {
    expect(instructionFor(dvorak, "e")).toBe("E — left middle finger. This is a home key: your finger rests here.");
    expect(instructionFor(dvorak, "p")).toBe("P — left index finger. Reach up from U, then come back to U.");
  });

  it("explains Enter for a line break", () => {
    expect(instructionFor(qwerty, "\n")).toBe("Enter — right pinky. Reach two keys right from ;, then come back to ;.");
    expect(instructionFor(qwerty, "\n")).toBe(instructionForCode(qwerty, "Enter"));
  });

  it("has an instruction for every printable character on every layout", () => {
    for (const id of LAYOUT_IDS) {
      for (const ch of PRINTABLE) {
        const text = instructionFor(LAYOUTS[id], ch);
        const head = /[A-Z]/.test(ch) ? `Capital ${ch} — ` : `${ch.toUpperCase()} — `;
        expect(text.startsWith(head), `${id} ${ch}: ${text}`).toBe(true);
        expect(text.endsWith("."), `${id} ${ch}`).toBe(true);
        expect(text, `${id} ${ch}`).not.toMatch(/undefined|null/);
      }
    }
  });

  it("returns an empty string for a character that is not on the keyboard", () => {
    expect(instructionFor(qwerty, "é")).toBe("");
  });
});

describe("instructionForCode", () => {
  it("gives a character key the instruction of its plain character", () => {
    expect(instructionForCode(qwerty, "KeyE")).toBe(instructionFor(qwerty, "e"));
    expect(instructionForCode(dvorak, "KeyD")).toBe(instructionFor(dvorak, "e"));
  });

  it("explains the wide keys in hand-written sentences", () => {
    const say = (code: string) => instructionForCode(qwerty, code);
    expect(say("Space")).toBe("Space — tap it with a thumb.");
    expect(say("Tab")).toBe(
      "Tab — left pinky. Reach up and left from A to the edge of the keyboard, then come back to A.",
    );
    expect(say("CapsLock")).toBe("Caps Lock — left pinky. Reach left from A, then come back to A.");
    expect(say("ShiftLeft")).toBe(
      "Left Shift — left pinky. Reach down and left from A and hold it while your right hand presses a key.",
    );
    expect(say("ShiftRight")).toBe(
      "Right Shift — right pinky. Reach down and right from ; and hold it while your left hand presses a key.",
    );
    expect(say("Backspace")).toBe(
      "Backspace — right pinky. Reach far up and right from ; to the end of the number row, then come back to ;.",
    );
    expect(say("ControlLeft")).toBe(
      "Left Ctrl — left pinky. It is the bottom left corner key: hold it while you press another key.",
    );
  });

  it("explains find-and-press keys by where to look", () => {
    expect(instructionForCode(qwerty, "Escape")).toBe(
      "Esc — left pinky. It is the top left corner key: look, press it, then find the bumps on F and J again.",
    );
    expect(instructionForCode(qwerty, "F5")).toBe(
      "F5 — right index finger. It is in the row at the very top, above the 6 and 7 keys: look, press it, then find the bumps on F and J again.",
    );
    // Dvorak prints u and h on the two keys with bumps.
    expect(instructionForCode(dvorak, "Escape")).toContain("find the bumps on U and H again");
    expect(instructionForCode(qwerty, "ArrowUp")).toBe(
      "Up arrow — right middle finger. Move your right hand over to it: it is the arrow key on top, above the down arrow.",
    );
  });

  it("explains the number pad from its own home keys", () => {
    expect(instructionForCode(qwerty, "Numpad4")).toBe(
      "4 on the number pad — right index finger. This is a number pad home key: your finger rests here.",
    );
    expect(instructionForCode(qwerty, "Numpad8")).toBe(
      "8 on the number pad — right middle finger. Reach up from 5, then come back to 5.",
    );
    expect(instructionForCode(qwerty, "Numpad0")).toBe("0 on the number pad — tap it with your right thumb.");
  });

  it("has an instruction for every key there is", () => {
    for (const id of LAYOUT_IDS) {
      for (const code of ALL_CODES) {
        const text = instructionForCode(LAYOUTS[id], code);
        expect(text, `${id} ${code}`).toContain(" — ");
        expect(text.endsWith("."), `${id} ${code}: ${text}`).toBe(true);
        expect(text, `${id} ${code}`).not.toMatch(/undefined|null/);
        expect(text.startsWith(`${keyName(LAYOUTS[id], code)} — `), `${id} ${code}: ${text}`).toBe(true);
      }
    }
    expect(instructionForCode(qwerty, "NoSuchKey")).toBe("");
  });
});

describe("charsForFinger", () => {
  it("lists a finger's characters from the top row down, left to right", () => {
    expect(charsForFinger(qwerty, "left-index")).toEqual(["4", "5", "r", "t", "f", "g", "v", "b"]);
    expect(charsForFinger(qwerty, "left-middle")).toEqual(["3", "e", "d", "c"]);
    expect(charsForFinger(qwerty, "right-pinky")).toEqual(["0", "-", "=", "p", "[", "]", "\\", ";", "'", "/"]);
    expect(charsForFinger(dvorak, "left-middle")).toEqual(["3", ".", "e", "j"]);
  });

  it("gives the thumbs no characters: they only press the space bar", () => {
    expect(charsForFinger(qwerty, "left-thumb")).toEqual([]);
    expect(charsForFinger(qwerty, "right-thumb")).toEqual([]);
  });

  it("shares out all 47 unshifted characters, each to one finger: 48 on a UK keyboard", () => {
    for (const id of LAYOUT_IDS) {
      const all = FINGERS.flatMap((f) => charsForFinger(LAYOUTS[id], f));
      const keys = id === "qwerty-uk" ? 48 : 47;
      expect(all, id).toHaveLength(keys);
      expect(new Set(all).size, id).toBe(keys);
      for (const ch of all) expect(locate(LAYOUTS[id], ch)!.shift, `${id} ${ch}`).toBe(false);
    }
  });
});

describe("neighbour", () => {
  it("answers 'what is above D?' the way a typist thinks of it", () => {
    // Columns follow the fingers: above D (centre 4.25) is E (3.5 + 0.5 + 0.25 = 4.25),
    // below it is C (4.25 + 0.5 − 0.5 = 4.25).
    expect(neighbour("KeyD", "up")).toBe("KeyE");
    expect(neighbour("KeyD", "down")).toBe("KeyC");
    expect(neighbour("KeyD", "left")).toBe("KeyS");
    expect(neighbour("KeyD", "right")).toBe("KeyF");
    expect(neighbour("KeyK", "left")).toBe("KeyJ");
    expect(neighbour("KeyE", "up")).toBe("Digit3");
    expect(neighbour("KeyJ", "up")).toBe("KeyU");
    expect(neighbour("KeyJ", "down")).toBe("KeyM");
    expect(neighbour("Semicolon", "up")).toBe("KeyP");
    expect(neighbour("Semicolon", "down")).toBe("Slash");
  });

  it("reaches the wide keys at the edges", () => {
    expect(neighbour("KeyA", "left")).toBe("CapsLock");
    expect(neighbour("Quote", "right")).toBe("Enter");
    expect(neighbour("CapsLock", "up")).toBe("Tab");
    expect(neighbour("CapsLock", "down")).toBe("ShiftLeft");
    expect(neighbour("Enter", "up")).toBe("Backslash");
    expect(neighbour("Enter", "down")).toBe("ShiftRight");
    expect(neighbour("Equal", "right")).toBe("Backspace");
    // C spans x 4.25–5.25, over the space bar (3.75–10).
    expect(neighbour("KeyC", "down")).toBe("Space");
  });

  it("links the number row and the function row by position", () => {
    // 4 (centre 4.5) is under F3 (4–5); 6 (centre 6.5) is under F5 (6.5–7.5).
    expect(neighbour("Digit4", "up")).toBe("F3");
    expect(neighbour("Digit6", "up")).toBe("F5");
    expect(neighbour("F1", "down")).toBe("Digit2");
    expect(neighbour("Escape", "down")).toBe("Backquote");
    // 1 (centre 1.5) is under the gap between Esc (0–1) and F1 (2–3).
    expect(neighbour("Digit1", "up")).toBeNull();
    expect(neighbour("F4", "right")).toBe("F5");
  });

  it("returns null past the edge of the keyboard and for unknown keys", () => {
    expect(neighbour("Escape", "left")).toBeNull();
    expect(neighbour("Escape", "up")).toBeNull();
    expect(neighbour("Enter", "right")).toBeNull();
    expect(neighbour("Space", "down")).toBeNull();
    expect(neighbour("ControlLeft", "left")).toBeNull();
    expect(neighbour("NoSuchKey", "up")).toBeNull();
  });

  it("is symmetric left to right along every row", () => {
    for (const k of KEYS) {
      const right = neighbour(k.code, "right");
      if (right) expect(neighbour(right, "left"), k.code).toBe(k.code);
    }
  });

  it("takes a letter key back to where it started: up then down", () => {
    for (const k of KEYS.filter((k) => k.kind === "char" && k.row !== "number")) {
      const up = neighbour(k.code, "up");
      expect(up, k.code).not.toBeNull();
      expect(neighbour(up!, "down"), k.code).toBe(k.code);
    }
  });

  it("works on the number pad grid", () => {
    expect(neighbour("Numpad5", "up")).toBe("Numpad8");
    expect(neighbour("Numpad5", "down")).toBe("Numpad2");
    expect(neighbour("Numpad5", "left")).toBe("Numpad4");
    expect(neighbour("Numpad5", "right")).toBe("Numpad6");
    expect(neighbour("Numpad6", "right")).toBe("NumpadAdd");
    expect(neighbour("Numpad9", "right")).toBe("NumpadAdd");
    expect(neighbour("Numpad3", "right")).toBe("NumpadEnter");
    expect(neighbour("Numpad2", "down")).toBe("Numpad0");
    expect(neighbour("Numpad0", "right")).toBe("NumpadDecimal");
    expect(neighbour("Numpad8", "up")).toBe("NumpadDivide");
    expect(neighbour("NumLock", "up")).toBeNull();
    expect(neighbour("NumpadEnter", "down")).toBeNull();
    expect(neighbour("Numpad4", "left")).toBeNull();
  });

  it("works on the navigation keys, and stops at the gap above the arrows", () => {
    expect(neighbour("ArrowDown", "up")).toBe("ArrowUp");
    expect(neighbour("ArrowDown", "left")).toBe("ArrowLeft");
    expect(neighbour("ArrowDown", "right")).toBe("ArrowRight");
    expect(neighbour("Home", "down")).toBe("End");
    expect(neighbour("Home", "left")).toBe("Insert");
    expect(neighbour("ArrowUp", "up")).toBeNull();
    expect(neighbour("End", "down")).toBeNull();
    expect(neighbour("ArrowUp", "left")).toBeNull();
  });
});

describe("SPECIAL_KEYS", () => {
  it("describes every key that does something instead of printing", () => {
    const expected = [
      ...KEYS.filter((k) => k.kind !== "char").map((k) => k.code),
      ...NAV_KEYS.map((k) => k.code),
      "NumLock",
      "NumpadEnter",
    ];
    // 74 − 47 = 27 main-block keys (17 action + 9 modifier + Space) + 10 navigation + 2 number pad = 39
    expect(expected).toHaveLength(39);
    expect(SPECIAL_KEYS.map((k) => k.code)).toEqual(expected);
    expect(SPECIAL_KEY_BY_CODE.size).toBe(39);
  });

  it("covers every action and modifier key of the main block", () => {
    for (const k of KEYS) {
      if (k.kind === "action" || k.kind === "modifier") expect(SPECIAL_KEY_BY_CODE.has(k.code), k.code).toBe(true);
    }
  });

  it("gives each one a name and a full sentence in plain words", () => {
    for (const k of SPECIAL_KEYS) {
      expect(k.name, k.code).not.toBe("");
      expect(k.does.length, k.code).toBeGreaterThan(15);
      expect(k.does, k.code).toMatch(/^[A-Z]/);
      expect(k.does.endsWith("."), k.code).toBe(true);
      expect(SPECIAL_KEY_BY_CODE.get(k.code)).toBe(k);
    }
    expect(new Set(SPECIAL_KEYS.map((k) => k.name)).size).toBe(SPECIAL_KEYS.length);
  });

  it("says what Backspace and Delete do, which beginners mix up", () => {
    expect(SPECIAL_KEY_BY_CODE.get("Backspace")).toEqual({
      code: "Backspace",
      name: "Backspace",
      does: "Deletes the character to the left of the cursor. Use it to fix a mistake you have just typed.",
    });
    expect(SPECIAL_KEY_BY_CODE.get("Delete")!.does).toMatch(/^Deletes the character to the right of the cursor\./);
  });

  it("tells the two Shift keys apart by the hand they help", () => {
    expect(SPECIAL_KEY_BY_CODE.get("ShiftLeft")!.name).toBe("Left Shift");
    expect(SPECIAL_KEY_BY_CODE.get("ShiftLeft")!.does).toContain("right hand");
    expect(SPECIAL_KEY_BY_CODE.get("ShiftRight")!.name).toBe("Right Shift");
    expect(SPECIAL_KEY_BY_CODE.get("ShiftRight")!.does).toContain("left hand");
  });
});

describe("FINGER_TOKEN", () => {
  it("gives matching fingers of the two hands the same colour token", () => {
    expect(FINGER_TOKEN).toEqual({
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
    });
  });
});

/**
 * Some schools type 6 with the left index finger, and the "Finger for 6"
 * setting lets a learner choose that. The 6 key is the only key whose finger
 * is a choice, and everything said about the key follows it: its finger, its
 * hand, the Shift key for the ^ above it, the reach and the instruction.
 */
describe("the 6 key with the left index finger", () => {
  const LEFT_REACH = "two rows up and two keys right from F";

  it("changes nothing unless it is asked for", () => {
    for (const id of LAYOUT_IDS) {
      const layout = LAYOUTS[id];
      for (const ch of PRINTABLE) {
        expect(fingerFor(layout, ch, "right"), `${id} ${ch}`).toBe(fingerFor(layout, ch));
        expect(handFor(layout, ch, "right"), `${id} ${ch}`).toBe(handFor(layout, ch));
        expect(shiftSideFor(layout, ch, "right"), `${id} ${ch}`).toBe(shiftSideFor(layout, ch));
        expect(reachFor(layout, ch, "right"), `${id} ${ch}`).toEqual(reachFor(layout, ch));
        expect(instructionFor(layout, ch, "right"), `${id} ${ch}`).toBe(instructionFor(layout, ch));
      }
    }
    // As the keyboard is drawn: 6 belongs to the right index finger, so ^ takes the left Shift.
    expect(fingerFor(qwerty, "6")).toBe("right-index");
    expect(fingerFor(qwerty, "^")).toBe("right-index");
    expect(shiftSideFor(qwerty, "^")).toBe("left");
    expect(reachFor(qwerty, "^").text).toBe("two rows up and left from J");
    expect(instructionFor(qwerty, "^")).toBe(
      "^ — hold the left Shift key with your left pinky, then press the 6 key with your right index finger (two rows up and left from J).",
    );
  });

  it("gives 6 and ^ to the left index finger and the left hand", () => {
    expect(fingerFor(qwerty, "6", "left")).toBe("left-index");
    expect(fingerFor(qwerty, "^", "left")).toBe("left-index");
    expect(handFor(qwerty, "6", "left")).toBe("left");
    expect(handFor(qwerty, "^", "left")).toBe("left");
  });

  it("moves no other key: only the two characters of the 6 key change finger", () => {
    for (const id of LAYOUT_IDS) {
      const layout = LAYOUTS[id];
      const moved = [...PRINTABLE].filter((ch) => fingerFor(layout, ch, "left") !== fingerFor(layout, ch));
      // Every layout here keeps 6 and ^ on the 6 key.
      expect(moved, id).toEqual(expect.arrayContaining(["6", "^"]));
      expect(moved, id).toHaveLength(2);
    }
    // The keys either side of 6 stay where they were.
    expect(fingerFor(qwerty, "5", "left")).toBe("left-index");
    expect(fingerFor(qwerty, "7", "left")).toBe("right-index");
  });

  it("holds Shift with the other hand: the right Shift for ^ when the left hand presses 6", () => {
    expect(shiftSideFor(qwerty, "^", "left")).toBe("right");
    expect(shiftSideFor(qwerty, "6", "left")).toBeNull();
    // The neighbours keep their Shift: % is on 5 (left hand), & is on 7 (right hand).
    expect(shiftSideFor(qwerty, "%", "left")).toBe("right");
    expect(shiftSideFor(qwerty, "&", "left")).toBe("left");
  });

  it("accepts only that Shift for ^", () => {
    expect(isCorrectShift(qwerty, "^", "right", "left")).toBe(true);
    expect(isCorrectShift(qwerty, "^", "left", "left")).toBe(false);
    expect(isCorrectShift(qwerty, "^", null, "left")).toBe(false);
    expect(isCorrectShift(qwerty, "6", null, "left")).toBe(true);
    // With the right index finger on 6 it is the other way round.
    expect(isCorrectShift(qwerty, "^", "left")).toBe(true);
    expect(isCorrectShift(qwerty, "^", "right")).toBe(false);
    expect(isCorrectShift(qwerty, "^", "left", "right")).toBe(true);
  });

  it("measures the reach from F, the left index finger's home key", () => {
    // Columns, with each row's stagger taken out: the 6 key is at x 6, so its centre is 6.5, and the
    // number row sits 0.75 to the left: 6.5 + 0.75 = 7.25. F is at x 4.75 in the home row: 5.25.
    // 7.25 - 5.25 = 2 keys right, and the number row is two rows above the home row.
    // (From J, at 8.25, the same key is 7.25 - 8.25 = 1 key left.)
    const reach = { homeChar: "F", isHome: false, text: LEFT_REACH };
    expect(reachFor(qwerty, "6", "left")).toEqual(reach);
    expect(reachFor(qwerty, "^", "left")).toEqual(reach);
    expect(reachForCode(qwerty, "Digit6", "left")).toEqual(reach);
    expect(reachForCode(qwerty, "Digit6")).toEqual({ homeChar: "J", isHome: false, text: "two rows up and left from J" });
  });

  it("teaches 6 and ^ for the left index finger", () => {
    const six = `6 — left index finger. Reach ${LEFT_REACH}, then come back to F.`;
    expect(instructionFor(qwerty, "6", "left")).toBe(six);
    expect(instructionForCode(qwerty, "Digit6", "left")).toBe(six);
    expect(instructionFor(qwerty, "^", "left")).toBe(
      `^ — hold the right Shift key with your right pinky, then press the 6 key with your left index finger (${LEFT_REACH}).`,
    );
  });

  it("goes by the key, and names the home key the layout prints", () => {
    // Dvorak keeps 6 and ^ on the same key; the key QWERTY calls F prints U there.
    expect(fingerFor(dvorak, "^", "left")).toBe("left-index");
    expect(shiftSideFor(dvorak, "^", "left")).toBe("right");
    expect(reachFor(dvorak, "6", "left")).toEqual({ homeChar: "U", isHome: false, text: "two rows up and two keys right from U" });
    expect(instructionFor(dvorak, "6", "left")).toBe(
      "6 — left index finger. Reach two rows up and two keys right from U, then come back to U.",
    );
  });

  it("keeps the two answers apart, whichever is asked for first", () => {
    const right = "two rows up and left from J";
    expect(reachFor(qwerty, "6", "left").text).toBe(LEFT_REACH);
    expect(reachFor(qwerty, "6", "right").text).toBe(right);
    expect(reachFor(qwerty, "6", "left").text).toBe(LEFT_REACH);
    expect(reachFor(qwerty, "6").text).toBe(right);
    // Every other key says the same either way.
    for (const code of ALL_CODES) {
      if (code === "Digit6") continue;
      expect(reachForCode(qwerty, code, "left"), code).toEqual(reachForCode(qwerty, code));
      expect(instructionForCode(qwerty, code, "left"), code).toBe(instructionForCode(qwerty, code));
    }
  });

  it("lists 6 among the left index finger's characters, in its place in the number row", () => {
    expect(charsForFinger(qwerty, "left-index", "left")).toEqual(["4", "5", "6", "r", "t", "f", "g", "v", "b"]);
    expect(charsForFinger(qwerty, "right-index", "left")).toEqual(["7", "y", "u", "h", "j", "n", "m"]);
    expect(charsForFinger(qwerty, "right-index")).toEqual(["6", "7", "y", "u", "h", "j", "n", "m"]);
    expect(charsForFinger(qwerty, "left-index", "right")).toEqual(charsForFinger(qwerty, "left-index"));
    // Still 47 characters, each with one finger.
    const all = FINGERS.flatMap((f) => charsForFinger(qwerty, f, "left"));
    expect(all).toHaveLength(47);
    expect(new Set(all).size).toBe(47);
  });
});

describe("a UK keyboard", () => {
  const uk = LAYOUTS["qwerty-uk"];

  it("finds the marks that moved on the keys that print them", () => {
    const at = (ch: string) => {
      const loc = locate(uk, ch);
      return loc && [loc.key.code, loc.shift];
    };
    expect(at('"')).toEqual(["Digit2", true]);
    expect(at("@")).toEqual(["Quote", true]);
    expect(at("£")).toEqual(["Digit3", true]);
    expect(at("#")).toEqual(["Backslash", false]);
    expect(at("~")).toEqual(["Backslash", true]);
    expect(at("\\")).toEqual(["IntlBackslash", false]);
    expect(at("|")).toEqual(["IntlBackslash", true]);
    expect(at("¬")).toEqual(["Backquote", true]);
    // A US keyboard has no key for either.
    expect(locate(qwerty, "£")).toBeNull();
    expect(locate(qwerty, "¬")).toBeNull();
  });

  it("types the same 94 characters, and moves nothing else", () => {
    const moved = [...PRINTABLE].filter((ch) => {
      const [a, b] = [locate(uk, ch), locate(qwerty, ch)];
      return a?.key.code !== b?.key.code || a?.shift !== b?.shift;
    });
    expect(moved.sort()).toEqual([..."\"@#~\\|"].sort());
  });

  it("gives them the finger, the hand and the Shift of the key they are on", () => {
    // 2 is on the left hand, so the right Shift; ' is on the right hand, so the left Shift.
    expect([fingerFor(uk, '"'), shiftSideFor(uk, '"')]).toEqual(["left-ring", "right"]);
    expect([fingerFor(uk, "@"), shiftSideFor(uk, "@")]).toEqual(["right-pinky", "left"]);
    expect([fingerFor(uk, "#"), shiftSideFor(uk, "#")]).toEqual(["right-pinky", null]);
    expect([fingerFor(uk, "~"), shiftSideFor(uk, "~")]).toEqual(["right-pinky", "left"]);
    expect([fingerFor(uk, "\\"), shiftSideFor(uk, "\\")]).toEqual(["left-pinky", null]);
    expect([fingerFor(uk, "|"), shiftSideFor(uk, "|")]).toEqual(["left-pinky", "right"]);
    expect(handFor(uk, "\\")).toBe("left");
    expect(isCorrectShift(uk, '"', "right")).toBe(true);
    expect(isCorrectShift(uk, '"', "left")).toBe(false);
  });

  it("says how to reach them from the keys beside them", () => {
    // # starts at 12.75 on the home row: its centre is 13.25, two keys from ; at 11.25.
    expect(instructionFor(uk, "#")).toBe("# — right pinky. Reach two keys right from ;, then come back to ;.");
    // \ has its centre at 1.75 on the bottom row: 1.75 − 0.5 = 1.25, one key left of A at 2.25.
    expect(instructionFor(uk, "\\")).toBe("\\ — left pinky. Reach down and left from A, then come back to A.");
    expect(instructionFor(uk, "|")).toBe(
      "| — hold the right Shift key with your right pinky, then press the \\ key with your left pinky (down and left from A).",
    );
    // 2 has its centre at 2.5 on the number row: 2.5 + 0.75 = 3.25, straight above S (2.75 + 0.5).
    expect(instructionFor(uk, '"')).toBe(
      '" — hold the right Shift key with your right pinky, then press the 2 key with your left ring finger (two rows up from S).',
    );
    expect(instructionFor(uk, "@")).toBe(
      "@ — hold the left Shift key with your left pinky, then press the ' key with your right pinky (right from ;).",
    );
    expect(instructionFor(uk, "~")).toBe(
      "~ — hold the left Shift key with your left pinky, then press the # key with your right pinky (two keys right from ;).",
    );
  });

  it("reaches one key further for Enter, and past the \\ key for the left Shift", () => {
    expect(reachForCode(uk, "Enter").text).toBe("at the right edge of the keyboard, three keys right from ;");
    expect(instructionForCode(uk, "Enter")).toBe("Enter — right pinky. Reach three keys right from ;, then come back to ;.");
    expect(instructionForCode(uk, "ShiftLeft")).toBe(
      "Left Shift — left pinky. Reach down and left from A, past the \\ key, and hold it while your right hand presses a key.",
    );
  });

  it("says the same as a US keyboard about every other key", () => {
    for (const code of ALL_CODES) {
      if (["Backslash", "Enter", "ShiftLeft"].includes(code)) continue;
      expect(instructionForCode(uk, code), code).toBe(instructionForCode(qwerty, code));
    }
  });

  it("names the extra key, and prints what is on it", () => {
    expect(keyName(uk, "IntlBackslash")).toBe("\\");
    expect(keyName(uk, "Backslash")).toBe("#");
    expect(codeToChar(uk, "IntlBackslash", true)).toBe("|");
    expect(codeToChar(uk, "Digit3", true)).toBe("£");
    // On a US layout the extra key has no name and prints nothing we could promise.
    expect(keyName(qwerty, "IntlBackslash")).toBe("");
    expect(codeToChar(qwerty, "IntlBackslash", false)).toBeNull();
  });

  it("gives the pinkies their own keys", () => {
    expect(charsForFinger(uk, "left-pinky")).toEqual(["`", "1", "q", "a", "\\", "z"]);
    expect(charsForFinger(uk, "right-pinky")).toEqual(["0", "-", "=", "p", "[", "]", ";", "'", "#", "/"]);
  });

  it("knows the new neighbours when it is told the layout", () => {
    expect(neighbour("Quote", "right", uk)).toBe("Backslash");
    expect(neighbour("Backslash", "right", uk)).toBe("Enter");
    expect(neighbour("KeyZ", "left", uk)).toBe("IntlBackslash");
    expect(neighbour("IntlBackslash", "left", uk)).toBe("ShiftLeft");
    // The tall Enter ends the top row as well.
    expect(neighbour("BracketRight", "right", uk)).toBe("Enter");
    // # (12.75 to 13.75) sits under ] (12.5 to 13.5, a quarter key to the left).
    expect(neighbour("Backslash", "up", uk)).toBe("BracketRight");
    expect(neighbour("KeyA", "down", uk)).toBe("KeyZ");
    expect(neighbour("IntlBackslash", "right")).toBeNull();
  });
});
