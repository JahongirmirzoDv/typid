import { describe, expect, it } from "vitest";
import { createRng } from "../rng";
import { TypingSession } from "../session";
import type { Token } from "../types";
import { isCleanWord, oneHandWords, pseudoWords, randomWords, weightedByHand, wordStream, wordsUsing } from "./words";

const ASCII_WORD = /^[\x21-\x7E]+$/;

/** Lower-case words with no punctuation, so decoration added by the stream is easy to strip. */
const POOL = [
  "the", "and", "that", "have", "for", "not", "with", "you", "this", "but",
  "from", "they", "say", "she", "will", "one", "all", "would", "there", "what",
  "out", "about", "who", "get", "which", "when", "make", "can", "like", "time",
  "just", "know", "take", "people", "into", "year", "good", "some", "could", "see",
];

const texts = (ts: Token[]) => ts.map((t) => t.text);

describe("wordsUsing", () => {
  const pool = ["sad", "lad", "the", "fall", "a", "desk", "flask", ""];
  const home = new Set("asdfjkl");

  it("keeps words made only of allowed characters, in pool order", () => {
    // "the" needs t, h, e; "desk" needs e; the empty string is never a word.
    expect(wordsUsing(pool, home)).toEqual(["sad", "lad", "fall", "a", "flask"]);
  });

  it("can require at least one of several characters", () => {
    expect(wordsUsing(pool, home, { mustInclude: ["f"] })).toEqual(["fall", "flask"]);
    // "a" has neither f nor d.
    expect(wordsUsing(pool, home, { mustInclude: ["f", "d"] })).toEqual(["sad", "lad", "fall", "flask"]);
    expect(wordsUsing(pool, home, { mustInclude: [] })).toEqual(["sad", "lad", "fall", "a", "flask"]);
  });

  it("can limit word length at both ends, inclusive", () => {
    expect(wordsUsing(pool, home, { minLength: 4 })).toEqual(["fall", "flask"]);
    expect(wordsUsing(pool, home, { maxLength: 3 })).toEqual(["sad", "lad", "a"]);
    expect(wordsUsing(pool, home, { minLength: 3, maxLength: 4 })).toEqual(["sad", "lad", "fall"]);
  });

  it("is case-sensitive", () => {
    expect(wordsUsing(["Sad", "sad"], home)).toEqual(["sad"]);
  });
});

describe("randomWords", () => {
  it("gives the same words for the same seed", () => {
    expect(randomWords(POOL, createRng("a"), 50)).toEqual(randomWords(POOL, createRng("a"), 50));
    expect(randomWords(POOL, createRng("a"), 50)).not.toEqual(randomWords(POOL, createRng("b"), 50));
  });

  it("returns the requested number of words from the pool", () => {
    const out = randomWords(POOL, createRng(1), 200);
    expect(out).toHaveLength(200);
    for (const w of out) expect(POOL).toContain(w);
  });

  it("never repeats a word within three words by default", () => {
    // Five words and a window of three: a real constraint on every pick.
    const out = randomWords(["a", "b", "c", "d", "e"], createRng(2), 500);
    for (let i = 0; i < out.length; i++) {
      for (let back = 1; back <= 3 && back <= i; back++) expect(out[i]).not.toBe(out[i - back]);
    }
  });

  it("honours a wider window", () => {
    const pool = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"];
    const out = randomWords(pool, createRng(3), 400, { avoidRepeatWindow: 6 });
    for (let i = 0; i < out.length; i++) {
      for (let back = 1; back <= 6 && back <= i; back++) expect(out[i]).not.toBe(out[i - back]);
    }
  });

  it("shrinks the window when the pool is too small to honour it", () => {
    // Two words cannot avoid each other for three turns; they alternate instead.
    const two = randomWords(["x", "y"], createRng(4), 20);
    for (let i = 1; i < two.length; i++) expect(two[i]).not.toBe(two[i - 1]);
    expect(randomWords(["x"], createRng(4), 3)).toEqual(["x", "x", "x"]);
  });

  it("allows repeats when the window is zero", () => {
    const out = randomWords(["x", "y"], createRng(5), 200, { avoidRepeatWindow: 0 });
    expect(out.some((w, i) => i > 0 && w === out[i - 1])).toBe(true);
  });

  it("uses every word about equally", () => {
    // 5 words, 1000 picks: 200 each on average. 150-250 is a wide margin.
    const out = randomWords(["a", "b", "c", "d", "e"], createRng(6), 1000);
    for (const w of ["a", "b", "c", "d", "e"]) {
      const n = out.filter((x) => x === w).length;
      expect(n).toBeGreaterThan(150);
      expect(n).toBeLessThan(250);
    }
  });

  it("returns nothing for an empty pool or a count of zero", () => {
    expect(randomWords([], createRng(1), 5)).toEqual([]);
    expect(randomWords(POOL, createRng(1), 0)).toEqual([]);
  });
});

