import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BLOCKLIST,
  buildAll,
  buildTiers,
  filterWords,
  parseCsv,
} from "../../../scripts/build-wordlists.mjs";
import en10k from "./en-10k.json";
import en1k from "./en-1k.json";
import en200 from "./en-200.json";
import en5k from "./en-5k.json";
import {
  loadWords,
  TIER_LABELS,
  TIER_SIZES,
  WORD_TIERS,
  WORDS_200,
  type WordTier,
} from "./index";

const SOURCE_CSV = new URL("../../../data-src/words/1grams_english.csv", import.meta.url);

/** How many source words survive the filters; the "10k" tier holds exactly these. */
const SURVIVORS = 9854;

const TIERS: Record<WordTier, readonly string[]> = {
  "200": en200,
  "1k": en1k,
  "5k": en5k,
  "10k": en10k,
};

describe("build script: parseCsv", () => {
  it("reads ngram and freq, skips the header and the blank last line", () => {
    const rows = parseCsv("ngram,freq,cumshare\nthe,100,0.5\nOf,60,0.8\n");
    expect(rows).toEqual([
      { word: "the", freq: 100 },
      { word: "Of", freq: 60 },
    ]);
  });

  it("refuses a file whose header is not the one we expect", () => {
    expect(() => parseCsv("word,count\nthe,100\n")).toThrow(/header/i);
  });
});

describe("build script: filterWords", () => {
  it("lower-cases, keeps a-z only, drops stray letters and blocked words, keeps the highest duplicate", () => {
    const rows = [
      { word: "The", freq: 50 }, // duplicate of "the" below; the higher count (90) wins
      { word: "the", freq: 90 },
      { word: "I", freq: 40 }, // single letter, but "i" is allowed
      { word: "a", freq: 35 }, // single letter, allowed
      { word: "b", freq: 30 }, // single letter, dropped
      { word: "o'clock", freq: 25 }, // apostrophe, dropped
      { word: "café", freq: 24 }, // accent, dropped
      { word: "damn", freq: 20 }, // on the blocklist, dropped
      { word: "OK", freq: 8 }, // duplicate of "ok" below; 12 wins
      { word: "ok", freq: 12 },
      { word: "Zebra", freq: 10 },
      { word: "apple", freq: 10 }, // ties with "zebra": the one seen first stays first
    ];
    // By hand: the 90, i 40, a 35, ok 12, then zebra and apple at 10 in source order.
    expect(filterWords(rows)).toEqual([
      { word: "the", freq: 90 },
      { word: "i", freq: 40 },
      { word: "a", freq: 35 },
      { word: "ok", freq: 12 },
      { word: "zebra", freq: 10 },
      { word: "apple", freq: 10 },
    ]);
  });

  it("takes the blocklist as an argument", () => {
    const rows = [
      { word: "cat", freq: 3 },
      { word: "dog", freq: 2 },
    ];
    expect(filterWords(rows, new Set(["cat"]))).toEqual([{ word: "dog", freq: 2 }]);
  });
});

describe("build script: buildTiers", () => {
  it("cuts prefixes of 200, 1000, 5000 and 10000, and gives a short list everything it has", () => {
    // 1200 made-up words: the two small tiers are full, the two large ones hold all 1200.
    const words = Array.from({ length: 1200 }, (_, i) => `w${i}`);
    const tiers = buildTiers(words);
    expect(tiers["200"]).toEqual(words.slice(0, 200));
    expect(tiers["1k"]).toEqual(words.slice(0, 1000));
    expect(tiers["5k"]).toEqual(words);
    expect(tiers["10k"]).toEqual(words);
  });
});

describe("word tiers", () => {
  it("have the expected sizes", () => {
    expect(en200).toHaveLength(200);
    expect(en1k).toHaveLength(1000);
    expect(en5k).toHaveLength(5000);
    // Fewer than 10000 source words survive the filters, so the last tier holds all of them.
    expect(en10k).toHaveLength(SURVIVORS);
    expect(en10k.length).toBeGreaterThan(9500);
    expect(en10k.length).toBeLessThanOrEqual(10000);
  });

  it.each(WORD_TIERS)("tier %s is lower-case a-z with no duplicates", (tier) => {
    const words = TIERS[tier];
    expect(words.filter((w) => !/^[a-z]+$/.test(w))).toEqual([]);
    expect(new Set(words).size).toBe(words.length);
  });

  it("start with 'the', the most common English word", () => {
    for (const tier of WORD_TIERS) expect(TIERS[tier][0]).toBe("the");
  });

  it("are prefixes of each other", () => {
    expect(en1k.slice(0, 200)).toEqual(en200);
    expect(en5k.slice(0, 1000)).toEqual(en1k);
    expect(en10k.slice(0, 5000)).toEqual(en5k);
  });

  it("keep only 'a' and 'i' as one-letter words", () => {
    expect(en10k.filter((w) => w.length === 1).sort()).toEqual(["a", "i"]);
  });

  it("contain no rude words", () => {
    const rude = ["fuck", "fucking", "shit", "bitch", "bastard", "ass", "damn", "sex", "sexual", "negro", "rape"];
    expect(en10k.filter((w) => rude.includes(w))).toEqual([]);
  });

  it("contain no subjects too heavy for a child's typing drill", () => {
    const heavy = [
      "abortion", "nazi", "suicide", // blocked from the start
      "corpse", "genocide", "holocaust", "murderer", "slaughter", "terrorism", "terrorist", "terrorists", "torture",
      "trafficking",
    ];
    expect(en10k.filter((w) => heavy.includes(w))).toEqual([]);
  });

  it("contain no fragments, abbreviations or names", () => {
    const junk = ["re", "non", "pre", "uk", "ibid", "ofthe", "tion", "bbe", "don", "gonna", "dan", "ye"];
    expect(en10k.filter((w) => junk.includes(w))).toEqual([]);
  });

  it("contain nothing that is on the script's blocklist", () => {
    expect(en10k.filter((w) => BLOCKLIST.has(w))).toEqual([]);
  });

  it("still contain ordinary short words", () => {
    for (const w of ["a", "i", "of", "to", "in", "is", "it", "we", "go", "oh", "ok"]) {
      expect(en10k).toContain(w);
    }
  });

  it("match a fresh build from the source file", () => {
    const { tiers } = buildAll(readFileSync(SOURCE_CSV, "utf8"));
    for (const tier of WORD_TIERS) expect(TIERS[tier]).toEqual(tiers[tier]);
  });
});

describe("words module", () => {
  it("lists the tiers from smallest to largest", () => {
    expect(WORD_TIERS).toEqual(["200", "1k", "5k", "10k"]);
  });

  it("exposes the first 200 words without loading anything", () => {
    expect(WORDS_200).toEqual(en200);
  });

  it("loads every tier on demand", async () => {
    for (const tier of WORD_TIERS) {
      expect(await loadWords(tier)).toEqual(TIERS[tier]);
    }
  });

  it("knows how many words each tier really holds", async () => {
    expect(TIER_SIZES).toEqual({ "200": 200, "1k": 1000, "5k": 5000, "10k": SURVIVORS });
    for (const tier of WORD_TIERS) {
      expect((await loadWords(tier)).length).toBe(TIER_SIZES[tier]);
    }
  });

  it("has a short label for every tier", () => {
    for (const tier of WORD_TIERS) {
      expect(TIER_LABELS[tier].length).toBeGreaterThan(0);
    }
    expect(Object.keys(TIER_LABELS).sort()).toEqual([...WORD_TIERS].sort());
  });
});
