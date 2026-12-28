import { describe, expect, it } from "vitest";
import { qwerty } from "@/content/layouts";
import { FINGERS } from "@/content/types";
import type { KeyStat } from "@/engine/adaptive";
import {
  anyMissed,
  describeFingers,
  fingerName,
  fingerStats,
  heatTones,
  leastAccurateKeys,
  mergeStats,
  slowestKeys,
  slowestPairs,
  statsByCode,
  toneFor,
} from "./keymap";

function stat(n: number, emaMs: number | null, emaErr = 0, lastSeen = 1): KeyStat {
  return { n, emaMs, emaErr, lastSeen };
}

describe("mergeStats", () => {
  it("weighs each record by its attempts", () => {
    // ms: (10×200 + 30×400)/40 = 350. err: (10×0.1 + 30×0.02)/40 = 0.04.
    const merged = mergeStats([stat(10, 200, 0.1, 5), stat(30, 400, 0.02, 9)]);
    expect(merged?.n).toBe(40);
    expect(merged?.emaMs).toBeCloseTo(350, 9);
    expect(merged?.emaErr).toBeCloseTo(0.04, 9);
    expect(merged?.lastSeen).toBe(9);
  });

  it("times only the records that have a time", () => {
    // err: (10×1 + 30×0)/40 = 0.25; the untimed record does not slow the key down.
    const merged = mergeStats([stat(10, null, 1), stat(30, 300, 0)]);
    expect(merged?.emaMs).toBe(300);
    expect(merged?.emaErr).toBe(0.25);
  });

  it("is null for nothing, and keeps a never-timed key untimed", () => {
    expect(mergeStats([])).toBeNull();
    expect(mergeStats([stat(4, null, 1)])?.emaMs).toBeNull();
  });
});

describe("statsByCode", () => {
  it("gathers the characters of a key under its code", () => {
    const byCode = statsByCode(qwerty, {
      a: stat(30, 300),
      A: stat(10, 500),
      ";": stat(8, 250),
      " ": stat(50, 150),
      "\n": stat(5, 400),
      é: stat(9, 999),
    });
    expect(Object.keys(byCode).sort()).toEqual(["Enter", "KeyA", "Semicolon", "Space"]);
    // (30×300 + 10×500)/40 = 350.
    expect(byCode.KeyA.emaMs).toBeCloseTo(350, 9);
    expect(byCode.KeyA.n).toBe(40);
  });
});

describe("anyMissed", () => {
  it("knows of a mistake on a key with too few presses to be ranked", () => {
    const keys = { a: stat(30, 300, 0), q: stat(2, null, 0.5) };
    expect(leastAccurateKeys(keys)).toEqual([]);
    expect(anyMissed(keys)).toBe(true);
    expect(anyMissed({ a: stat(30, 300, 0) })).toBe(false);
  });
});

describe("toneFor", () => {
  // At a target of 30 wpm a key should take 60000 / (30 × 5) = 400 ms.
  it("grades speed against the target", () => {
    expect(toneFor(stat(20, 400), "speed", 30)).toBe("good"); // strength 1
    expect(toneFor(stat(20, 500), "speed", 30)).toBe("ok"); // 400/500 = 0.8
    expect(toneFor(stat(20, 800), "speed", 30)).toBe("weak"); // 0.5
    expect(toneFor(stat(20, 400, 0.4), "speed", 30)).toBe("weak"); // 1 × 0.6 accuracy
    expect(toneFor(stat(20, null, 1), "speed", 30)).toBe("weak"); // never right
    expect(toneFor(stat(20, null, 0.4), "speed", 30)).toBe("weak"); // 0.6 accuracy: weak at any speed
  });

  it("grades mistakes on their own", () => {
    expect(toneFor(stat(20, 900, 0.05), "errors", 30)).toBe("good");
    expect(toneFor(stat(20, 900, 0.08), "errors", 30)).toBe("ok");
    expect(toneFor(stat(20, 200, 0.2), "errors", 30)).toBe("weak");
  });

  it("gives no grade before five attempts", () => {
    expect(toneFor(stat(4, 200), "speed", 30)).toBe("none");
    expect(toneFor(undefined, "errors", 30)).toBe("none");
  });

  it("does not call a key slow that has never been timed", () => {
    // Capitals mostly begin words, and the first letter of a word is not timed.
    expect(toneFor(stat(20, null, 0.02), "speed", 30)).toBe("none");
    expect(toneFor(stat(20, null, 0.02), "errors", 30)).toBe("good");
  });
});

describe("heatTones", () => {
  it("grades every character key and Space, and leaves the other keys alone", () => {
    const tones = heatTones(qwerty, { f: stat(20, 400), j: stat(20, 900), " ": stat(40, 300) }, "speed", 30);
    expect(tones.KeyF).toBe("good");
    expect(tones.KeyJ).toBe("weak");
    expect(tones.Space).toBe("good");
    expect(tones.KeyQ).toBe("none");
    expect(tones.Digit1).toBe("none");
    expect(tones.ShiftLeft).toBeUndefined();
    expect(tones.Enter).toBeUndefined();
  });

  it("grades Enter once it has been typed", () => {
    expect(heatTones(qwerty, { "\n": stat(20, 400) }, "speed", 30).Enter).toBe("good");
  });
});