describe("wordStream", () => {
  it("is endless and gives the same tokens for the same seed", () => {
    const a = wordStream(POOL, createRng("s"));
    const b = wordStream(POOL, createRng("s"));
    expect(a.next(100)).toEqual(b.next(100));
    expect(a.next(100)).toEqual(b.next(100));
    expect(a.next(7)).toHaveLength(7);
  });

  it("does not depend on how the tokens are asked for", () => {
    for (const opts of [{}, { punctuation: true, numbers: true }]) {
      const whole = wordStream(POOL, createRng(9), opts).next(120);
      const parts = wordStream(POOL, createRng(9), opts);
      expect([...parts.next(1), ...parts.next(49), ...parts.next(70)]).toEqual(whole);
    }
  });

  it("yields plain pool words separated by spaces", () => {
    const out = wordStream(POOL, createRng(1)).next(500);
    for (const t of out) {
      expect(POOL).toContain(t.text);
      expect(t.sep).toBe(" ");
      expect(t.indent).toBeUndefined();
    }
    for (let i = 3; i < out.length; i++) {
      for (let back = 1; back <= 3; back++) expect(out[i].text).not.toBe(out[i - back].text);
    }
  });

  it("returns nothing when the pool is empty", () => {
    expect(wordStream([], createRng(1), { numbers: true }).next(10)).toEqual([]);
  });

  it("skips pool entries that could not be one token", () => {
    const out = wordStream(["ice cream", "", "ok", "fine"], createRng(1)).next(50);
    for (const t of out) expect(["ok", "fine"]).toContain(t.text);
  });

  describe("with numbers", () => {
    const out = texts(wordStream(POOL, createRng(21), { numbers: true }).next(5000));
    const nums = out.filter((t) => /^\d+$/.test(t));

    it("makes about one token in ten a number", () => {
      // Expected 500 of 5000. The standard deviation is sqrt(5000 * 0.1 * 0.9) = 21,
      // so 425-575 is three and a half deviations either side.
      expect(nums.length).toBeGreaterThan(425);
      expect(nums.length).toBeLessThan(575);
    });

    it("uses numbers of one to four digits with no leading zero", () => {
      for (const n of nums) expect(n).toMatch(/^(\d|[1-9]\d{1,3})$/);
      expect(new Set(nums.map((n) => n.length))).toEqual(new Set([1, 2, 3, 4]));
    });

    it("leaves the other tokens as pool words", () => {
      for (const t of out) if (!/^\d+$/.test(t)) expect(POOL).toContain(t);
    });
  });

  describe("with punctuation", () => {
    const out = texts(wordStream(POOL, createRng(33), { punctuation: true }).next(20000));

    /** Complete sentences only: a trailing unfinished one is left out. */
    const sentences: string[][] = [];
    let cur: string[] = [];
    for (const t of out) {
      cur.push(t);
      if (/[.?!]$/.test(t)) {
        sentences.push(cur);
        cur = [];
      }
    }

    it("builds sentences of 4 to 12 words", () => {
      const lengths = new Set(sentences.map((s) => s.length));
      // Every length from 4 to 12 turns up, and nothing else.
      expect([...lengths].sort((a, b) => a - b)).toEqual([4, 5, 6, 7, 8, 9, 10, 11, 12]);
    });

    it("starts each sentence with a capital letter", () => {
      for (const s of sentences) expect(s[0]).toMatch(/^[A-Z]/);
    });

    it("ends sentences mostly with a full stop, sometimes ? or !", () => {
      const ends = sentences.map((s) => s[s.length - 1].slice(-1));
      const share = (ch: string) => ends.filter((e) => e === ch).length / ends.length;
      // Weights 8 : 1 : 1, so 80% / 10% / 10%. About 2500 sentences: deviation under 1%.
      expect(share(".")).toBeGreaterThan(0.75);
      expect(share(".")).toBeLessThan(0.85);
      expect(share("?")).toBeGreaterThan(0.06);
      expect(share("!")).toBeGreaterThan(0.06);
    });

    it("puts sentence-ending marks only at the end of a sentence", () => {
      for (const s of sentences) for (const t of s.slice(0, -1)) expect(t).not.toMatch(/[.?!]/);
    });

    it("adds occasional commas and, less often, the other marks", () => {
      const count = (re: RegExp) => out.filter((t) => re.test(t)).length;
      const commas = count(/,$/);
      const others = [count(/^"[a-z]+"$/), count(/^\([a-z]+\)$/), count(/^[a-z]+-[a-z]+$/), count(/:$/), count(/;$/)];
      // Commas: "occasional" means a few per hundred words, not every sentence.
      expect(commas / out.length).toBeGreaterThan(0.03);
      expect(commas / out.length).toBeLessThan(0.1);
      for (const n of others) {
        expect(n).toBeGreaterThan(0);
        expect(n).toBeLessThan(commas / 2);
      }
    });

    it("keeps the words themselves from the pool", () => {
      for (const t of out) {
        const bare = t.replace(/^["(]/, "").replace(/[.?!,:;]$/, "").replace(/[")]$/, "");
        for (const part of bare.split("-")) expect(POOL).toContain(part.toLowerCase());
      }
    });

    it("yields single tokens of printable ASCII", () => {
      for (const t of out) expect(t).toMatch(ASCII_WORD);
    });
  });

  describe("with punctuation and numbers", () => {
    const out = texts(wordStream(POOL, createRng(55), { punctuation: true, numbers: true }).next(8000));
    const isNumber = (t: string) => /^\d{1,4}[.?!,]?$/.test(t);

    it("still makes about one token in ten a number", () => {
      // Expected 800 of 8000; sqrt(8000 * 0.1 * 0.9) = 27, so 715-885 is three deviations.
      // The first word of a sentence is never a number, so the other words carry a
      // little more than 10% each. Without that the count would be 7/8 of 800 = 700.
      const n = out.filter(isNumber).length;
      expect(n).toBeGreaterThan(715);
      expect(n).toBeLessThan(885);
    });

    it("never opens a sentence with a number", () => {
      expect(out[0]).toMatch(/^[A-Z]/);
      for (let i = 1; i < out.length; i++) {
        if (/[.?!]$/.test(out[i - 1])) expect(out[i]).toMatch(/^[A-Z]/);
      }
    });
  });

  it("keeps a timed session supplied with words", () => {
    const s = new TypingSession(wordStream(POOL, createRng(1)), { end: { kind: "time", seconds: 30 } });
    expect(s.words.length).toBe(100);
    expect(s.expected()).toBe(s.words[0].target[0]);
  });
});

