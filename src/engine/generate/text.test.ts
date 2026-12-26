import { describe, expect, it } from "vitest";
import { TypingSession } from "../session";
import { type } from "../testing";
import type { Token } from "../types";
import { fixedSource, normalizeTypeable, restrictTo, tokenize } from "./text";

/** Printable ASCII plus newline: everything normalizeTypeable may return. */
const TYPEABLE = /^[\x20-\x7E\n]*$/;

describe("normalizeTypeable", () => {
  it("turns curly quotes into straight ones", () => {
    expect(normalizeTypeable("\u201CHi,\u201D she said. \u2018It\u2019s fine.\u2019")).toBe(
      "\"Hi,\" she said. 'It's fine.'",
    );
  });

  it("turns long dashes into a hyphen", () => {
    // U+2014 em dash, U+2013 en dash, U+2212 minus sign.
    expect(normalizeTypeable("wait \u2014 what? 1990\u20131995, \u22125")).toBe("wait - what? 1990-1995, -5");
  });

  it("spells the ellipsis character as three full stops", () => {
    expect(normalizeTypeable("well\u2026 maybe")).toBe("well... maybe");
  });

  it("turns non-breaking spaces into spaces and tabs into two spaces", () => {
    // U+00A0 no-break space, U+202F narrow no-break space.
    expect(normalizeTypeable("a\u00A0b\u202Fc")).toBe("a b c");
    expect(normalizeTypeable("\tx\ty")).toBe("  x  y");
  });

  it("replaces accented letters with their base letters", () => {
    expect(normalizeTypeable("caf\u00E9 na\u00EFve Zo\u00EB se\u00F1or")).toBe("cafe naive Zoe senor");
    // Letters that are not a base letter plus an accent are spelled out.
    expect(normalizeTypeable("\u00C6sop stra\u00DFe \u0153uvre \u00D8re")).toBe("AEsop strasse oeuvre Ore");
  });

  it("removes every other character outside printable ASCII", () => {
    // The snowman and the emoji vanish; the spaces around them stay.
    expect(normalizeTypeable("snow \u2603 man \u{1F44D}!")).toBe("snow  man !");
    // U+200B zero-width space.
    expect(normalizeTypeable("a\u200Bb")).toBe("ab");
    expect(normalizeTypeable("bell\u0007 null\u0000")).toBe("bell null");
  });

  it("keeps line breaks and turns every kind into a newline", () => {
    expect(normalizeTypeable("a\r\nb\rc\nd")).toBe("a\nb\nc\nd");
  });

  it("leaves printable ASCII untouched", () => {
    let ascii = "";
    for (let c = 32; c < 127; c++) ascii += String.fromCharCode(c);
    expect(normalizeTypeable(ascii)).toBe(ascii);
  });

  it("returns only typeable characters and changes nothing when run twice", () => {
    const messy = "\u201CD\u00E9j\u00E0 vu\u201D \u2014 it\u2019s\u00A0\u2026\t\u00BFqu\u00E9? \u2603\r\n\u00DCber";
    const once = normalizeTypeable(messy);
    expect(once).toMatch(TYPEABLE);
    expect(normalizeTypeable(once)).toBe(once);
  });
});

