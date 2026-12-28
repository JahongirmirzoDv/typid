import { describe, expect, it } from "vitest";
import { LAYOUTS } from "@/content/layouts";
import {
  QUIZ_FINGERS,
  allLetters,
  baseKey,
  chooseKeys,
  codeOf,
  fingerNumber,
  fingerOf,
  fingerTitle,
  keyLabel,
  keysOfFinger,
  placeInWords,
  roundSize,
  rowsFor,
  taughtKeys,
  whereIs,
  whoPresses,
} from "./keyset";

const qwerty = LAYOUTS.qwerty;
const dvorak = LAYOUTS.dvorak;

describe("allLetters", () => {
  it("is the 26 letters a to z on every layout", () => {
    for (const layout of Object.values(LAYOUTS)) {
      expect(allLetters(layout).join(""), layout.id).toBe("abcdefghijklmnopqrstuvwxyz");
    }
  });
});

describe("baseKey", () => {
  it("names a key by its unshifted character", () => {
    expect(baseKey(qwerty, "e")).toBe("e");
    expect(baseKey(qwerty, "E")).toBe("e");
    expect(baseKey(qwerty, "?")).toBe("/");
    expect(baseKey(qwerty, ":")).toBe(";");
    // On Dvorak the ? character is on the [ key of a QWERTY board, whose plain character is /.
    expect(baseKey(dvorak, "?")).toBe("/");
  });

  it("has no key for space, Enter or a character the layout cannot type", () => {
    expect(baseKey(qwerty, " ")).toBeNull();
    expect(baseKey(qwerty, "\n")).toBeNull();
    expect(baseKey(qwerty, "é")).toBeNull();
  });
});

describe("codeOf", () => {
  it("finds the physical key of a character", () => {
    expect(codeOf(qwerty, "e")).toBe("KeyE");
    expect(codeOf(qwerty, ";")).toBe("Semicolon");
    // Dvorak puts E where QWERTY has D.
    expect(codeOf(dvorak, "e")).toBe("KeyD");
    expect(codeOf(qwerty, "é")).toBeNull();
  });
});

describe("taughtKeys", () => {
  it("puts letters first and keeps the order they were taught in", () => {
    expect(taughtKeys(qwerty, ["f", "j", "d", "k", "s", "l", "a", ";"])).toEqual(["f", "j", "d", "k", "s", "l", "a", ";"]);
    expect(taughtKeys(qwerty, ["a", ";", "g", "h"])).toEqual(["a", "g", "h", ";"]);
  });

  it("keeps one entry per physical key, and drops space and Enter", () => {
    // "E" and "e" are one key; "?" lives on the / key; " " and "\n" are not keys to recall.
    expect(taughtKeys(qwerty, ["e", " ", "E", "?", "/", "\n", "i"])).toEqual(["e", "i", "/"]);
  });

  it("is empty when nothing was taught", () => {
    expect(taughtKeys(qwerty, [])).toEqual([]);
  });
});

describe("chooseKeys", () => {
  it("uses the taught keys by default", () => {
    expect(chooseKeys(qwerty, ["f", "j"], false)).toEqual({ keys: ["f", "j"], source: "taught" });
  });

  it("uses every letter when All keys is on", () => {
    const chosen = chooseKeys(qwerty, ["f", "j"], true);
    expect(chosen.source).toBe("letters");
    expect(chosen.keys).toHaveLength(26);
  });

  it("gives a visitor with no course progress every letter", () => {
    const chosen = chooseKeys(qwerty, [], false);
    expect(chosen.source).toBe("letters");
    expect(chosen.keys).toHaveLength(26);
  });

  it("leaves out digits and punctuation when only letters are wanted", () => {
    // Taught: F J ; 4 E and capital E. The letters are f, j and e; ";" and "4" are not letters.
    expect(chooseKeys(qwerty, ["f", "j", ";", "4", "e", "E"], false, true)).toEqual({
      keys: ["f", "j", "e"],
      source: "taught",
    });
    // Without the flag the same learner gets all five keys.
    expect(chooseKeys(qwerty, ["f", "j", ";", "4", "e", "E"], false).keys).toEqual(["f", "j", "e", ";", "4"]);
  });

  it("never goes past the 26 letters when only letters are wanted, however much was taught", () => {
    // Every character key of the board, taught in keyboard order: 47 keys, 26 of them letters.
    const everything = "`1234567890-=qwertyuiop[]\\asdfghjkl;'zxcvbnm,./".split("");
    expect(chooseKeys(qwerty, everything, false).keys).toHaveLength(47);
    const chosen = chooseKeys(qwerty, everything, false, true);
    expect(chosen.source).toBe("taught");
    expect([...chosen.keys].sort().join("")).toBe("abcdefghijklmnopqrstuvwxyz");
  });

  it("falls back to every letter when no letter was taught", () => {
    const chosen = chooseKeys(qwerty, [";", "4"], false, true);
    expect(chosen.source).toBe("letters");
    expect(chosen.keys).toHaveLength(26);
  });
});

