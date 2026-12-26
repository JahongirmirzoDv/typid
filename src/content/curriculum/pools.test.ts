import { describe, expect, it } from "vitest";
import { PANGRAMS } from "@/content/sentences";
import { createRng } from "@/engine/rng";
import { UNIT_LIST, unitMeta, type UnitMeta } from "./meta";
import {
  COMMON_WORDS,
  LEFT_LETTERS,
  RIGHT_LETTERS,
  contextFor,
  numberFrom,
  numbersWith,
  pangramsFor,
  phrasesFor,
  sample,
  stageWords,
  warmUpItems,
  wordsFor,
} from "./pools";
import { fits, lineTokens, takeChars, textLength, toTokens } from "./teach";

const meta = (id: string) => unitMeta(id) as UnitMeta;
const LOWER = [..."abcdefghijklmnopqrstuvwxyz"];

describe("contextFor", () => {
  it("knows what was taught before a unit and what the unit adds", () => {
    const ctx = contextFor(meta("home-dk"));
    expect(ctx.before).toEqual(["f", "j"]);
    expect(ctx.known).toEqual(["f", "j", "d", "k"]);
    expect([...ctx.allowed].sort()).toEqual(["d", "f", "j", "k"]);
  });

  it("gives the same random numbers for the same unit and label, and different ones otherwise", () => {
    const a = contextFor(meta("top-ei")).rng("words").next();
    expect(contextFor(meta("top-ei")).rng("words").next()).toBe(a);
    expect(contextFor(meta("top-ei")).rng("phrases").next()).not.toBe(a);
    expect(contextFor(meta("top-ru")).rng("words").next()).not.toBe(a);
  });
});

describe("text helpers", () => {
  it("checks text against the known characters, ignoring spaces and line breaks", () => {
    const known = new Set([..."asdf"]);
    expect(fits("sad dad\nfad", known)).toBe(true);
    expect(fits("sad lad", known)).toBe(false);
  });

  it("counts the characters of the words, not the spaces", () => {
    // "a sad lad" is 1 + 3 + 3 = 7 letters.
    expect(textLength(["a sad lad"])).toBe(7);
  });

  it("takes items until there is enough text, going round again if it must", () => {
    // 3 + 3 = 6 characters reach the 5 asked for.
    expect(takeChars(["sad", "lad", "dad"], 5)).toEqual(["sad", "lad"]);
    // 3 items hold 9 characters; 10 needs a fourth, so the first comes round again.
    expect(takeChars(["sad", "lad", "dad"], 10)).toEqual(["sad", "lad", "dad", "sad"]);
    expect(takeChars([], 10)).toEqual([]);
  });

  it("separates words by spaces, and lines by Enter", () => {
    expect(toTokens(["a sad", "lad"])).toEqual([
      { text: "a", sep: " " },
      { text: "sad", sep: " " },
      { text: "lad", sep: "" },
    ]);
    expect(lineTokens(["a sad", "lad"])).toEqual([
      { text: "a", sep: " " },
      { text: "sad", sep: "\n" },
      { text: "lad", sep: "" },
    ]);
  });

  it("samples different items", () => {
    const picked = sample(["a", "b", "b", "c"], createRng(1), 10);
    expect([...picked].sort()).toEqual(["a", "b", "c"]);
  });
});

describe("words and phrases a learner can type", () => {
  it("uses the hand-picked stage words while letters are missing", () => {
    const home = new Set([..."fjdksla;"]);
    const words = wordsFor(home);
    expect(words.length).toBeGreaterThanOrEqual(30);
    expect(words).toContain("salad");
    for (const word of words) expect(fits(word, home), word).toBe(true);
  });

  it("has no words at all before the first vowel", () => {
    expect(wordsFor(new Set([..."fjdksl"]))).toEqual([]);
  });

  it("switches to the common-word list once the alphabet is known", () => {
    const all = new Set(LOWER);
    expect(wordsFor(all)).toEqual([...COMMON_WORDS]);
    // The stage lists stay available for lessons on rare letters.
    expect(stageWords(all).filter((w) => w.includes("z")).length).toBeGreaterThanOrEqual(20);
    expect(COMMON_WORDS.every((w) => w.length >= 2)).toBe(true);
  });

  it("offers only phrases made of known keys", () => {
    const home = new Set([..."fjdksla;"]);
    const phrases = phrasesFor(home);
    expect(phrases).toContain("a sad lad");
    for (const line of phrases) expect(fits(line, home), line).toBe(true);
  });

  it("splits the alphabet between the hands", () => {
    // 15 letters under the left hand, 11 under the right.
    expect(LEFT_LETTERS.size).toBe(15);
    expect(RIGHT_LETTERS.size).toBe(11);
    expect(LEFT_LETTERS.has("t")).toBe(true);
    expect(RIGHT_LETTERS.has("y")).toBe(true);
  });
});

