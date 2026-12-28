import { describe, expect, it } from "vitest";
import {
  accuracyScore,
  chooseWords,
  explain,
  isMastered,
  keyWpm,
  pickFocus,
  scoreWord,
  speedScore,
  strength,
  targetMs,
  updateKeyStat,
  weakestPair,
  weight,
  type ChooseWordsOptions,
  type KeyStat,
} from "./adaptive";
import { createRng } from "./rng";

/** An arbitrary "now" (epoch ms) and one day in ms. */
const NOW = 1_800_000_000_000;
const DAY = 86_400_000;

/** A well-practised key seen just now. At 40 WPM the target is 300 ms per key. */
function stat(emaMs: number | null, emaErr: number, n = 50, lastSeen = NOW): KeyStat {
  return { n, emaMs, emaErr, lastSeen };
}

/** Fast and accurate: speed score 300/250 = 1.2 (capped at 1), accuracy 1 -> strength 1. */
const STRONG = stat(250, 0);

describe("updateKeyStat", () => {
  it("follows a hand-worked sequence", () => {
    // 1. First ever press, right, no usable time (first keystroke of a session).
    //    n = 1, alpha = max(0.1, 1/1) = 1. emaErr = 0. emaMs stays unset.
    let s = updateKeyStat(undefined, { ms: null, correct: true }, 1000);
    expect(s).toEqual({ n: 1, emaMs: null, emaErr: 0, lastSeen: 1000 });

    // 2. Right in 300 ms. n = 2, alpha = 1/2. emaErr = 0 + 0.5 * (0 - 0) = 0.
    //    This is the first timed right press, so it sets emaMs = 300.
    s = updateKeyStat(s, { ms: 300, correct: true }, 2000);
    expect(s).toEqual({ n: 2, emaMs: 300, emaErr: 0, lastSeen: 2000 });

    // 3. Wrong. n = 3, alpha = 1/3. emaErr = 0 + (1/3) * (1 - 0) = 1/3. emaMs untouched.
    s = updateKeyStat(s, { ms: null, correct: false }, 3000);
    expect(s.n).toBe(3);
    expect(s.emaErr).toBeCloseTo(1 / 3, 12);
    expect(s.emaMs).toBe(300);

    // 4. Right in 200 ms. n = 4, alpha = 1/4.
    //    emaErr = 1/3 + 0.25 * (0 - 1/3) = 0.25.  emaMs = 300 + 0.25 * (200 - 300) = 275.
    s = updateKeyStat(s, { ms: 200, correct: true }, 4000);
    expect(s.n).toBe(4);
    expect(s.emaErr).toBeCloseTo(0.25, 12);
    expect(s.emaMs).toBeCloseTo(275, 9);

    // 5. Wrong, and the time that came with it must be ignored. n = 5, alpha = 1/5.
    //    emaErr = 0.25 + 0.2 * (1 - 0.25) = 0.4 (two wrong out of five). emaMs stays 275.
    s = updateKeyStat(s, { ms: 900, correct: false }, 5000);
    expect(s.n).toBe(5);
    expect(s.emaErr).toBeCloseTo(0.4, 12);
    expect(s.emaMs).toBeCloseTo(275, 9);
    expect(s.lastSeen).toBe(5000);
  });

  it("never lets alpha fall below 0.1", () => {
    // n becomes 21, 1/21 = 0.048 -> alpha = 0.1.
    // emaErr = 0.1 + 0.1 * (0 - 0.1) = 0.09.  emaMs = 300 + 0.1 * (200 - 300) = 290.
    const s = updateKeyStat(stat(300, 0.1, 20), { ms: 200, correct: true }, NOW + 5);
    expect(s.n).toBe(21);
    expect(s.emaErr).toBeCloseTo(0.09, 12);
    expect(s.emaMs).toBeCloseTo(290, 9);
    expect(s.lastSeen).toBe(NOW + 5);
  });

  it("leaves the speed alone for a right press with no usable time", () => {
    // n = 21, alpha = 0.1: emaErr = 0.2 + 0.1 * (0 - 0.2) = 0.18.
    const s = updateKeyStat(stat(300, 0.2, 20), { ms: null, correct: true }, NOW);
    expect(s.emaMs).toBe(300);
    expect(s.emaErr).toBeCloseTo(0.18, 12);
  });

  it("does not change the stat it was given", () => {
    const before = stat(300, 0.1, 20);
    updateKeyStat(before, { ms: 200, correct: false }, NOW + 1);
    expect(before).toEqual(stat(300, 0.1, 20));
  });
});

