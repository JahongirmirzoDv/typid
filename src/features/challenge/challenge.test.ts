import { describe, expect, it } from "vitest";
import { WORDS_200 } from "@/content/words";
import { computeStats } from "@/engine/stats";
import { session, type } from "@/engine/testing";
import type { TypingSession } from "@/engine/session";
import type { SessionOptions } from "@/engine/types";
import { buildSession } from "@/features/test/build";
import { decodeLink, encodeLink } from "@/lib/linkCode";
import type { TestConfig } from "@/store/settings";
import {
  MAX_POINTS,
  challengeCode,
  challengeFrom,
  challengeLink,
  pointsOf,
  progressOf,
  readChallenge,
  stepOf,
  textMark,
  type Challenge,
} from "./challenge";

const BASE: TestConfig = {
  mode: "words",
  seconds: 30,
  words: 10,
  quoteLength: "all",
  tier: "200",
  punctuation: false,
  numbers: false,
};
const RULES = { onError: "continue", backspace: "free", difficulty: "normal" } as const;

/** A typed run, as the typing area hands it over. */
function runOf(s: TypingSession) {
  const record = s.record();
  return { record, stats: computeStats(record), failed: s.status === "failed" };
}

function typed(text: string, keys: string, step: number, options: Partial<SessionOptions> = {}) {
  const s = session(text, options);
  type(s, keys, 0, step);
  return runOf(s);
}

/** The test of this configuration on the top 200 words, typed without a mistake, one key every `step` ms. */
function typeTest(config: TestConfig, step: number, seed = "k3f9x2ab") {
  const s = buildSession({ config, seed, rules: RULES, pool: WORDS_200, quote: null, custom: null });
  for (let t = 0; ; t += step) {
    s.tick(t);
    const ch = s.expected();
    if (ch === null) break;
    s.input(ch, t);
  }
  return runOf(s);
}

/** A challenge made from a ten-word test typed at one key every 200 ms (60 wpm). */
function tenWords(name = ""): Challenge {
  const challenge = challengeFrom({ config: BASE, seed: "k3f9x2ab", difficulty: "normal" }, typeTest(BASE, 200));
  if (!challenge) throw new Error("no challenge was made");
  return { ...challenge, name };
}

/** What the link of a challenge holds, to break one field at a time. */
function held(challenge: Challenge): Record<string, unknown> {
  const read = decodeLink(challengeCode(challenge));
  if (!read.ok) throw new Error("not a link");
  return read.value as Record<string, unknown>;
}

describe("the steps of time", () => {
  it("are whole seconds, and never more than 60 of them", () => {
    // Up to a minute: every second. 4.2 s is four whole steps and a short one.
    expect([stepOf(4200), pointsOf(4200)]).toEqual([1000, 5]);
    expect([stepOf(60_000), pointsOf(60_000)]).toEqual([1000, 60]);
    // 61 s does not fit 60 steps of a second: every two seconds, 31 of them.
    expect([stepOf(61_000), pointsOf(61_000)]).toEqual([2000, 31]);
    expect([stepOf(120_000), pointsOf(120_000)]).toEqual([2000, 60]);
    // An hour: 3600 s / 60 = a step a minute.
    expect([stepOf(3_600_000), pointsOf(3_600_000)]).toEqual([60_000, 60]);
    for (let s = 1; s <= 3600; s += 7) expect(pointsOf(s * 1000)).toBeLessThanOrEqual(MAX_POINTS);
  });
});

describe("progressOf", () => {
  it("counts the characters finished correctly at each step, and at the end", () => {
    // One key every 400 ms: t0 h400 e800 _1200 c1600 a2000 t2400 _2800 s3200 a3600 t4000.
    // Before 1 s: "the" = 3. Before 2 s: "the c" = 5. Before 3 s: "the cat " = 8. At the end: 11.
    expect(progressOf(typed("the cat sat", "the cat sat", 400).record, 4000)).toEqual([3, 5, 8, 11]);
  });

  it("never falls: letters taken back do not count at the moment they were typed", () => {
    // t0 h400 e800 _1200 c1600 x2000 a2400 <2800 <3200 a3600 t4000.
    // Before 2 s "the c" is 5, but before 3 s "cx" is wrong and only "the " (4) stands: 5 becomes 4.
    expect(progressOf(typed("the cat", "the cxa<<at", 400).record, 4000)).toEqual([3, 4, 4, 7]);
  });

  it("leaves out a word sent with a mistake in it, as the speed does", () => {
    // t0 h500 x1000 _1500 c2000 a2500 t3000: "thx" never counts, and "cat" at the end is 3.
    expect(progressOf(typed("the cat", "thx cat", 500).record, 3000)).toEqual([0, 0, 3]);
  });
});

