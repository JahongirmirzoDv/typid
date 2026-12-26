import { describe, expect, it } from "vitest";
import { WORDS_200 } from "@/content/words";
import type { KeyStat } from "@/engine/adaptive";
import { createRng } from "@/engine/rng";
import { weakFocus, weakSource } from "./weak";

const NOW = Date.UTC(2026, 11, 26, 12);

function stat(over: Partial<KeyStat> = {}): KeyStat {
  return { n: 40, emaMs: 300, emaErr: 0.02, lastSeen: NOW, ...over };
}

describe("weakFocus", () => {
  it("names the weakest key and says why in one sentence", () => {
    const stats = { a: stat(), s: stat({ emaErr: 0.12 }), d: stat() };
    const focus = weakFocus(["a", "s", "d"], stats, 30);
    expect(focus.key).toBe("s");
    // 1 - 0.12 = 0.88 accuracy.
    expect(focus.why).toBe("S: accuracy is 88%. Slow down until it is above 95%.");
  });

  it("looks only at letters, which are what real words are made of", () => {
    // ";" and "?" have never been typed, which would make them the weakest of all.
    const focus = weakFocus(["a", ";", "?"], { a: stat({ emaErr: 0.1 }) }, 30);
    expect(focus.key).toBe("a");
  });

  it("has no focus when every letter is mastered", () => {
    // 300 ms a key is 40 WPM, above the 30 WPM target, at 98% accuracy over 40 presses.
    const focus = weakFocus(["a", "s"], { a: stat(), s: stat() }, 30);
    expect(focus.key).toBeNull();
    expect(focus.why).toBe("Every key you know is at your target speed. This drill keeps them that way.");
  });
});

describe("weakSource", () => {
  const allowed = [..."asdfjkl;gheiru"];
  const make = (seed: string) =>
    weakSource({
      pool: WORDS_200,
      keys: allowed,
      keyStats: { r: stat({ emaErr: 0.2 }) },
      pairStats: {},
      focus: "r",
      targetWpm: 30,
      now: NOW,
      rng: createRng(seed),
    });

  it("streams real words made of the known keys", () => {
    const tokens = make("w").next(100);
    expect(tokens).toHaveLength(100);
    const ok = new Set(allowed);
    for (const t of tokens) {
      expect(t.sep).toBe(" ");
      expect([...t.text].every((ch) => ok.has(ch))).toBe(true);
    }
  });

  it("leans on the focus key", () => {
    const words = make("w")
      .next(100)
      .map((t) => t.text);
    // chooseWords promises at least 60% of the words contain the focus key.
    expect(words.filter((w) => w.includes("r")).length).toBeGreaterThanOrEqual(60);
  });

  it("does not repeat a word across the join between two batches", () => {
    const source = make("j");
    const words = [...source.next(40), ...source.next(40), ...source.next(40)].map((t) => t.text);
    for (let i = 1; i < words.length; i++) expect(words[i]).not.toBe(words[i - 1]);
  });

  it("falls back to letter groups when too few real words fit", () => {
    const source = weakSource({
      pool: WORDS_200,
      keys: ["f", "j"],
      keyStats: {},
      pairStats: {},
      focus: "f",
      targetWpm: 30,
      now: NOW,
      rng: createRng(3),
    });
    const tokens = source.next(30);
    expect(tokens).toHaveLength(30);
    expect(tokens.every((t) => /^[fj]+$/.test(t.text))).toBe(true);
  });
});
