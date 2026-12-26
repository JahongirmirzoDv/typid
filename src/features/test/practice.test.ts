import { describe, expect, it } from "vitest";
import { createRng } from "@/engine/rng";
import { MAX_PRACTICE_WORDS, practiceText, practiceWords, wordsToPractise } from "./practice";

function counts(words: readonly string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const w of words) out[w] = (out[w] ?? 0) + 1;
  return out;
}

describe("wordsToPractise", () => {
  it("lists missed words first, then slow ones, each once", () => {
    expect(wordsToPractise(["the", "cat"], ["dog", "the"])).toEqual(["the", "cat", "dog"]);
  });

  it("keeps at most the limit, missed words first", () => {
    const missed = Array.from({ length: MAX_PRACTICE_WORDS + 5 }, (_, i) => `m${i}`);
    const out = wordsToPractise(missed, ["slow"]);
    expect(out).toHaveLength(MAX_PRACTICE_WORDS);
    expect(out).not.toContain("slow");
  });
});

describe("practiceWords", () => {
  it("repeats every word three times", () => {
    const out = practiceWords(["the"], ["cat"], createRng(1));
    // 2 words x 3 = 6
    expect(out).toHaveLength(6);
    expect(counts(out)).toEqual({ the: 3, cat: 3 });
  });

  it("counts a word that was both missed and slow once", () => {
    const out = practiceWords(["the", "cat"], ["cat", "dog"], createRng(1));
    // 3 different words x 3 = 9
    expect(counts(out)).toEqual({ the: 3, cat: 3, dog: 3 });
  });

  it("never puts the same word twice in a row when there is more than one", () => {
    for (let seed = 0; seed < 50; seed++) {
      const out = practiceWords(["a", "b"], ["c"], createRng(seed));
      for (let i = 1; i < out.length; i++) expect(out[i]).not.toBe(out[i - 1]);
    }
  });

  it("shuffles: different seeds give different orders, the same seed the same order", () => {
    const words = ["one", "two", "three", "four", "five", "six"];
    const a = practiceWords(words, [], createRng("a"));
    expect(practiceWords(words, [], createRng("a"))).toEqual(a);
    expect(practiceWords(words, [], createRng("b"))).not.toEqual(a);
  });

  it("handles one word and no words", () => {
    expect(practiceWords(["only"], [], createRng(1))).toEqual(["only", "only", "only"]);
    expect(practiceWords([], [], createRng(1))).toEqual([]);
  });

  it("honours another repeat count", () => {
    expect(practiceWords(["a", "b"], [], createRng(1), 2)).toHaveLength(4);
  });
});

describe("practiceText", () => {
  it("joins the words with spaces", () => {
    const text = practiceText(["the"], ["cat"], createRng(3));
    expect(text.split(" ")).toHaveLength(6);
    expect(text).toMatch(/^(the|cat)( (the|cat)){5}$/);
  });
});