describe("roundSize", () => {
  it("asks about 20 questions, fewer when there are only a few keys", () => {
    expect(roundSize(26)).toBe(20);
    expect(roundSize(8)).toBe(20);
    expect(roundSize(7)).toBe(20);
    // Three passes over a small set: 6 × 3 = 18, 2 × 3 = 6.
    expect(roundSize(6)).toBe(18);
    expect(roundSize(2)).toBe(6);
    expect(roundSize(1)).toBe(3);
    expect(roundSize(0)).toBe(0);
  });
});

describe("rowsFor", () => {
  it("draws the three letter rows and the space-bar row for letters", () => {
    expect(rowsFor(qwerty, ["a", "q", "z"])).toEqual(["top", "home", "bottom", "modifier"]);
  });

  it("adds the number row when a key lives there", () => {
    expect(rowsFor(qwerty, ["a", "4"])).toEqual(["number", "top", "home", "bottom", "modifier"]);
    // Dvorak moves [ up to the number row.
    expect(rowsFor(dvorak, ["a", "["])).toEqual(["number", "top", "home", "bottom", "modifier"]);
  });
});

describe("fingers", () => {
  it("numbers the eight typing fingers 1 to 8 from the left pinky to the right pinky", () => {
    expect(QUIZ_FINGERS).toEqual([
      "left-pinky",
      "left-ring",
      "left-middle",
      "left-index",
      "right-index",
      "right-middle",
      "right-ring",
      "right-pinky",
    ]);
    expect(fingerNumber("left-pinky")).toBe(1);
    expect(fingerNumber("left-index")).toBe(4);
    expect(fingerNumber("right-index")).toBe(5);
    expect(fingerNumber("right-pinky")).toBe(8);
    expect(fingerNumber("left-thumb")).toBeNull();
  });

  it("writes a finger's name as a title", () => {
    expect(fingerTitle("left-middle")).toBe("Left middle finger");
    expect(fingerTitle("right-pinky")).toBe("Right pinky");
  });

  it("knows the finger of a key", () => {
    expect(fingerOf(qwerty, "e")).toBe("left-middle");
    expect(fingerOf(qwerty, "j")).toBe("right-index");
    expect(fingerOf(qwerty, "é")).toBeNull();
  });

  it("follows the setting for which index finger types 6", () => {
    expect(fingerOf(qwerty, "6")).toBe("right-index");
    expect(fingerOf(qwerty, "6", "left")).toBe("left-index");
    expect(fingerOf(qwerty, "7", "left")).toBe("right-index");
  });

  it("lists the keys of a finger that are in play, in keyboard order", () => {
    const letters = allLetters(qwerty);
    expect(keysOfFinger(qwerty, "left-index", letters)).toEqual(["r", "t", "f", "g", "v", "b"]);
    expect(keysOfFinger(qwerty, "right-pinky", letters)).toEqual(["p"]);
    expect(keysOfFinger(qwerty, "right-pinky", [...letters, ";", "/"])).toEqual(["p", ";", "/"]);
    expect(keysOfFinger(qwerty, "left-thumb", letters)).toEqual([]);
  });

  it("moves 6 to the left index finger when the setting says so", () => {
    const keys = ["5", "6", "7"];
    expect(keysOfFinger(qwerty, "left-index", keys)).toEqual(["5"]);
    expect(keysOfFinger(qwerty, "right-index", keys)).toEqual(["6", "7"]);
    expect(keysOfFinger(qwerty, "left-index", keys, "left")).toEqual(["5", "6"]);
    expect(keysOfFinger(qwerty, "right-index", keys, "left")).toEqual(["7"]);
  });
});

