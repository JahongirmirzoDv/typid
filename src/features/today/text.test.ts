import { describe, expect, it } from "vitest";
import { STAGE_PHRASES } from "@/content/phrases";
import { SENTENCES } from "@/content/sentences";
import { PRINTABLE } from "@/content/types";
import { createRng } from "@/engine/rng";
import { HOME_KEYS } from "./plan";
import { MIN_SENTENCE_WORDS, linesSource, stageFor, textLines } from "./text";

const LETTERS = [..."abcdefghijklmnopqrstuvwxyz"];

/** The words of a line in lower case with the marks at their ends taken off: "Hello, world." gives hello, world. */
const wordsOf = (line: string): string[] =>
  line
    .toLowerCase()
    .split(" ")
    .map((w) => w.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, ""))
    .filter((w) => w.length > 0);

describe("stageFor", () => {
  it("starts where the plan says phrases start: with the home keys", () => {
    expect([...STAGE_PHRASES[0].keys].sort()).toEqual([...HOME_KEYS].sort());
    expect(stageFor(HOME_KEYS)?.added).toBe("a;");
  });

  it("is the furthest stage whose keys are all known", () => {
    // G and H are known, and E, but not I: the "e i" stage is not reached yet.
    expect(stageFor([...HOME_KEYS, "g", "h", "e"])?.added).toBe("gh");
    expect(stageFor([...LETTERS, ";", ",", ".", "/"])?.added).toBe("z/");
  });

  it("is nothing before the home keys are known", () => {
    expect(stageFor(["f", "j"])).toBeNull();
  });
});

describe("textLines", () => {
  it("gives the phrases of the learner's stage", () => {
    const lines = textLines("phrases", [...HOME_KEYS, "g", "h"]);
    expect(lines).toEqual(STAGE_PHRASES[1].phrases);
  });

  it("keeps sentences whole for someone who knows every character", () => {
    expect(textLines("sentences", [...PRINTABLE])).toEqual(SENTENCES);
  });

  it("lower-cases sentences until capitals are known, and uses no mark the learner has not met", () => {
    const allowed = new Set([...LETTERS, ",", "."]);
    const lines = textLines("sentences", [...allowed]);
    expect(lines.length).toBeGreaterThan(100);
    for (const line of lines) {
      expect([...line].every((ch) => ch === " " || allowed.has(ch))).toBe(true);
      expect(line.split(" ").length).toBeGreaterThanOrEqual(MIN_SENTENCE_WORDS);
    }
    // "The river bends twice before it reaches the quiet village." has no mark but the full stop.
    expect(lines).toContain("the river bends twice before it reaches the quiet village.");
  });

  it("keeps every word of a sentence for someone who knows only the letters", () => {
    // "I already touch type" with no unit learned: the 26 letters and nothing else.
    const lines = textLines("sentences", LETTERS);
    expect(lines.length).toBeGreaterThan(SENTENCES.length * 0.8);
    expect(lines).toContain("the river bends twice before it reaches the quiet village");
    const letters = new Set(LETTERS);
    for (const line of lines) expect([...line].every((ch) => ch === " " || letters.has(ch))).toBe(true);
    // A mark at the end of a word goes, the word stays: no sentence loses its last word.
    const whole = new Set(SENTENCES.map((s) => wordsOf(s).join(" ")));
    for (const line of lines) expect(whole.has(line)).toBe(true);
  });

  it("never shows a sentence with a word missing", () => {
    // Just past the alphabet checkpoint: the letters, and the marks of the bottom row.
    const allowed = [...LETTERS, ";", ",", ".", "/"];
    const lines = textLines("sentences", allowed);
    expect(lines.length).toBeGreaterThan(SENTENCES.length * 0.8);
    const whole = new Map(SENTENCES.map((s) => [wordsOf(s).join(" "), s]));
    for (const line of lines) {
      const sentence = whole.get(wordsOf(line).join(" "));
      // Each line is one of the sentences, word for word, give or take its marks.
      expect(sentence, line).toBeDefined();
    }
    // "A zebra's stripes…" cannot be typed whole without the apostrophe, so it is not offered in pieces.
    expect(lines.some((line) => line.startsWith("a stripes"))).toBe(false);
  });

  it("gives nothing when no phrase stage has been reached", () => {
    expect(textLines("phrases", ["f", "j"])).toEqual([]);
  });
});

describe("linesSource", () => {
  const lines = ["a sad lad", "dad asks a lad", "all fads fall"];

  it("hands out the words of the lines, a space after each, and never runs dry", () => {
    const source = linesSource(lines, createRng(7));
    const tokens = source.next(200);
    expect(tokens).toHaveLength(200);
    expect(tokens.every((t) => t.sep === " " && t.text.length > 0)).toBe(true);
    expect(source.next(50)).toHaveLength(50);
  });

  it("goes through every line before any comes round again", () => {
    // The three lines have 3 + 4 + 3 = 10 words between them.
    const words = linesSource(lines, createRng(7))
      .next(10)
      .map((t) => t.text);
    expect([...words].sort()).toEqual(lines.join(" ").split(" ").sort());
  });

  it("does not depend on how many words are asked for at a time", () => {
    const a = linesSource(lines, createRng("s"));
    const b = linesSource(lines, createRng("s"));
    const inOne = a.next(30).map((t) => t.text);
    const inThree = [...b.next(7), ...b.next(13), ...b.next(10)].map((t) => t.text);
    expect(inThree).toEqual(inOne);
  });

  it("is exhausted at once when there is nothing to type", () => {
    expect(linesSource([], createRng(1)).next(10)).toEqual([]);
  });
});