describe("textMark", () => {
  it("is the same for the text before and after it was typed, however much of a timed text was used", () => {
    const config: TestConfig = { ...BASE, mode: "time", seconds: 120 };
    const fresh = buildSession({ config, seed: "a1", rules: RULES, pool: WORDS_200, quote: null, custom: null });
    // One key every 100 ms for 120 s is 1200 characters: well past the 100 words the text starts with.
    const run = typeTest(config, 100, "a1");
    expect(run.record.words.length).toBeGreaterThan(fresh.words.length);
    expect(textMark(run.record.words, "time")).toBe(textMark(fresh.words, "time"));
  });

  it("changes with the text", () => {
    const words = (text: string) => text.split(" ").map((target) => ({ target }));
    expect(textMark(words("the cat sat"), "words")).not.toBe(textMark(words("the cat sit"), "words"));
  });
});

describe("challengeFrom", () => {
  it("holds the test, the text's seed and mark, and the run", () => {
    const run = typeTest(BASE, 200);
    const challenge = challengeFrom({ config: BASE, seed: "k3f9x2ab", difficulty: "expert" }, run);
    // One key every 200 ms from 0: n characters take (n - 1) * 200 ms.
    const chars = run.record.words.map((w) => w.target).join(" ").length;
    expect(challenge).toMatchObject({
      config: BASE,
      seed: "k3f9x2ab",
      quoteId: null,
      difficulty: "expert",
      text: textMark(run.record.words, "words"),
      wpm: Math.round(run.stats.wpm),
      accuracy: 100,
      durationMs: (chars - 1) * 200,
      name: "",
    });
    expect(challenge?.progress).toHaveLength(pointsOf((chars - 1) * 200));
    expect(challenge?.progress.at(-1)).toBe(chars);
  });

  it("shows the whole numbers the result shows: speed to the nearest one, accuracy rounded down", () => {
    // "the cat sat" with one wrong key fixed: x and < come in, 13 presses from 0 to 4800 ms, 12 of them typed keys.
    // 11 characters / 5 / (4.8 / 60) = 27.5 wpm, shown as 28. 11 right of 12 = 91.67%, shown as 91%.
    const run = typed("the cat sat", "thx<e cat sat", 400);
    const challenge = challengeFrom({ config: { ...BASE, mode: "quote" }, seed: "", quoteId: "cats-1", difficulty: "normal" }, run);
    expect(challenge).toMatchObject({ wpm: 28, accuracy: 91, durationMs: 4800, quoteId: "cats-1" });
  });

  it("makes none for zen, the learner's own text, a failed run, or one in which nothing was typed right", () => {
    const run = typed("the cat sat", "the cat sat", 400);
    const test = { config: BASE, seed: "a1", difficulty: "normal" } as const;
    expect(challengeFrom(test, run)).not.toBeNull();
    expect(challengeFrom({ ...test, config: { ...BASE, mode: "zen" } }, run)).toBeNull();
    expect(challengeFrom({ ...test, config: { ...BASE, mode: "custom" } }, run)).toBeNull();
    expect(challengeFrom({ ...test, config: { ...BASE, mode: "quote" } }, run)).toBeNull();
    // Expert ends the run at the third word, sent with a mistake in it. "the cat " stands: 8 / 5 / (4.4 / 60) = 22 wpm, but the test was not done.
    const failed = typed("the cat sat up", "the cat sxt ", 400, { fail: "wordError" });
    expect(failed).toMatchObject({ failed: true, stats: { durationMs: 4400 } });
    expect(Math.round(failed.stats.wpm)).toBe(22);
    expect(challengeFrom({ ...test, difficulty: "expert" }, failed)).toBeNull();
    expect(challengeFrom(test, typed("the cat", "xxx xxx ", 400))).toBeNull();
  });
});