describe("speed and accuracy scores", () => {
  it("turns a target speed into a time per key", () => {
    // 40 WPM = 200 characters a minute = 60000 / 200 = 300 ms each.
    expect(targetMs(40)).toBe(300);
    // 35 WPM = 175 characters a minute = 342.857 ms each.
    expect(targetMs(35)).toBeCloseTo(342.857, 3);
  });

  it("turns a key's time into WPM", () => {
    // 300 ms per key = 200 keys a minute = 40 WPM.
    expect(keyWpm(stat(300, 0))).toBe(40);
    // 600 ms per key = 100 keys a minute = 20 WPM.
    expect(keyWpm(stat(600, 0))).toBe(20);
    expect(keyWpm(stat(null, 0))).toBeNull();
  });

  it("scores speed as target time over actual time", () => {
    expect(speedScore(stat(300, 0), 40)).toBe(1); // 300 / 300
    expect(speedScore(stat(600, 0), 40)).toBe(0.5); // 300 / 600
    expect(speedScore(stat(150, 0), 40)).toBe(2); // 300 / 150: faster than the target
    expect(speedScore(stat(null, 0), 40)).toBe(0);
  });

  it("scores accuracy as one minus the error rate", () => {
    expect(accuracyScore(stat(300, 0.04))).toBeCloseTo(0.96, 12);
    expect(accuracyScore(stat(300, 1))).toBe(0);
  });

  it("multiplies capped speed by accuracy for strength", () => {
    expect(strength(stat(600, 0.1), 40)).toBeCloseTo(0.45, 12); // 0.5 * 0.9
    expect(strength(stat(150, 0.1), 40)).toBeCloseTo(0.9, 12); // speed 2 capped at 1, * 0.9
    expect(strength(stat(null, 0), 40)).toBe(0); // never timed
    expect(strength(undefined, 40)).toBe(0);
  });
});

describe("isMastered", () => {
  it("needs 20 attempts, target speed and 95% accuracy", () => {
    // Exactly on every bar: n 20, speed 300/300 = 1, accuracy 1 - 0.05 = 0.95.
    expect(isMastered(stat(300, 0.05, 20), 40)).toBe(true);
    expect(isMastered(stat(300, 0.05, 19), 40)).toBe(false); // one attempt short
    expect(isMastered(stat(301, 0.05, 20), 40)).toBe(false); // speed 0.997
    expect(isMastered(stat(300, 0.06, 20), 40)).toBe(false); // accuracy 0.94
    expect(isMastered(stat(null, 0, 20), 40)).toBe(false); // never timed
    expect(isMastered(undefined, 40)).toBe(false);
  });

  it("depends on the target speed", () => {
    // 350 ms per key is 34.3 WPM: enough for a 30 WPM target (400 ms), not for 40 WPM (300 ms).
    expect(isMastered(stat(350, 0.02), 30)).toBe(true);
    expect(isMastered(stat(350, 0.02), 40)).toBe(false);
  });

  it("keeps a mastered key until it clearly slips, then asks for the full bar again", () => {
    let mastered = false;

    mastered = isMastered(stat(300, 0.05), 40, mastered); // speed 1.00, accuracy 0.95: earned
    expect(mastered).toBe(true);

    mastered = isMastered(stat(350, 0.08), 40, mastered); // speed 300/350 = 0.857, accuracy 0.92: kept
    expect(mastered).toBe(true);

    mastered = isMastered(stat(360, 0.08), 40, mastered); // speed 300/360 = 0.833 < 0.85: lost
    expect(mastered).toBe(false);

    mastered = isMastered(stat(350, 0.08), 40, mastered); // back in the band, but the band only keeps
    expect(mastered).toBe(false);

    mastered = isMastered(stat(290, 0.04), 40, mastered); // speed 1.03, accuracy 0.96: earned again
    expect(mastered).toBe(true);
  });

  it("loses mastery below 90% accuracy, not at it", () => {
    expect(isMastered(stat(300, 0.1), 40, true)).toBe(true); // accuracy exactly 0.90
    expect(isMastered(stat(300, 0.11), 40, true)).toBe(false); // accuracy 0.89
    expect(isMastered(stat(300, 0.1), 40, false)).toBe(false); // 0.90 does not earn it
  });
});

