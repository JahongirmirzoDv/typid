import { describe, expect, it } from "vitest";
import { zenLive, zenRun, type ZenSample } from "./zen";

/** One character every 200 ms: 61 characters, the first at 0 ms and the last at 12,000 ms. */
const STEADY: ZenSample[] = Array.from({ length: 61 }, (_, i) => ({ t: 5000 + i * 200, length: i + 1 }));

describe("zenRun", () => {
  it("measures speed from the first keystroke to the last", () => {
    // 60 characters in 12 s = 12 words in 0.2 min = 60 wpm
    const { stats } = zenRun([
      { t: 0, length: 10 },
      { t: 6000, length: 35 },
      { t: 12_000, length: 60 },
    ]);
    expect(stats.wpm).toBe(60);
    expect(stats.raw).toBe(60);
    expect(stats.durationMs).toBe(12_000);
    expect(stats.accuracy).toBe(100);
    expect(stats.chars).toEqual({ correct: 60, incorrect: 0, extra: 0, missed: 0 });
  });

  it("counts deleted characters in raw speed but not in net speed", () => {
    const { stats } = zenRun([
      { t: 0, length: 10 },
      { t: 3000, length: 4 },
      { t: 6000, length: 30 },
      { t: 12_000, length: 60 },
    ]);
    // Net: 60 characters left = 60 wpm. Raw: 10 + 26 + 30 = 66 typed = 66 / 5 / 0.2 = 66 wpm.
    expect(stats.wpm).toBe(60);
    expect(stats.raw).toBe(66);
    expect(stats.keystrokes).toEqual({ correct: 66, incorrect: 0 });
  });

  it("gives a per-second series for the chart", () => {
    const { stats } = zenRun([
      { t: 0, length: 10 },
      { t: 6000, length: 35 },
      { t: 12_000, length: 60 },
    ]);
    expect(stats.perSecond).toHaveLength(12);
    // Second 1: 10 characters in 1 s = 2 words / (1/60 min) = 120 wpm, both burst and running speed.
    expect(stats.perSecond[0]).toEqual({ burst: 120, wpm: 120, errors: 0 });
    // Second 6: nothing typed; 10 characters after 6 s = 2 / 0.1 = 20 wpm.
    expect(stats.perSecond[5]).toEqual({ burst: 0, wpm: 20, errors: 0 });
    // Second 7: 25 characters in 1 s = 300 wpm burst; 35 after 7 s = 7 / (7/60) = 60 wpm.
    expect(stats.perSecond[6]).toEqual({ burst: 300, wpm: 60, errors: 0 });
    // The last keystroke lands exactly on the end and belongs to the last second.
    expect(stats.perSecond[11]).toEqual({ burst: 300, wpm: 60, errors: 0 });
  });

  it("scores consistency like a test does", () => {
    const { stats } = zenRun(STEADY);
    // 61 characters in 12 s = 61 wpm.
    expect(stats.wpm).toBe(61);
    // Bursts: eleven seconds of 5 characters (60 wpm) and a last one of 6 (72 wpm).
    // mean 61, st-dev sqrt(11) = 3.317, c = 0.0544, score = 100 * (1 - tanh(0.0544)) = 94.56
    expect(stats.consistency).toBeCloseTo(94.56, 1);
  });

  it("has no consistency under ten seconds", () => {
    const { stats } = zenRun(STEADY.slice(0, 40));
    expect(stats.consistency).toBeNull();
  });

  it("returns a finished record with no target words", () => {
    const { record, failed } = zenRun(STEADY);
    expect(failed).toBe(false);
    expect(record.status).toBe("finished");
    expect(record.startedAt).toBe(5000);
    expect(record.endedAt).toBe(17_000);
    expect(record.words).toEqual([]);
    expect(record.log).toEqual([]);
  });

  it("copes with nothing typed and with a single keystroke", () => {
    expect(zenRun([]).stats).toMatchObject({ wpm: 0, raw: 0, durationMs: 0, perSecond: [] });
    const one = zenRun([{ t: 100, length: 1 }]).stats;
    expect(one.wpm).toBe(0);
    expect(one.chars.correct).toBe(1);
  });
});

describe("zenLive", () => {
  it("counts characters and speed so far", () => {
    // 30 characters after 6 s = 6 words / 0.1 min = 60 wpm
    expect(zenLive([{ t: 1000, length: 1 }, { t: 4000, length: 30 }], 7000)).toEqual({ chars: 30, wpm: 60 });
  });

  it("is zero before anything is typed", () => {
    expect(zenLive([], 5000)).toEqual({ chars: 0, wpm: 0 });
  });
});
