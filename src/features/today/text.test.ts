import { describe, expect, it } from "vitest";
import { STAGE_PHRASES } from "@/content/phrases";
import { SENTENCES } from "@/content/sentences";
import { PRINTABLE } from "@/content/types";
import { createRng } from "@/engine/rng";
import { HOME_KEYS } from "./plan";
import { MIN_SENTENCE_WORDS, linesSource, stageFor, textLines } from "./text";

const LETTERS = [..."abcdefghijklmnopqrstuvwxyz"];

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

  it("lower-cases sentences and drops words with unknown marks until capitals are known", () => {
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