describe("pseudoWords", () => {
  const letters = [..."asdfjkle"];
  const isVowel = (ch: string) => "aeiou".includes(ch);

  it("gives the same words for the same seed", () => {
    expect(pseudoWords(letters, createRng("p"), 30)).toEqual(pseudoWords(letters, createRng("p"), 30));
    expect(pseudoWords(letters, createRng("p"), 30)).not.toEqual(pseudoWords(letters, createRng("q"), 30));
  });

  it("returns the requested number of words, 3 to 5 letters long by default", () => {
    const out = pseudoWords(letters, createRng(1), 300);
    expect(out).toHaveLength(300);
    expect(new Set(out.map((w) => w.length))).toEqual(new Set([3, 4, 5]));
  });

  it("uses only the allowed letters", () => {
    for (const w of pseudoWords(letters, createRng(2), 300)) for (const ch of w) expect(letters).toContain(ch);
  });

  it("alternates consonants and vowels so the words can be said aloud", () => {
    for (const w of pseudoWords(letters, createRng(3), 300)) {
      for (let i = 1; i < w.length; i++) expect(isVowel(w[i])).not.toBe(isVowel(w[i - 1]));
    }
  });

  it("honours a length range", () => {
    const out = pseudoWords(letters, createRng(4), 200, { minLength: 2, maxLength: 7 });
    expect(new Set(out.map((w) => w.length))).toEqual(new Set([2, 3, 4, 5, 6, 7]));
    for (const w of pseudoWords(letters, createRng(4), 50, { minLength: 4, maxLength: 4 })) expect(w).toHaveLength(4);
  });

  it("puts a required letter in every word and still alternates", () => {
    for (const must of ["e", "k"]) {
      for (const w of pseudoWords(letters, createRng(5), 200, { mustInclude: must })) {
        expect(w).toContain(must);
        for (let i = 1; i < w.length; i++) expect(isVowel(w[i])).not.toBe(isVowel(w[i - 1]));
      }
    }
  });

  it("uses a required character even when it is not in the allowed list", () => {
    for (const w of pseudoWords([..."asdf"], createRng(6), 50, { mustInclude: "o" })) expect(w).toContain("o");
  });

  it("puts a required punctuation mark at the end, inside the length range", () => {
    for (const w of pseudoWords(letters, createRng(7), 100, { mustInclude: ";" })) {
      expect(w).toMatch(/^[asdfjkle]{2,4};$/);
    }
  });

  it("starts the word with a required capital letter", () => {
    for (const w of pseudoWords(letters, createRng(8), 100, { mustInclude: "K" })) {
      expect(w).toMatch(/^K[asdfjkle]{2,4}$/);
      // K is a consonant, so a vowel follows.
      expect(isVowel(w[1])).toBe(true);
    }
  });

  it("falls back to plain letter groups when no vowel is available", () => {
    const keys = [..."fjdk"];
    const out = pseudoWords(keys, createRng(9), 200, { mustInclude: "k" });
    expect(out).toHaveLength(200);
    for (const w of out) {
      expect(w).toMatch(/^[fjdk]{3,5}$/);
      expect(w).toContain("k");
      // Still no letter three times running.
      expect(w).not.toMatch(/(.)\1\1/);
    }
  });

  it("treats y as the vowel when it is the only one", () => {
    for (const w of pseudoWords([..."tyr"], createRng(10), 50)) {
      for (let i = 1; i < w.length; i++) expect(w[i] === "y").not.toBe(w[i - 1] === "y");
    }
  });

  it("builds from whatever characters there are when none is a letter", () => {
    for (const w of pseudoWords([..."4567"], createRng(11), 50)) expect(w).toMatch(/^[4567]{3,5}$/);
  });

  it("avoids rude letter combinations", () => {
    // With only s, e and x, consonant-vowel-consonant gives ses, sex, xes or xex:
    // one word in four would be rude if nothing filtered it.
    const out = pseudoWords([..."sex"], createRng(12), 300, { minLength: 3, maxLength: 3 });
    expect(out).toHaveLength(300);
    for (const w of out) expect(isCleanWord(w)).toBe(true);
  });

  it("returns nothing when there is nothing to build from", () => {
    expect(pseudoWords([], createRng(1), 5)).toEqual([]);
    expect(pseudoWords(letters, createRng(1), 0)).toEqual([]);
  });
});