describe("a link and back", () => {
  const TIMED: TestConfig = { ...BASE, mode: "time", seconds: 15, tier: "1k", punctuation: true, numbers: true };

  it("gives the challenge back as it was", () => {
    const challenge = tenWords("Sam");
    expect(readChallenge(`#${challengeCode(challenge)}`)).toEqual({ ok: true, challenge });
  });

  it("carries every kind of test: a timed one, a number of words, a quote", () => {
    const timed = challengeFrom({ config: TIMED, seed: "zz9", difficulty: "master" }, typeTest({ ...BASE, mode: "time", seconds: 15 }, 200))!;
    expect(readChallenge(challengeCode(timed))).toEqual({ ok: true, challenge: timed });
    expect(timed).toMatchObject({ config: { mode: "time", seconds: 15, tier: "1k", punctuation: true, numbers: true }, durationMs: 15_000, difficulty: "master" });
    expect(timed.progress).toHaveLength(15);

    const quote = challengeFrom(
      { config: { ...BASE, mode: "quote", quoteLength: "short" }, seed: "zz9", quoteId: "alice-in-wonderland-e8fac3", difficulty: "normal" },
      typed("the cat sat", "the cat sat", 400),
    )!;
    expect(readChallenge(challengeCode(quote))).toEqual({ ok: true, challenge: quote });
    expect(quote).toMatchObject({ config: { mode: "quote" }, quoteId: "alice-in-wonderland-e8fac3", seed: "" });
  });

  it("holds nothing but the test, the text, the run and the name", () => {
    // c words, l word list, s seed, k the text's mark, w speed, a accuracy, d time taken, g progress, n name.
    expect(Object.keys(held(tenWords("Sam"))).sort()).toEqual(["a", "c", "d", "g", "k", "l", "n", "s", "w"]);
    expect(Object.keys(held(tenWords()))).not.toContain("n");
  });

  it("cleans the name on the way out and on the way in", () => {
    const long = tenWords("  A very long\nname that goes on  ");
    expect(readChallenge(challengeCode(long))).toMatchObject({ challenge: { name: "A very long name tha" } });
    // Written by hand, with a mark that turns text around.
    expect(readChallenge(encodeLink({ ...held(tenWords()), n: "Sam\u202egnp" }))).toMatchObject({ challenge: { name: "Samgnp" } });
  });

  it("stays under 600 characters for the longest test, typed fast, with the longest name", () => {
    const config: TestConfig = { ...BASE, mode: "time", seconds: 120, tier: "10k", punctuation: true, numbers: true };
    // One key every 60 ms: 200 wpm.
    const run = typeTest({ ...BASE, mode: "time", seconds: 120 }, 60);
    const challenge = challengeFrom({ config, seed: "k3f9x2ab", difficulty: "expert" }, run)!;
    const link = challengeLink({ ...challenge, name: "🎹".repeat(20) }, "https://typid.typid.workers.dev");
    expect(link).toMatch(/^https:\/\/typid\.typid\.workers\.dev\/challenge\/#1\.[A-Za-z0-9_-]+$/);
    expect(link.length).toBeLessThan(600);
  });
});

describe("a link that is not right", () => {
  it("is empty, newer or broken", () => {
    expect(readChallenge("")).toEqual({ ok: false, reason: "empty" });
    expect(readChallenge("#")).toEqual({ ok: false, reason: "empty" });
    expect(readChallenge(`#${challengeCode(tenWords()).replace(/^1\./, "2.")}`)).toEqual({ ok: false, reason: "newer" });
    expect(readChallenge(challengeCode(tenWords()).slice(0, -6))).toEqual({ ok: false, reason: "broken" });
    expect(readChallenge("#not-a-code")).toEqual({ ok: false, reason: "broken" });
  });

  const broken = (change: Record<string, unknown>) => readChallenge(encodeLink({ ...held(tenWords("Sam")), ...change }));
  const BROKEN = { ok: false, reason: "broken" };

  it("is refused when it is not a challenge at all", () => {
    for (const value of [null, 5, "text", [], [1, 2], {}, { t: 30 }]) expect(readChallenge(encodeLink(value)), JSON.stringify(value)).toEqual(BROKEN);
  });

  it("is refused for a test the site does not have", () => {
    expect(broken({})).toMatchObject({ ok: true });
    for (const change of [
      { c: 11 },
      { c: "10" },
      { c: undefined },
      { c: undefined, t: 45 },
      // Two tests at once.
      { t: 30 },
      { q: "alice-1" },
      { l: "2k" },
      { l: undefined },
      { l: "__proto__" },
      { p: 2 },
      { m: "yes" },
      { x: "normal" },
      { x: "impossible" },
      { c: undefined, q: "../../etc" },
      { c: undefined, q: "a".repeat(61) },
      { c: undefined, q: 7 },
    ]) {
      expect(broken(change), JSON.stringify(change)).toEqual(BROKEN);
    }
  });

  it("is refused for a seed or a text mark that is not a short plain string", () => {
    for (const change of [
      { s: "" },
      { s: 5 },
      { s: undefined },
      { s: "<b>" },
      { s: "a".repeat(17) },
      { k: undefined },
      { k: "the text itself" },
      { k: 12 },
    ]) {
      expect(broken(change), JSON.stringify(change)).toEqual(BROKEN);
    }
  });

  it("is refused for numbers that no run can have", () => {
    for (const change of [
      { w: 0 },
      { w: -5 },
      { w: 61.5 },
      { w: 5000 },
      { w: "62" },
      { w: null },
      { a: 101 },
      { a: -1 },
      { a: 97.5 },
      { a: undefined },
      { d: 0 },
      { d: undefined },
      { d: -1000 },
      { d: 3_600_001 },
      { n: 5 },
      { n: ["Sam"] },
    ]) {
      expect(broken(change), JSON.stringify(change)).toEqual(BROKEN);
    }
  });

  it("is refused for progress that falls, has the wrong length, or does not agree with the speed", () => {
    const { g } = held(tenWords()) as { g: number[] };
    for (const change of [
      { g: undefined },
      { g: "1,2,3" },
      { g: [] },
      { g: g.slice(1) },
      { g: [...g, 1] },
      { g: Array.from({ length: 500 }, () => 0) },
      // One step back, made up for by the step before it: the end and the speed are as they were.
      { g: [g[0] + g[1] + 1, -1, ...g.slice(2)] },
      { g: [0.5, ...g.slice(1)] },
      { g: [null, ...g.slice(1)] },
      // Ten times as far as the speed says.
      { g: g.map((n) => n * 10) },
      { w: 300 },
    ]) {
      expect(broken(change), JSON.stringify(change).slice(0, 80)).toEqual(BROKEN);
    }
  });
});