describe("tokenize", () => {
  it("splits on whitespace and joins everything with single spaces", () => {
    expect(tokenize("the  cat\n sat\ton   it")).toEqual<Token[]>([
      { text: "the", sep: " " },
      { text: "cat", sep: " " },
      { text: "sat", sep: " " },
      { text: "on", sep: " " },
      { text: "it", sep: "" },
    ]);
  });

  it("ignores leading and trailing whitespace", () => {
    expect(tokenize("  \n hello world \n\n")).toEqual<Token[]>([
      { text: "hello", sep: " " },
      { text: "world", sep: "" },
    ]);
  });

  it("returns nothing for empty or blank text", () => {
    expect(tokenize("")).toEqual([]);
    expect(tokenize(" \n\t \n")).toEqual([]);
    expect(tokenize(" \n\t \n", { keepNewlines: true })).toEqual([]);
  });

  it("gives a single word an empty separator", () => {
    expect(tokenize("word")).toEqual<Token[]>([{ text: "word", sep: "" }]);
  });

  it("keeps line breaks as Enter and skips blank lines when asked", () => {
    expect(tokenize("one two\n\n   \n  three\nfour  ", { keepNewlines: true })).toEqual<Token[]>([
      { text: "one", sep: " " },
      { text: "two", sep: "\n" },
      { text: "three", sep: "\n" },
      { text: "four", sep: "" },
    ]);
  });

  it("treats Windows line endings as one line break", () => {
    expect(tokenize("a b\r\nc", { keepNewlines: true })).toEqual<Token[]>([
      { text: "a", sep: " " },
      { text: "b", sep: "\n" },
      { text: "c", sep: "" },
    ]);
  });

  it("ends on an empty separator even when the text ends with a line break", () => {
    const out = tokenize("a\nb\n", { keepNewlines: true });
    expect(out.map((t) => t.sep)).toEqual(["\n", ""]);
  });

  it("records a line's leading spaces as display-only indent for code", () => {
    const code = "if (x) {\n    return 1;\n\n  }\n";
    expect(tokenize(code, { indent: true })).toEqual<Token[]>([
      { text: "if", sep: " " },
      { text: "(x)", sep: " " },
      { text: "{", sep: "\n" },
      { text: "return", sep: " ", indent: 4 },
      { text: "1;", sep: "\n" },
      { text: "}", sep: "", indent: 2 },
    ]);
  });

  it("counts a leading tab as two spaces of indent", () => {
    // One tab then one space: 2 + 1 = 3.
    expect(tokenize("a\n\t b", { indent: true })).toEqual<Token[]>([
      { text: "a", sep: "\n" },
      { text: "b", sep: "", indent: 3 },
    ]);
  });

  it("leaves indent off unless asked for", () => {
    const out = tokenize("a\n    b", { keepNewlines: true });
    expect(out[1].indent).toBeUndefined();
  });

  it("never puts whitespace inside a token", () => {
    const out = tokenize("a\u00A0b \t c\n\n d", { keepNewlines: true, indent: true });
    for (const t of out) expect(t.text).toMatch(/^\S+$/);
  });

  it("produces tokens a session can be typed through, Enter included", () => {
    const s = new TypingSession(tokenize("if x:\n    go on\nend", { indent: true }));
    // The indent is not typed: after Enter the next key is the "g" of "go".
    type(s, "if x:\ngo on\nend");
    expect(s.status).toBe("finished");
    expect(s.words.every((w) => w.typed === w.target)).toBe(true);
    expect(s.words[2].indent).toBe(4);
  });
});

describe("restrictTo", () => {
  const home = new Set("asdfjkl");

  it("drops words that contain a character outside the allowed set", () => {
    // "the" needs t, h and e; "asked" needs e.
    expect(restrictTo("a sad lad asked the dad", home)).toBe("a sad lad dad");
  });

  it("is case-sensitive unless told to lower-case first", () => {
    expect(restrictTo("Dad asks a lad", home)).toBe("asks a lad");
    expect(restrictTo("Dad asks a lad", home, { lowercase: true })).toBe("dad asks a lad");
  });

  it("treats punctuation like any other character", () => {
    expect(restrictTo("sad, lad. dad", home)).toBe("dad");
    expect(restrictTo("sad, lad. dad", new Set("asdfjkl,."))).toBe("sad, lad. dad");
  });

  it("keeps line breaks and drops lines left empty", () => {
    expect(restrictTo("sad  lad\nthe fall\n\nquick\nask", home)).toBe("sad lad\nfall\nask");
  });

  it("returns an empty string when nothing fits", () => {
    expect(restrictTo("the quick brown fox", home)).toBe("");
    expect(restrictTo("", home)).toBe("");
  });
});

describe("fixedSource", () => {
  const toks = tokenize("one two three four five");

  it("hands the tokens out in order, then runs dry", () => {
    const src = fixedSource(toks);
    expect(src.next(2).map((t) => t.text)).toEqual(["one", "two"]);
    expect(src.next(10).map((t) => t.text)).toEqual(["three", "four", "five"]);
    expect(src.next(1)).toEqual([]);
    expect(src.next(1)).toEqual([]);
  });

  it("does not hand out the caller's own objects", () => {
    const src = fixedSource(toks);
    const first = src.next(1)[0];
    expect(first).toEqual(toks[0]);
    expect(first).not.toBe(toks[0]);
  });

  it("feeds a session that ends when the tokens run out", () => {
    // A timed session reads from a source; five words are fewer than one batch.
    const s = new TypingSession(fixedSource(toks), { end: { kind: "time", seconds: 60 } });
    expect(s.words.map((w) => w.target)).toEqual(["one", "two", "three", "four", "five"]);
  });
});
