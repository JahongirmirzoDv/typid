import { describe, expect, it } from "vitest";
import words1k from "@/content/words/en-1k.json";
import type { KeyStat } from "@/engine/adaptive";
import {
  ACCURACY_GATE,
  DRILL_WORDS,
  allMastered,
  buildDrill,
  chooseFocus,
  keysInPlay,
  nextMastered,
  summarizeDrill,
  toneOf,
  type DrillInput,
} from "./drill";

// At a 30 wpm target a key should take 60000 / (30 * 5) = 400 ms.
const TARGET = 30;
const stat = (emaMs: number | null, emaErr = 0, n = 30): KeyStat => ({ n, emaMs, emaErr, lastSeen: 0 });

const input = (over: Partial<DrillInput> = {}): DrillInput => ({
  pool: words1k,
  keys: [..."asdfjklei"],
  keyStats: {},
  pairStats: {},
  focus: "e",
  targetWpm: TARGET,
  now: 1_700_000_000_000,
  seed: "drill-1",
  ...over,
});

describe("keysInPlay", () => {
  it("is the letters the course has taught, in the order they were taught", () => {
    expect(keysInPlay(["f", "j", "d", "k", ";", "F", "4", " "], false)).toEqual(["f", "j", "d", "k"]);
  });

  it("is every letter when All keys is on", () => {
    expect(keysInPlay(["f", "j"], true).join("")).toBe("abcdefghijklmnopqrstuvwxyz");
  });

  it("is empty for someone who has learned no letters yet", () => {
    expect(keysInPlay([" "], false)).toEqual([]);
  });
});

describe("toneOf", () => {
  it("goes from weak to strong with the key's strength", () => {
    expect(toneOf(undefined, TARGET)).toBe("none");
    expect(toneOf(stat(null, 0, 0), TARGET)).toBe("none");
    // 400 / 800 = 0.5
    expect(toneOf(stat(800), TARGET)).toBe("weak");
    // 400 / 500 = 0.8
    expect(toneOf(stat(500), TARGET)).toBe("ok");
    // On target and always right: 1
    expect(toneOf(stat(400), TARGET)).toBe("good");
    // Fast but wrong one time in two: 1 * 0.5 = 0.5
    expect(toneOf(stat(300, 0.5), TARGET)).toBe("weak");
  });
});

describe("buildDrill", () => {
  it("makes about thirty real words from the keys in play", () => {
    const drill = buildDrill(input());
    expect(drill.words).toHaveLength(DRILL_WORDS);
    for (const w of drill.words) {
      expect(words1k).toContain(w);
      expect(w).toMatch(/^[asdfjklei]+$/);
    }
    expect(drill.tokens.map((t) => t.text)).toEqual(drill.words);
    expect(drill.tokens.at(-1)?.sep).toBe("");
  });

  it("puts the focus key in at least six words of every ten", () => {
    const drill = buildDrill(input({ focus: "k" }));
    // 60% of 30 = 18
    expect(drill.words.filter((w) => w.includes("k")).length).toBeGreaterThanOrEqual(18);
  });

  it("never gives the same word twice running, and does not open with the last word of the drill before", () => {
    const first = buildDrill(input());
    for (let i = 1; i < first.words.length; i++) expect(first.words[i]).not.toBe(first.words[i - 1]);
    const again = buildDrill(input({ previous: first.words[0] }));
    expect(again.words[0]).not.toBe(first.words[0]);
  });

  it("gives the same drill for the same seed and another for a new one", () => {
    expect(buildDrill(input()).words).toEqual(buildDrill(input()).words);
    expect(buildDrill(input({ seed: "drill-2" })).words).not.toEqual(buildDrill(input()).words);
  });

  it("makes up letter groups when too few real words fit the keys", () => {
    const drill = buildDrill(input({ keys: ["f", "j"], focus: "j" }));
    expect(drill.words).toHaveLength(DRILL_WORDS);
    for (const w of drill.words) expect(w).toMatch(/^[fj]+$/);
    expect(drill.words.filter((w) => w.includes("j")).length).toBeGreaterThanOrEqual(18);
  });

  it("has nothing to give when no keys are in play", () => {
    expect(buildDrill(input({ keys: [], focus: null }))).toEqual({ words: [], tokens: [] });
  });
});

