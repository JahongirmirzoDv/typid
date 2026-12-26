import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  buildAll,
  countNgrams,
  doubledWords,
  RUDE_WORDS,
  topAffixes,
  topNgrams,
} from "../../scripts/build-wordlists.mjs";
import { BIGRAMS, DOUBLES, ENDINGS, STARTS, TRIGRAMS } from "./ngrams";
import en10k from "./words/en-10k.json";
import en5k from "./words/en-5k.json";

const SOURCE_CSV = new URL("../../data-src/words/1grams_english.csv", import.meta.url);

describe("build script: countNgrams and topNgrams", () => {
  const entries = [
    { word: "the", freq: 3 },
    { word: "then", freq: 2 },
    { word: "he", freq: 1 },
  ];

  it("adds a word's frequency to every letter pair inside it", () => {
    // the  (x3): th, he
    // then (x2): th, he, en
    // he   (x1): he
    // th = 3 + 2 = 5; he = 3 + 2 + 1 = 6; en = 2
    expect(Object.fromEntries(countNgrams(entries, 2))).toEqual({ th: 5, he: 6, en: 2 });
  });

  it("does the same for groups of three, skipping words that are too short", () => {
    // the (x3): the; then (x2): the, hen; he: too short
    // the = 3 + 2 = 5; hen = 2
    expect(Object.fromEntries(countNgrams(entries, 3))).toEqual({ the: 5, hen: 2 });
  });

  it("ranks by count, most common first, and cuts to the limit", () => {
    // he 6, th 5, en 2
    expect(topNgrams(entries, 2, 10)).toEqual(["he", "th", "en"]);
    expect(topNgrams(entries, 2, 2)).toEqual(["he", "th"]);
  });

  it("breaks ties alphabetically", () => {
    // "ba" x1 gives ba = 1; "ab" x1 gives ab = 1; equal counts sort a to z.
    const tied = [
      { word: "ba", freq: 1 },
      { word: "ab", freq: 1 },
    ];
    expect(topNgrams(tied, 2, 10)).toEqual(["ab", "ba"]);
  });

  it("skips a letter group that spells a rude word", () => {
    // class (x5): cla, las, ass; pass (x3): pas, ass
    // ass = 5 + 3 = 8 would come first, but it is a rude word, so it is left out.
    // What remains: cla 5, las 5 (tie, a to z), pas 3.
    const entries = [
      { word: "class", freq: 5 },
      { word: "pass", freq: 3 },
    ];
    expect(topNgrams(entries, 3, 10)).toEqual(["cla", "las", "pas"]);
  });
});

describe("build script: topAffixes", () => {
  it("ranks word endings, ignoring short words and endings a longer one covers", () => {
    const entries = [
      { word: "that", freq: 100 }, // under five letters: no ending counted
      { word: "what", freq: 90 }, // under five letters: no ending counted
      { word: "making", freq: 5 },
      { word: "played", freq: 5 },
      { word: "walked", freq: 4 },
      { word: "seeing", freq: 4 },
      { word: "taking", freq: 3 },
      { word: "string", freq: 2 },
      { word: "worked", freq: 1 },
    ];
    // Two letters:   ng = 5 + 4 + 3 + 2 = 14 (4 words); ed = 5 + 4 + 1 = 10 (3 words)
    // Three letters: ing = 14 (4 words); ked = 4 + 1 = 5 (2 words); yed = 5 (1 word)
    // Four letters:  king = 5 + 3 = 8 (2 words); eing, ring, ayed, lked, rked: 1 word each
    // With at least 2 words: ng 14, ing 14, ed 10, king 8, ked 5.
    // "ng" goes because "ing" carries 14 of its 14 (at least 80%).
    // "ing" stays: "king" carries 8 of 14 (57%). "ed" stays: "ked" carries 5 of 10 (50%).
    expect(topAffixes(entries, "end", 10, { minWords: 2 })).toEqual(["ing", "ed", "king", "ked"]);
    expect(topAffixes(entries, "end", 2, { minWords: 2 })).toEqual(["ing", "ed"]);
  });

  it("ranks word beginnings the same way", () => {
    const entries = [
      { word: "undo", freq: 9 }, // under five letters: nothing counted
      { word: "unit", freq: 7 }, // under five letters: nothing counted
      { word: "under", freq: 6 },
      { word: "until", freq: 5 },
      { word: "really", freq: 4 },
      { word: "reason", freq: 3 },
      { word: "react", freq: 2 },
    ];
    // Two letters:   un = 6 + 5 = 11 (2 words); re = 4 + 3 + 2 = 9 (3 words)
    // Three letters: rea = 9 (3 words); und, unt: 1 word each
    // Four letters need six-letter words: real, reas: 1 word each
    // With at least 2 words: un 11, re 9, rea 9.
    // "re" goes because "rea" carries 9 of its 9.
    expect(topAffixes(entries, "start", 10, { minWords: 2 })).toEqual(["un", "rea"]);
  });

  it("skips a rude ending without letting it hide the shorter one", () => {
    const entries = [
      { word: "class", freq: 5 },
      { word: "glass", freq: 4 },
      { word: "grass", freq: 3 },
    ];
    // Two letters: ss = 5 + 4 + 3 = 12 (3 words). Three letters: ass = 12 (3 words).
    // Four-letter endings need six-letter words, so there are none.
    // "ass" is a rude word and is never a candidate, so it cannot cover "ss" either.
    expect(topAffixes(entries, "end", 10, { minWords: 2 })).toEqual(["ss"]);
  });

  it("needs ten different words by default before a group counts as an ending", () => {
    const entries = [
      { word: "making", freq: 5 },
      { word: "taking", freq: 3 },
    ];
    expect(topAffixes(entries, "end", 10)).toEqual([]);
  });
});

