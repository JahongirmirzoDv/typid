import { describe, expect, it } from "vitest";
import { leadInWords, ownFraction, paceFraction, totalChars } from "./pace";

const word = (target: string, typed = "", sep: " " | "" = " ") => ({ target, typed, sep });

describe("pace", () => {
  // "the cat sat": 3 + 1 + 3 + 1 + 3 = 11 characters to type.
  const words = [word("the", "the"), word("cat", "c"), word("sat", "", "")];

  it("counts every character to type, separators included", () => {
    expect(totalChars(words)).toBe(11);
    expect(totalChars([])).toBe(0);
  });

  it("measures the typist by characters, not whole words", () => {
    // "the" and its space (4) plus one letter of "cat" = 5 of 11
    expect(ownFraction(words, 1)).toBeCloseTo(5 / 11, 10);
    expect(ownFraction(words, 0)).toBeCloseTo(3 / 11, 10);
    expect(ownFraction([], 0)).toBe(0);
  });

  it("never counts more of a word than it has letters", () => {
    const extra = [word("ab", "abxyz"), word("cd", "", "")];
    // 2 of 5, not 5 of 5
    expect(ownFraction(extra, 0)).toBeCloseTo(2 / 5, 10);
  });

  it("moves the pace bar at the given speed", () => {
    // 60 wpm = 300 characters a minute = 5 a second: after 1 s, 5 of 11
    expect(paceFraction(60, 1000, 11)).toBeCloseTo(5 / 11, 10);
    expect(paceFraction(60, 60_000, 11)).toBe(1);
    expect(paceFraction(60, 0, 11)).toBe(0);
    expect(paceFraction(60, 1000, 0)).toBe(0);
  });

  it("says how many words ahead or behind the typist is", () => {
    // 0.5 - 0.25 of 100 characters = 25 characters = 5 words ahead
    expect(leadInWords(0.5, 0.25, 100)).toBe(5);
    expect(leadInWords(0.25, 0.5, 100)).toBe(-5);
  });
});