describe("slowestKeys and leastAccurateKeys", () => {
  const stats = {
    a: stat(20, 300, 0.02),
    b: stat(20, 500, 0.2),
    c: stat(3, 900, 0.5), // too few attempts
    d: stat(20, null, 0), // never timed, never wrong
    e: stat(20, 250, 0),
  };

  it("ranks keys by time, slowest first", () => {
    // 60000 / 500 / 5 = 24 wpm; 60000 / 300 / 5 = 40 wpm; 60000 / 250 / 5 = 48 wpm.
    expect(slowestKeys(stats, 2)).toEqual([
      { key: "b", n: 20, wpm: 24, accuracy: 80 },
      { key: "a", n: 20, wpm: 40, accuracy: 98 },
    ]);
    expect(slowestKeys(stats).map((k) => k.key)).toEqual(["b", "a", "e"]);
  });

  it("ranks keys by mistakes, leaving out keys that are never wrong", () => {
    expect(leastAccurateKeys(stats).map((k) => [k.key, k.accuracy])).toEqual([
      ["b", 80],
      ["a", 98],
    ]);
  });
});

describe("fingerStats", () => {
  it("groups keys by the finger that types them", () => {
    const fingers = fingerStats(qwerty, {
      f: stat(10, 200, 0.1),
      g: stat(30, 400, 0.02),
      j: stat(20, 300, 0),
      " ": stat(50, 150, 0),
    });
    expect(fingers.map((f) => f.finger)).toEqual([...FINGERS]);

    const leftIndex = fingers.find((f) => f.finger === "left-index");
    // 350 ms on average, so 60000 / 350 / 5 = 34.29 wpm; accuracy (1 − 0.04) × 100 = 96.
    expect(leftIndex?.n).toBe(40);
    expect(leftIndex?.wpm).toBeCloseTo(34.2857, 3);
    expect(leftIndex?.accuracy).toBeCloseTo(96, 9);
    expect(leftIndex?.keys).toEqual(["f", "g"]);

    expect(fingers.find((f) => f.finger === "right-index")?.wpm).toBe(40);
    expect(fingers.find((f) => f.finger === "left-pinky")).toEqual({
      finger: "left-pinky",
      n: 0,
      wpm: null,
      accuracy: null,
      keys: [],
    });
    // Space belongs to a thumb.
    expect(fingers.filter((f) => f.finger.endsWith("thumb")).reduce((n, f) => n + f.n, 0)).toBe(50);
  });

  it("moves 6 to the left index finger when the learner types it that way", () => {
    const stats = { "6": stat(10, 300), "^": stat(5, 600) };
    const right = fingerStats(qwerty, stats);
    expect(right.find((f) => f.finger === "right-index")?.n).toBe(15);
    const left = fingerStats(qwerty, stats, "left");
    expect(left.find((f) => f.finger === "left-index")?.n).toBe(15);
    expect(left.find((f) => f.finger === "right-index")?.n).toBe(0);
  });
});

describe("slowestPairs", () => {
  const pairs = {
    th: stat(10, 300),
    he: stat(4, 900), // too few attempts
    er: stat(6, 450),
    qu: stat(9, null),
    in: stat(12, 200),
  };

  it("ranks pairs with enough attempts, slowest first", () => {
    // 60000 / 450 / 5 = 26.67 wpm; 60000 / 300 / 5 = 40 wpm.
    const ranked = slowestPairs(pairs, 2);
    expect(ranked.map((p) => p.pair)).toEqual(["er", "th"]);
    expect(ranked[0].ms).toBe(450);
    expect(ranked[0].wpm).toBeCloseTo(26.667, 2);
    expect(ranked[0].n).toBe(6);
  });

  it("returns ten at most by default", () => {
    const many: Record<string, KeyStat> = {};
    for (let i = 0; i < 15; i++) many[`a${String.fromCharCode(98 + i)}`] = stat(10, 200 + i);
    expect(slowestPairs(many)).toHaveLength(10);
    expect(slowestPairs(many)[0].ms).toBe(214);
  });
});

describe("fingerName and describeFingers", () => {
  it("names a finger shortly", () => {
    expect(fingerName("left-pinky")).toBe("Left pinky");
    expect(fingerName("right-middle")).toBe("Right middle");
  });

  it("picks out the fastest, slowest and least accurate finger", () => {
    const fingers = fingerStats(qwerty, {
      a: stat(30, 500, 0.02), // left pinky: 24 wpm, 98%
      f: stat(30, 250, 0.1), // left index: 48 wpm, 90%
      j: stat(30, 300, 0), // right index: 40 wpm, 100%
    });
    expect(describeFingers(fingers)).toBe(
      "Your fastest finger is the left index at 48 wpm. Your slowest is the left pinky at 24 wpm. Your least accurate is the left index at 90%.",
    );
  });

  it("says less with one finger, and nothing useful with none", () => {
    expect(describeFingers(fingerStats(qwerty, { j: stat(30, 300, 0) }))).toBe(
      "Only your right index finger has been timed so far: 40 wpm at 100% accuracy.",
    );
    expect(describeFingers(fingerStats(qwerty, {}))).toBe("No finger has been timed yet.");
  });
});