describe("build script: doubledWords", () => {
  it("keeps words with the same letter twice in a row, in order, up to the limit", () => {
    const words = ["all", "the", "see", "banana", "committee", "level"];
    // all (ll), see (ee), committee (mm, tt, ee); banana and level have no doubled letter.
    expect(doubledWords(words, 10)).toEqual(["all", "see", "committee"]);
    expect(doubledWords(words, 2)).toEqual(["all", "see"]);
  });
});

function expectUnique(list: readonly string[]) {
  expect(new Set(list).size).toBe(list.length);
}

describe("BIGRAMS", () => {
  it("holds 120 different lower-case letter pairs", () => {
    expect(BIGRAMS).toHaveLength(120);
    expect(BIGRAMS.filter((g) => !/^[a-z]{2}$/.test(g))).toEqual([]);
    expectUnique(BIGRAMS);
  });

  it("puts the well-known top pairs in the first 15", () => {
    const first = BIGRAMS.slice(0, 15);
    for (const pair of ["th", "he", "in", "er", "an"]) expect(first).toContain(pair);
  });
});

describe("TRIGRAMS", () => {
  it("holds 120 different lower-case letter triples", () => {
    expect(TRIGRAMS).toHaveLength(120);
    expect(TRIGRAMS.filter((g) => !/^[a-z]{3}$/.test(g))).toEqual([]);
    expectUnique(TRIGRAMS);
  });

  it("starts with 'the' and has 'and' and 'ing' in the first five", () => {
    expect(TRIGRAMS[0]).toBe("the");
    expect(TRIGRAMS.slice(0, 5)).toContain("and");
    expect(TRIGRAMS.slice(0, 5)).toContain("ing");
  });
});

describe("ENDINGS", () => {
  it("holds 40 different lower-case endings of 2 to 4 letters", () => {
    expect(ENDINGS).toHaveLength(40);
    expect(ENDINGS.filter((g) => !/^[a-z]{2,4}$/.test(g))).toEqual([]);
    expectUnique(ENDINGS);
  });

  it("includes the endings everyone knows", () => {
    for (const ending of ["ing", "tion", "ed", "ly", "er"]) expect(ENDINGS).toContain(ending);
  });

  it("only lists endings that at least ten longer words really have", () => {
    for (const ending of ENDINGS) {
      const users = en10k.filter((w) => w.length >= 5 && w.length >= ending.length + 2 && w.endsWith(ending));
      expect(users.length, ending).toBeGreaterThanOrEqual(10);
    }
  });
});

describe("STARTS", () => {
  it("holds 40 different lower-case beginnings of 2 to 4 letters", () => {
    expect(STARTS).toHaveLength(40);
    expect(STARTS.filter((g) => !/^[a-z]{2,4}$/.test(g))).toEqual([]);
    expectUnique(STARTS);
  });

  it("includes the beginnings everyone knows", () => {
    for (const start of ["th", "re", "co", "con", "pro"]) expect(STARTS).toContain(start);
  });

  it("only lists beginnings that at least ten longer words really have", () => {
    for (const start of STARTS) {
      const users = en10k.filter((w) => w.length >= 5 && w.length >= start.length + 2 && w.startsWith(start));
      expect(users.length, start).toBeGreaterThanOrEqual(10);
    }
  });
});

describe("DOUBLES", () => {
  it("holds up to 300 different words", () => {
    expect(DOUBLES.length).toBeGreaterThan(0);
    expect(DOUBLES.length).toBeLessThanOrEqual(300);
    expectUnique(DOUBLES);
  });

  it("only has words with a doubled letter", () => {
    expect(DOUBLES.filter((w) => !/([a-z])\1/.test(w))).toEqual([]);
  });

  it("takes them from the 5k tier, most common first", () => {
    // The first 300 doubled-letter words of the tier, in the tier's own order.
    expect(DOUBLES).toEqual(en5k.filter((w) => /([a-z])\1/.test(w)).slice(0, 300));
  });
});

describe("generated file", () => {
  it("has no letter group that spells a rude word", () => {
    expect(RUDE_WORDS.has("ass")).toBe(true);
    for (const list of [BIGRAMS, TRIGRAMS, ENDINGS, STARTS, DOUBLES]) {
      expect(list.filter((group) => RUDE_WORDS.has(group))).toEqual([]);
    }
  });

  it("matches a fresh build from the source file", () => {
    const { ngrams } = buildAll(readFileSync(SOURCE_CSV, "utf8"));
    expect(BIGRAMS).toEqual(ngrams.bigrams);
    expect(TRIGRAMS).toEqual(ngrams.trigrams);
    expect(ENDINGS).toEqual(ngrams.endings);
    expect(STARTS).toEqual(ngrams.starts);
    expect(DOUBLES).toEqual(ngrams.doubles);
  });
});