describe("weight", () => {
  it("is 4 for a key never seen", () => {
    expect(weight(undefined, 40, NOW)).toBe(4);
  });

  it("is 1 for a strong key seen just now", () => {
    // strength 1 -> 1 + 3 * 0 + 0.
    expect(weight(STRONG, 40, NOW)).toBe(1);
  });

  it("grows as strength falls", () => {
    // strength 0.45 -> 1 + 3 * 0.55 = 2.65.
    expect(weight(stat(600, 0.1), 40, NOW)).toBeCloseTo(2.65, 12);
  });

  it("adds up to 1 for a key not seen for a week", () => {
    // 3.5 days: 2.65 + 3.5 / 7 = 3.15.
    expect(weight(stat(600, 0.1, 50, NOW - 3.5 * DAY), 40, NOW)).toBeCloseTo(3.15, 12);
    // 30 days: the extra is capped at 1 -> 3.65.
    expect(weight(stat(600, 0.1, 50, NOW - 30 * DAY), 40, NOW)).toBeCloseTo(3.65, 12);
  });

  it("ignores a last-seen time in the future", () => {
    expect(weight(stat(600, 0.1, 50, NOW + DAY), 40, NOW)).toBeCloseTo(2.65, 12);
  });
});

describe("pickFocus", () => {
  it("picks the weakest key that is not mastered", () => {
    const stats = {
      a: STRONG, // mastered
      b: stat(600, 0.1), // strength 0.5 * 0.9 = 0.45
      c: stat(1200, 0.5), // strength 0.25 * 0.5 = 0.125
    };
    expect(pickFocus(["a", "b", "c"], stats, 40)).toBe("c");
  });

  it("breaks a tie on strength with fewer attempts", () => {
    const stats = {
      b: stat(600, 0.1, 40), // strength 0.45, 40 attempts
      c: stat(600, 0.1, 12), // strength 0.45, 12 attempts
      d: stat(600, 0.1, 30), // strength 0.45, 30 attempts
    };
    expect(pickFocus(["b", "c", "d"], stats, 40)).toBe("c");
    expect(pickFocus(["d", "c", "b"], stats, 40)).toBe("c");
  });

  it("puts a key never typed ahead of one only ever typed wrong", () => {
    // Both have strength 0; the unseen key has 0 attempts against 3.
    const stats = { a: stat(null, 1, 3) };
    expect(pickFocus(["a", "z"], stats, 40)).toBe("z");
  });

  it("takes the earlier key when strength and attempts are both equal", () => {
    expect(pickFocus(["q", "w", "e"], {}, 40)).toBe("q");
    expect(pickFocus(["e", "w", "q"], {}, 40)).toBe("e");
  });

  it("never picks a mastered key, however the others compare", () => {
    // b is fast and accurate but has only 10 attempts, so it is not mastered yet.
    const stats = { a: STRONG, b: stat(250, 0, 10) };
    expect(pickFocus(["a", "b"], stats, 40)).toBe("b");
  });

  it("returns null when every key is mastered, or there are none", () => {
    expect(pickFocus(["a", "b"], { a: STRONG, b: STRONG }, 40)).toBeNull();
    expect(pickFocus([], {}, 40)).toBeNull();
  });
});

