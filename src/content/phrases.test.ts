import { describe, expect, it } from "vitest";
import { STAGE_PHRASES, STAGE_WORDS } from "./phrases";

/**
 * The course teaches two keys at a time, in this order. Phrases start at the
 * fourth pair, when a s d f j k l are all known.
 */
const TEACHING_ORDER = [
  "fj",
  "dk",
  "sl",
  "a;",
  "gh",
  "ei",
  "ru",
  "ty",
  "wo",
  "qp",
  "nb",
  "mv",
  "c,",
  "x.",
  "z/",
];

/** Index of "a;" in the teaching order: three pairs come before it. */
const FIRST = 3;

const isLetter = (ch: string): boolean => ch >= "a" && ch <= "z";
const lettersOf = (keys: string): string[] => [...keys].filter(isLetter);

/** The keys known once the pair at `index` has been taught. */
function knownAfter(index: number): string {
  return TEACHING_ORDER.slice(0, index + 1).join("");
}

function duplicates(xs: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const x of xs) {
    if (seen.has(x)) out.push(x);
    seen.add(x);
  }
  return out;
}

describe.each([
  ["STAGE_PHRASES", STAGE_PHRASES],
  ["STAGE_WORDS", STAGE_WORDS],
])("%s stages", (_name, stages) => {
  it("has one entry per key pair from `a ;` to `z /`", () => {
    // 15 pairs in the course, minus the first 3 (f j, d k, s l) = 12 entries.
    expect(stages).toHaveLength(12);
    expect(stages.map((s) => s.added)).toEqual(TEACHING_ORDER.slice(FIRST));
  });

  it("lists every key known so far, in teaching order", () => {
    stages.forEach((stage, i) => {
      expect(stage.keys).toBe(knownAfter(FIRST + i));
    });
    // First entry: fj + dk + sl + a; = 8 keys. Last entry: all 15 pairs = 30 keys.
    expect(stages[0].keys).toBe("fjdksla;");
    expect(stages[11].keys).toHaveLength(30);
    expect(lettersOf(stages[11].keys).sort().join("")).toBe("abcdefghijklmnopqrstuvwxyz");
  });
});

describe("STAGE_PHRASES", () => {
  it("has at least 24 phrases per stage, none repeated", () => {
    for (const stage of STAGE_PHRASES) {
      expect(stage.phrases.length, stage.added).toBeGreaterThanOrEqual(24);
      expect(duplicates(stage.phrases), stage.added).toEqual([]);
    }
  });

  it("uses only keys known at that stage, in lower case", () => {
    for (const stage of STAGE_PHRASES) {
      const allowed = new Set([...stage.keys, " "]);
      for (const phrase of stage.phrases) {
        const bad = [...phrase].filter((ch) => !allowed.has(ch));
        expect(bad, `"${phrase}" at stage ${stage.added}`).toEqual([]);
      }
    }
  });

  it("contains a newly added letter in every phrase", () => {
    for (const stage of STAGE_PHRASES) {
      // "gh" -> g or h; "c," -> c only, because the comma is not a letter.
      const fresh = lettersOf(stage.added);
      expect(fresh.length).toBeGreaterThanOrEqual(1);
      for (const phrase of stage.phrases) {
        const hit = fresh.some((ch) => phrase.includes(ch));
        expect(hit, `"${phrase}" lacks ${fresh.join(" or ")}`).toBe(true);
      }
    }
  });

  it("has 2 to 6 words per phrase, separated by single spaces", () => {
    for (const stage of STAGE_PHRASES) {
      for (const phrase of stage.phrases) {
        expect(phrase, stage.added).toBe(phrase.trim());
        expect(phrase.includes("  "), `"${phrase}"`).toBe(false);
        const words = phrase.split(" ");
        expect(words.length, `"${phrase}"`).toBeGreaterThanOrEqual(2);
        expect(words.length, `"${phrase}"`).toBeLessThanOrEqual(6);
      }
    }
  });

  it("starts every word with a letter and puts ; , . only at the end of a word", () => {
    for (const stage of STAGE_PHRASES) {
      for (const phrase of stage.phrases) {
        for (const word of phrase.split(" ")) {
          // letters, optionally joined by one slash (and/or), optionally closed by ; , or .
          expect(word, `"${phrase}"`).toMatch(/^[a-z]+(\/[a-z]+)?[;,.]?$/);
        }
      }
    }
  });
});

describe("STAGE_WORDS", () => {
  it("has at least 30 words per stage, none repeated", () => {
    for (const stage of STAGE_WORDS) {
      expect(stage.words.length, stage.added).toBeGreaterThanOrEqual(30);
      expect(duplicates(stage.words), stage.added).toEqual([]);
    }
  });

  it("uses only lower-case letters known at that stage, 2 to 8 per word", () => {
    for (const stage of STAGE_WORDS) {
      const allowed = new Set(lettersOf(stage.keys));
      for (const word of stage.words) {
        expect(word, stage.added).toMatch(/^[a-z]{2,8}$/);
        const bad = [...word].filter((ch) => !allowed.has(ch));
        expect(bad, `"${word}" at stage ${stage.added}`).toEqual([]);
      }
    }
  });

  it("contains a newly added letter in every word", () => {
    for (const stage of STAGE_WORDS) {
      const fresh = lettersOf(stage.added);
      for (const word of stage.words) {
        const hit = fresh.some((ch) => word.includes(ch));
        expect(hit, `"${word}" lacks ${fresh.join(" or ")}`).toBe(true);
      }
    }
  });
});