describe("pangramsFor", () => {
  const beforeCapitals = new Set([...LOWER, ..."; , . /".split(" ")]);

  it("writes pangrams in small letters, with only known characters, for a learner without capitals", () => {
    const lines = pangramsFor(beforeCapitals);
    expect(lines).toHaveLength(PANGRAMS.length);
    for (const line of lines) {
      expect(fits(line, beforeCapitals), line).toBe(true);
      expect(line).toMatch(/\.$/);
      expect(line).not.toMatch(/ {2}/);
      // Still a pangram.
      for (const ch of LOWER) expect(line.includes(ch), `${line} lacks ${ch}`).toBe(true);
    }
  });

  it("leaves them as written once everything in them is known", () => {
    const everything = new Set([...LOWER, ...LOWER.map((c) => c.toUpperCase()), ..."; , . / ? ' ! -".split(" ")]);
    expect(pangramsFor(everything)).toEqual(PANGRAMS);
  });
});

describe("numbers from known digits", () => {
  it("builds a number of the asked length with no leading zero", () => {
    const rng = createRng("numbers");
    for (let i = 0; i < 200; i++) {
      const n = numberFrom(["0", "4", "7"], rng, 3);
      expect(n).toMatch(/^[47][047]{2}$/);
    }
  });

  it("makes sure a required digit is there, and never puts a required zero first", () => {
    const rng = createRng("must");
    for (let i = 0; i < 200; i++) {
      expect(numberFrom(["4", "7"], rng, 2, "7")).toContain("7");
      const zero = numberFrom(["0", "1", "2"], rng, 3, "0");
      expect(zero).toContain("0");
      expect(zero).not.toMatch(/^0/);
    }
  });

  it("lists different numbers that all contain the digit", () => {
    const numbers = numbersWith("4", ["4", "7"], createRng("list"), 10);
    expect(numbers).toHaveLength(10);
    expect(new Set(numbers).size).toBe(10);
    for (const n of numbers) expect(n).toMatch(/^[47]{2,4}$/);
    for (const n of numbers) expect(n).toContain("4");
  });
});

describe("warmUpItems", () => {
  it("is empty while too few real words exist, so key groups are used instead", () => {
    expect(warmUpItems(contextFor(meta("home-dk")))).toEqual([]);
    expect(warmUpItems(contextFor(meta("home-a-semicolon")))).toEqual([]);
  });

  it("uses only keys from earlier units, in every unit", () => {
    for (const unit of UNIT_LIST) {
      const ctx = contextFor(unit);
      for (const item of warmUpItems(ctx)) expect(fits(item, ctx.beforeSet), `${unit.id}: ${item}`).toBe(true);
    }
  });

  it("is about a minute of typing: at least 46 characters", () => {
    const items = warmUpItems(contextFor(meta("top-ru")));
    expect(textLength(items)).toBeGreaterThanOrEqual(46);
    expect(textLength(items)).toBeLessThanOrEqual(80);
  });

  it("brings back the keys learned most recently", () => {
    // Before "5 6" the newest keys are 4 and 7.
    const numbers = warmUpItems(contextFor(meta("numbers-56")));
    expect(numbers.some((item) => /^[47]+$/.test(item))).toBe(true);
    // Before "? :" the newest keys are capitals.
    const names = warmUpItems(contextFor(meta("caps-question-colon")));
    expect(names.some((item) => /^[A-Z][a-z]+$/.test(item))).toBe(true);
  });
});