describe("explain", () => {
  it("says a key has not been practised enough", () => {
    expect(explain("r", undefined, 35)).toBe("R: not practised enough yet.");
    expect(explain("r", stat(250, 0, 19), 35)).toBe("R: not practised enough yet.");
  });

  it("gives the speed to aim for when accuracy is fine", () => {
    // 384 ms per key = 60000 / 384 / 5 = 31.25 WPM, shown as 31. Accuracy 1 - 0.04 = 96%.
    expect(explain("r", stat(384, 0.04), 35)).toBe("R: 31 WPM, 96% accuracy. Aim for 35 WPM.");
  });

  it("puts accuracy first when it is under 95%", () => {
    // Accuracy 1 - 0.12 = 88%, whatever the speed.
    expect(explain("r", stat(250, 0.12), 35)).toBe("R: accuracy is 88%. Slow down until it is above 95%.");
  });

  it("rounds down, so it never shows a goal as already reached", () => {
    // 343 ms = 34.99 WPM against a 35 WPM target (342.86 ms): not there yet, shown as 34.
    expect(explain("r", stat(343, 0.04), 35)).toBe("R: 34 WPM, 96% accuracy. Aim for 35 WPM.");
    // Accuracy 94.9% is under the bar: shown as 94, not 95.
    expect(explain("r", stat(250, 0.051), 35)).toBe("R: accuracy is 94%. Slow down until it is above 95%.");
  });

  it("says when a key is mastered", () => {
    // 300 ms = 40 WPM against a 35 WPM target, accuracy 98%, 50 attempts.
    expect(explain("r", stat(300, 0.02), 35)).toBe("R: mastered.");
  });

  it("agrees with the stored mastery flag inside the keep band", () => {
    // Speed 342.86 / 380 = 0.90 and accuracy 0.92: kept if it was mastered, not earned otherwise.
    expect(explain("r", stat(380, 0.08), 35, true)).toBe("R: mastered.");
    expect(explain("r", stat(380, 0.08), 35)).toBe("R: accuracy is 92%. Slow down until it is above 95%.");
  });

  it("still helps when no press has been timed", () => {
    expect(explain("r", stat(null, 0.02), 35)).toBe("R: 98% accuracy. Aim for 35 WPM.");
  });

  it("names keys the way they are printed or spoken", () => {
    expect(explain(" ", undefined, 35)).toBe("Space: not practised enough yet.");
    expect(explain("\n", undefined, 35)).toBe("Enter: not practised enough yet.");
    expect(explain("R", undefined, 35)).toBe("Capital R: not practised enough yet.");
    expect(explain(";", undefined, 35)).toBe(";: not practised enough yet.");
    expect(explain("th", undefined, 35)).toBe("TH: not practised enough yet.");
  });
});

describe("weakestPair", () => {
  it("picks the lowest strength among pairs with at least 5 attempts", () => {
    const pairs = {
      er: stat(300, 0.1, 8), // strength 0.9
      th: stat(600, 0.1, 10), // strength 0.45
      he: stat(null, 1, 4), // strength 0, but only 4 attempts
    };
    expect(weakestPair(pairs, 40)).toBe("th");
  });

  it("returns null when no pair has 5 attempts", () => {
    expect(weakestPair({ he: stat(null, 1, 4) }, 40)).toBeNull();
    expect(weakestPair({}, 40)).toBeNull();
  });

  it("can be limited to pairs that are available", () => {
    const pairs = { th: stat(600, 0.1, 10), er: stat(300, 0.1, 8) };
    expect(weakestPair(pairs, 40, (p) => p !== "th")).toBe("er");
    expect(weakestPair(pairs, 40, () => false)).toBeNull();
  });

  it("breaks ties by fewer attempts, then alphabetically, whatever the object order", () => {
    expect(weakestPair({ th: stat(600, 0.1, 10), er: stat(600, 0.1, 6) }, 40)).toBe("er");
    expect(weakestPair({ th: stat(600, 0.1, 10), an: stat(600, 0.1, 10) }, 40)).toBe("an");
    expect(weakestPair({ an: stat(600, 0.1, 10), th: stat(600, 0.1, 10) }, 40)).toBe("an");
  });
});

describe("scoreWord", () => {
  // t never seen: 4.  h strong: 1.  e strength 0.45: 2.65.
  const keyStats = { h: STRONG, e: stat(600, 0.1) };
  const base = { keyStats, targetWpm: 40, now: NOW, focus: null, pair: null };

  it("is the mean weight of the word's letters", () => {
    expect(scoreWord("the", base)).toBeCloseTo(2.55, 12); // (4 + 1 + 2.65) / 3
    expect(scoreWord("tee", base)).toBeCloseTo(3.1, 12); // (4 + 2.65 + 2.65) / 3
  });

  it("adds 1 for the focus key and 0.5 for the weak pair", () => {
    expect(scoreWord("the", { ...base, focus: "h" })).toBeCloseTo(3.55, 12);
    expect(scoreWord("the", { ...base, pair: "th" })).toBeCloseTo(3.05, 12);
    expect(scoreWord("the", { ...base, focus: "h", pair: "th" })).toBeCloseTo(4.05, 12);
    // "tee" has neither the letter h nor the pair th.
    expect(scoreWord("tee", { ...base, focus: "h", pair: "th" })).toBeCloseTo(3.1, 12);
  });
});