describe("nextMastered", () => {
  // 25 presses, 380 ms (400 / 380 = 1.05 of target), wrong 2% of the time: mastered.
  const strong = stat(380, 0.02, 25);
  // 450 ms (0.89 of target) and 92% right: not enough to earn it, enough to keep it.
  const slipping = stat(450, 0.08, 25);

  it("marks a key once it has 20 presses at target speed and 95% accuracy", () => {
    expect(nextMastered(["a", "b"], { a: strong, b: slipping }, TARGET, new Set(), true)).toEqual(["a"]);
  });

  it("lets a mastered key keep its mark through a small dip", () => {
    expect(nextMastered(["a", "b"], { a: strong, b: slipping }, TARGET, new Set(["b"]), true)).toEqual(["a", "b"]);
    // 600 ms is 0.67 of target: under 0.85, so the mark goes.
    expect(nextMastered(["b"], { b: stat(600, 0, 25) }, TARGET, new Set(["b"]), true)).toEqual([]);
  });

  it("adds no new marks after a drill where speed did not count, but still takes marks away", () => {
    expect(nextMastered(["a", "b"], { a: strong, b: stat(600, 0, 25) }, TARGET, new Set(["b"]), false)).toEqual([]);
  });
});

describe("chooseFocus", () => {
  // a: 400 / 410 = 0.98 (strong, but just short of mastered); s: 0.5; d: 0.67
  const stats = { a: stat(410), s: stat(800), d: stat(600) };
  const none = new Set<string>();

  it("is the weakest key that is not mastered or skipped", () => {
    expect(chooseFocus(["a", "s", "d"], stats, TARGET, { chosen: null, skipped: none, mastered: none })).toBe("s");
    expect(chooseFocus(["a", "s", "d"], stats, TARGET, { chosen: null, skipped: new Set(["s"]), mastered: none })).toBe("d");
    expect(chooseFocus(["a", "s", "d"], stats, TARGET, { chosen: null, skipped: none, mastered: new Set(["s", "d"]) })).toBe("a");
  });

  it("is the key the learner chose, while it is in play", () => {
    expect(chooseFocus(["a", "s", "d"], stats, TARGET, { chosen: "a", skipped: new Set(["a"]), mastered: none })).toBe("a");
    expect(chooseFocus(["a", "s", "d"], stats, TARGET, { chosen: "z", skipped: none, mastered: none })).toBe("s");
  });

  it("is nothing when every key is mastered or skipped", () => {
    expect(chooseFocus(["a", "s"], stats, TARGET, { chosen: null, skipped: new Set(["a"]), mastered: new Set(["s"]) })).toBeNull();
  });
});

describe("allMastered", () => {
  it("needs keys in play and every one of them marked", () => {
    expect(allMastered(["a", "s"], new Set(["a", "s", "d"]))).toBe(true);
    expect(allMastered(["a", "s"], new Set(["a"]))).toBe(false);
    expect(allMastered([], new Set(["a"]))).toBe(false);
  });
});

describe("summarizeDrill", () => {
  const before = { e: stat(800), t: stat(410), r: stat(500), a: stat(450, 0.02, 25) };
  const after = { e: stat(500), t: stat(410), r: stat(480), a: stat(380, 0.02, 26) };
  const base = { keys: ["e", "t", "r", "a", "q"], before, after, targetWpm: TARGET, wasMastered: new Set<string>() };

  it("lists the keys that got stronger, biggest gain first", () => {
    const s = summarizeDrill({ ...base, accuracy: 96.4, wpm: 31.6 });
    expect(s.slowDown).toBe(false);
    // e: 400/800 = 50% -> 400/500 = 80%.  a: 400/450 * 0.98 = 87% -> 100% * 0.98 = 98%.
    // r: 400/500 = 80% -> 400/480 = 83%.  t did not change; q was never typed.
    expect(s.improved).toEqual([
      { key: "e", from: 50, to: 80 },
      { key: "a", from: 87, to: 98 },
      { key: "r", from: 80, to: 83 },
    ]);
    expect(s.mastered).toEqual(["a"]);
    expect(s.newlyMastered).toEqual(["a"]);
    expect(s.message).toBe("3 keys got stronger.");
  });

  it("says to slow down under 90% accuracy and counts no speed gains", () => {
    expect(ACCURACY_GATE).toBe(90);
    const s = summarizeDrill({ ...base, accuracy: 89.9, wpm: 44 });
    expect(s.slowDown).toBe(true);
    expect(s.improved).toEqual([]);
    expect(s.newlyMastered).toEqual([]);
    expect(s.mastered).toEqual([]);
    expect(s.message).toBe("Slow down: accuracy first.");
  });

  it("counts gains at exactly 90%", () => {
    expect(summarizeDrill({ ...base, accuracy: 90, wpm: 30 }).slowDown).toBe(false);
  });

  it("has a calm word for a drill where nothing moved", () => {
    const s = summarizeDrill({ ...base, after: before, accuracy: 97, wpm: 30 });
    expect(s.improved).toEqual([]);
    expect(s.message).toBe("Steady. Keep that pace and the keys will follow.");
  });

  it("says one key in the singular", () => {
    const s = summarizeDrill({ ...base, keys: ["e"], accuracy: 97, wpm: 30 });
    expect(s.message).toBe("1 key got stronger.");
  });
});