describe("isCleanWord", () => {
  it("rejects strings that contain a rude word and accepts ordinary ones", () => {
    expect(isCleanWord("sad")).toBe(true);
    expect(isCleanWord("fjdk")).toBe(true);
    expect(isCleanWord("sex")).toBe(false);
    expect(isCleanWord("aSEXa")).toBe(false);
  });
});

describe("oneHandWords", () => {
  const left = new Set("qwertasdfgzxcvb");
  const right = new Set("yuiophjklnm");
  const pool = ["was", "were", "street", "you", "pop", "the", "and", "world", "a", "hi", "them", "look", "people", "it's", "Dad"];

  it("sorts words by the hand that types them", () => {
    const out = oneHandWords(pool, left, right);
    // w-a-s, w-e-r-e, s-t-r-e-e-t and d-a-d are all left-hand letters.
    expect(out.left).toEqual(["was", "were", "street", "Dad"]);
    // y-o-u, p-o-p, h-i, l-o-o-k are all right-hand letters.
    expect(out.right).toEqual(["you", "pop", "hi", "look"]);
    // t(L) h(R) e(L) · a(L) n(R) d(L) · w(L) o(R) r(L) l(R) d(L) · t(L) h(R) e(L) m(R).
    expect(out.alternating).toEqual(["the", "and", "world", "them"]);
  });

  it("leaves out one-letter words, mixed words and words with other characters", () => {
    const out = oneHandWords(pool, left, right);
    const all = [...out.left, ...out.right, ...out.alternating];
    // "a" is one letter; "people" has p-e (R-L) then o-p (R-R); "it's" has an apostrophe.
    for (const w of ["a", "people", "it's"]) expect(all).not.toContain(w);
  });

  it("is also exported as weightedByHand", () => {
    expect(weightedByHand).toBe(oneHandWords);
  });
});