/** 30 words that use only a s d f j k l e. Five of them contain k. */
const HOME = [
  "ask", "sad", "lad", "fall", "all", "dad", "flask", "salad", "lass", "alas",
  "add", "desk", "sale", "safe", "lake", "seal", "lead", "deal", "fake", "jade",
  "leaf", "elf", "sell", "fell", "feel", "seed", "feed", "less", "eel", "see",
];
/** Words that need letters outside that set. */
const OTHER = ["the", "quick", "brown", "point", "right", "month", "hour", "trip", "music", "young"];

function opts(over: Partial<ChooseWordsOptions> = {}): ChooseWordsOptions {
  return {
    pool: HOME,
    allowed: null,
    count: 20,
    keyStats: {},
    pairStats: {},
    focus: null,
    targetWpm: 40,
    now: NOW,
    rng: createRng(1),
    ...over,
  };
}

function countWith(words: readonly string[], part: string): number {
  return words.filter((w) => w.includes(part)).length;
}

function hasRepeat(words: readonly string[]): boolean {
  return words.some((w, i) => i > 0 && w === words[i - 1]);
}

describe("chooseWords", () => {
  it("returns the number of words asked for", () => {
    expect(chooseWords(opts({ count: 37 }))).toHaveLength(37);
    expect(chooseWords(opts({ count: 0 }))).toEqual([]);
  });

  it("uses only words made of allowed letters", () => {
    const allowed = new Set("asdfjkle");
    const words = chooseWords(opts({ pool: [...OTHER, ...HOME], allowed, count: 200 }));
    expect(words).toHaveLength(200);
    for (const w of words) expect(HOME).toContain(w);
  });

  it("uses the whole pool when no letters are given", () => {
    const words = chooseWords(opts({ pool: [...OTHER, ...HOME], allowed: null, count: 200 }));
    expect(words.some((w) => OTHER.includes(w))).toBe(true);
    expect(words.some((w) => HOME.includes(w))).toBe(true);
  });

  it("puts the focus key in at least 60% of the words", () => {
    // Only 5 of the 30 words contain k, so chance alone would give far less than 60%.
    for (const count of [1, 5, 7, 10, 25, 50]) {
      for (let seed = 1; seed <= 20; seed++) {
        const words = chooseWords(opts({ count, focus: "k", rng: createRng(seed) }));
        expect(words).toHaveLength(count);
        // 60% rounded up: 1 -> 1, 5 -> 3, 7 -> 5, 10 -> 6, 25 -> 15, 50 -> 30.
        expect(countWith(words, "k")).toBeGreaterThanOrEqual(Math.ceil((count * 3) / 5));
      }
    }
  });

  it("keeps the 60% share at every point along the list", () => {
    // A drill may be left early, so the first n words must already hold the share.
    const words = chooseWords(opts({ count: 60, focus: "k", rng: createRng(7) }));
    for (let n = 1; n <= words.length; n++) {
      expect(countWith(words.slice(0, n), "k")).toBeGreaterThanOrEqual(Math.ceil((n * 3) / 5));
    }
  });

  it("still fills the list when no word contains the focus key", () => {
    const words = chooseWords(opts({ count: 30, focus: "z" }));
    expect(words).toHaveLength(30);
    expect(countWith(words, "z")).toBe(0);
  });

  it("never gives the same word twice in a row", () => {
    for (let seed = 1; seed <= 20; seed++) {
      expect(hasRepeat(chooseWords(opts({ count: 100, focus: "k", rng: createRng(seed) })))).toBe(false);
    }
    // With two words there is only one way to avoid a repeat: take turns.
    const two = chooseWords(opts({ pool: ["ask", "sad"], count: 40 }));
    expect(two).toHaveLength(40);
    expect(hasRepeat(two)).toBe(false);
  });

  it("puts the no-repeat rule ahead of the focus share", () => {
    // "ask" is the only word with k. It cannot follow itself, so the most that fits
    // in 10 words is every other one: 5, not the usual 6.
    const words = chooseWords(opts({ pool: ["ask", "sad", "lad"], count: 10, focus: "k" }));
    expect(words).toHaveLength(10);
    expect(hasRepeat(words)).toBe(false);
    expect(countWith(words, "k")).toBe(5);
  });

  it("stops rather than repeat when there is a single word", () => {
    expect(chooseWords(opts({ pool: ["ask"], count: 5 }))).toEqual(["ask"]);
  });

  it("does not start with the word shown just before", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const words = chooseWords(opts({ pool: ["ask", "sad"], count: 4, previous: "ask", rng: createRng(seed) }));
      expect(words).toEqual(["sad", "ask", "sad", "ask"]);
    }
  });

  it("gives the same words for the same seed", () => {
    const pick = (seed: number) =>
      chooseWords(opts({ pool: [...HOME, ...OTHER], count: 50, focus: "k", rng: createRng(seed) }));
    expect(pick(42)).toEqual(pick(42));
    expect(pick(42)).not.toEqual(pick(43));
  });

  it("favours words made of weak letters", () => {
    const strongWords = ["sad", "add", "dad", "ads", "as", "dads", "adds", "sass"];
    const weakWords = ["not", "tin", "ton", "tint", "onto", "into", "noon", "inn"];
    const pool = [...strongWords, ...weakWords];
    const share = (keyStats: Record<string, KeyStat>) => {
      const words = chooseWords(opts({ pool, keyStats, count: 500, rng: createRng(3) }));
      return words.filter((w) => weakWords.includes(w)).length / words.length;
    };
    // a, s, d strong (weight 1); o, n, t, i never seen (weight 4). A weak word scores 4 against 1,
    // so with half of the 20 candidates weak it wins about 4 / (4 + 1) = 80% of the time.
    expect(share({ a: STRONG, s: STRONG, d: STRONG })).toBeGreaterThan(0.7);
    // Nothing known: every letter weighs 4, every word scores the same, about half each.
    const even = share({});
    expect(even).toBeGreaterThan(0.4);
    expect(even).toBeLessThan(0.6);
  });

  it("favours words with the weakest letter pair", () => {
    const withTh = ["the", "then", "that", "this", "than", "them", "they", "thin"];
    const without = ["ten", "net", "hen", "hit", "hat", "sit", "man", "any"];
    const pool = [...withTh, ...without];
    // Every letter is strong, so each word scores 1, or 1.5 with the pair.
    const keyStats: Record<string, KeyStat> = {};
    for (const ch of "thenaismy") keyStats[ch] = STRONG;
    const share = (pairStats: Record<string, KeyStat>) => {
      const words = chooseWords(opts({ pool, keyStats, pairStats, count: 1000, rng: createRng(5) }));
      return countWith(words, "th") / words.length;
    };
    // Half of the candidates have the pair: about 1.5 / (1.5 + 1) = 60% of picks, against 50% without it.
    expect(share({ th: stat(600, 0.1, 10) })).toBeGreaterThan(0.55);
    // A pair with fewer than 5 attempts gives no bonus.
    expect(share({ th: stat(600, 0.1, 4) })).toBeLessThan(0.55);
    // "qu" is weaker still, but no word here has it, so the bonus goes to "th".
    expect(share({ qu: stat(null, 1, 10), th: stat(600, 0.1, 10) })).toBeGreaterThan(0.55);
  });

  describe("with a small pool", () => {
    /** Only 11 of the 30 words avoid the letter e. */
    const allowed = new Set("asdfjkl");
    const real = HOME.filter((w) => !w.includes("e"));
    const drills = ["fjfj", "dkdk", "slsl", "jfjf", "kdkd"];

    it("tops the pool up from the fallback when under 15 words fit", () => {
      const asked: number[] = [];
      const fallback = (n: number) => {
        asked.push(n);
        return drills;
      };
      const words = chooseWords(opts({ allowed, count: 80, fallback }));
      expect(real).toHaveLength(11);
      expect(asked).toEqual([80]);
      expect(words).toHaveLength(80);
      for (const w of words) expect([...real, ...drills]).toContain(w);
      expect(words.some((w) => drills.includes(w))).toBe(true);
      expect(words.some((w) => real.includes(w))).toBe(true);
    });

    it("drops fallback words that use other letters", () => {
      const words = chooseWords(opts({ allowed, count: 80, fallback: () => ["quiz", ...drills] }));
      expect(words).not.toContain("quiz");
    });

    it("leaves the fallback alone when 15 or more words fit", () => {
      let calls = 0;
      const fallback = () => {
        calls++;
        return drills;
      };
      const words = chooseWords(opts({ allowed: new Set("asdfjkle"), count: 80, fallback }));
      expect(calls).toBe(0);
      for (const w of words) expect(HOME).toContain(w);
    });

    it("works from the fallback alone when no pool word fits", () => {
      const words = chooseWords(opts({ allowed: new Set("fjdk"), count: 20, fallback: () => drills }));
      expect(words).toHaveLength(20);
      for (const w of words) expect(["fjfj", "dkdk", "jfjf", "kdkd"]).toContain(w);
    });

    it("makes do with the pool when there is no fallback", () => {
      const words = chooseWords(opts({ allowed, count: 40 }));
      expect(words).toHaveLength(40);
      for (const w of words) expect(real).toContain(w);
    });

    it("returns nothing when no word fits and there is no fallback", () => {
      expect(chooseWords(opts({ allowed: new Set("xz"), count: 10 }))).toEqual([]);
    });
  });

  describe("with a focus key that no pool word contains", () => {
    /** 29 real words fit a s d f j k l e, far more than 15, but not one of them has a j. */
    const allowed = new Set("asdfjkle");
    const noJ = HOME.filter((w) => !w.includes("j"));
    const withJ = ["jej", "fja", "jak", "ljl", "sej", "dja"];

    it("asks the fallback for words, so the drill can practise the key it names", () => {
      const asked: number[] = [];
      const fallback = (n: number) => {
        asked.push(n);
        return withJ;
      };
      const words = chooseWords(opts({ pool: noJ, allowed, count: 30, focus: "j", fallback }));
      expect(noJ).toHaveLength(29);
      expect(asked).toEqual([30]);
      expect(words).toHaveLength(30);
      // 60% of 30 = 18 words with the focus key, and the share holds at every point along the list.
      expect(countWith(words, "j")).toBeGreaterThanOrEqual(18);
      for (let n = 1; n <= words.length; n++) {
        expect(countWith(words.slice(0, n), "j")).toBeGreaterThanOrEqual(Math.ceil((n * 3) / 5));
      }
      // The real words are still in the mix.
      expect(words.some((w) => noJ.includes(w))).toBe(true);
      expect(hasRepeat(words)).toBe(false);
    });

    it("takes only the fallback's words with the focus key, so the rest stay real words", () => {
      // Enough real words fit; all that is missing is the j. "fkfk" and "dsds" would only water them down.
      const fallback = () => [...withJ, "fkfk", "dsds"];
      for (let seed = 1; seed <= 10; seed++) {
        const words = chooseWords(opts({ pool: noJ, allowed, count: 60, focus: "j", fallback, rng: createRng(seed) }));
        expect(countWith(words, "j")).toBeGreaterThanOrEqual(36); // 60% of 60
        for (const w of words) expect([...noJ, ...withJ]).toContain(w);
      }
    });

    it("asks the fallback too when the focus key only ever begins a word, where it cannot be timed", () => {
      // HOME has one word with a j, "jade". The wait before a word says nothing about the j, so a drill
      // of "jade" alone would never find out how fast it is typed.
      const words = chooseWords(opts({ allowed, count: 60, focus: "j", fallback: () => withJ }));
      expect(HOME.filter((w) => w.includes("j"))).toEqual(["jade"]);
      expect(words.some((w) => w.indexOf("j", 1) > 0)).toBe(true);
      for (const w of words) expect([...HOME, ...withJ]).toContain(w);
    });

    it("leaves the fallback alone when some pool word has the focus key inside", () => {
      let calls = 0;
      const fallback = () => {
        calls++;
        return withJ;
      };
      // Over 30 words fit and "fjel" has a j after its first letter: nothing is missing.
      const pool = [...HOME, "fjel"];
      const words = chooseWords(opts({ pool, allowed, count: 30, focus: "j", fallback }));
      expect(calls).toBe(0);
      for (const w of words) expect(pool).toContain(w);
    });

    it("leaves the fallback alone when there is no focus key", () => {
      let calls = 0;
      const fallback = () => {
        calls++;
        return withJ;
      };
      chooseWords(opts({ pool: noJ, allowed, count: 30, focus: null, fallback }));
      expect(calls).toBe(0);
    });

    it("makes do with the pool when the fallback has no word with the key either", () => {
      const words = chooseWords(opts({ pool: noJ, allowed, count: 30, focus: "j", fallback: () => ["fkfk", "dsds"] }));
      expect(words).toHaveLength(30);
      expect(countWith(words, "j")).toBe(0);
    });
  });
});