describe("words about a key", () => {
  it("calls a key by what is printed on it", () => {
    expect(keyLabel(qwerty, "e")).toBe("E");
    expect(keyLabel(qwerty, ";")).toBe(";");
    expect(keyLabel(qwerty, "4")).toBe("4");
  });

  it("says where a key is from its home key", () => {
    expect(whereIs(qwerty, "e")).toBe("E is up from D.");
    expect(whereIs(qwerty, "f")).toBe("F is a home key.");
    expect(whereIs(qwerty, "b")).toBe("B is down and right from F.");
    expect(whereIs(qwerty, "é")).toBe("");
  });

  it("says where 6 is from the home key of the finger that presses it", () => {
    // The right index finger reaches it from J; the left one from F: up to R, up to 4, right to 5, right to 6.
    expect(whereIs(qwerty, "6")).toBe("6 is two rows up and left from J.");
    expect(whereIs(qwerty, "6", "right")).toBe("6 is two rows up and left from J.");
    expect(whereIs(qwerty, "6", "left")).toBe("6 is two rows up and two keys right from F.");
    // The two sentences shown together name the same hand.
    expect(`${whereIs(qwerty, "6", "left")} ${whoPresses(qwerty, "6", "left")}`).toBe(
      "6 is two rows up and two keys right from F. The left index finger presses 6.",
    );
    // No other key follows the setting.
    for (const key of ["5", "7", "e", "f", "b"]) expect(whereIs(qwerty, key, "left"), key).toBe(whereIs(qwerty, key));
  });

  it("says which finger presses a key", () => {
    expect(whoPresses(qwerty, "e")).toBe("The left middle finger presses E.");
    expect(whoPresses(qwerty, "p")).toBe("The right pinky presses P.");
    expect(whoPresses(qwerty, "6", "left")).toBe("The left index finger presses 6.");
    expect(whoPresses(qwerty, "é")).toBe("");
  });

  it("describes a key's place in the picture without naming it", () => {
    // Top row: Tab, Q, W, E. E is the fourth key of the first row drawn.
    expect(placeInWords(qwerty, "e", ["top", "home", "bottom", "modifier"])).toBe("row 1, position 4");
    // With the number row drawn above, the top row is the second row.
    expect(placeInWords(qwerty, "e", ["number", "top", "home", "bottom", "modifier"])).toBe("row 2, position 4");
    // Home row: Caps Lock, A, S, D, F.
    expect(placeInWords(qwerty, "f", ["top", "home", "bottom", "modifier"])).toBe("row 2, position 5");
    expect(placeInWords(qwerty, "é", ["top", "home", "bottom", "modifier"])).toBe("");
  });

  it("counts the keys of a UK keyboard, which has two more on the way", () => {
    const uk = LAYOUTS["qwerty-uk"];
    const rows = ["top", "home", "bottom", "modifier"] as const;
    // Bottom row: Shift, \, Z. Home row: Caps Lock, A S D F G H J K L ; ' and then #.
    expect(placeInWords(uk, "\\", rows)).toBe("row 3, position 2");
    expect(placeInWords(uk, "z", rows)).toBe("row 3, position 3");
    expect(placeInWords(uk, "#", rows)).toBe("row 2, position 13");
    expect(placeInWords(qwerty, "z", rows)).toBe("row 3, position 2");
  });
});
