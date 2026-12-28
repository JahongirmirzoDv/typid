import { describe, expect, it } from "vitest";
import { TASK_MAX_MS, percentRight, tally, vimRun, vimStars, type VimDone } from "./scoring";

const task = (over: Partial<VimDone> = {}): VimDone => ({ kind: "task", finished: true, right: true, ms: 20_000, ...over });
const question = (over: Partial<VimDone> = {}): VimDone => task({ kind: "question", ms: 5000, ...over });
const read = (ms: number): VimDone => ({ kind: "step", finished: true, right: true, ms });
const skipped = task({ finished: false, right: false });

describe("tally", () => {
  it("counts tasks and questions, not what was only read", () => {
    const done = [read(30_000), task(), task({ right: false }), skipped, question(), question({ right: false })];
    // Five things to do: four finished, one skipped; right are the first task and the first question.
    expect(tally(done)).toEqual({ total: 5, finished: 4, right: 2 });
    expect(tally([])).toEqual({ total: 0, finished: 0, right: 0 });
  });
});

describe("vimStars", () => {
  it("gives one from 70 percent right, two from 85 and three for all", () => {
    // 6 of 9 is 66.7, 7 of 10 is 70, 6 of 7 is 85.7, 5 of 6 is 83.3.
    expect(vimStars(6, 9)).toBe(0);
    expect(vimStars(7, 10)).toBe(1);
    expect(vimStars(5, 6)).toBe(1);
    expect(vimStars(6, 7)).toBe(2);
    expect(vimStars(11, 12)).toBe(2);
    expect(vimStars(12, 12)).toBe(3);
    expect(vimStars(0, 8)).toBe(0);
  });

  it("does not lose a star to rounding", () => {
    // 17 of 20 is 85 exactly.
    expect(vimStars(17, 20)).toBe(2);
    for (let n = 1; n <= 30; n++) expect(vimStars(n, n), String(n)).toBe(3);
  });

  it("gives all of them where nothing was asked", () => {
    expect(vimStars(0, 0)).toBe(3);
    expect(percentRight(0, 0)).toBe(100);
  });
});

describe("vimRun", () => {
  it("adds up the time: at most a minute for a task and three for a step to read", () => {
    expect(TASK_MAX_MS).toBe(60_000);
    // 20 + 60 (of 500) + 5 + 60 (of 90) + 40 + 180 (of 900) seconds = 365 s
    const done = [task(), task({ ms: 500_000 }), question(), question({ ms: 90_000 }), read(40_000), read(900_000)];
    expect(vimRun(done).stats.durationMs).toBe(365_000);
    expect(vimRun([task({ ms: Number.NaN }), task({ ms: -5 }), task({ ms: 10.4 })]).stats.durationMs).toBe(10);
  });

  it("is no typing: no speed, no characters, no keys to learn from", () => {
    const { stats, record, failed } = vimRun([task(), question()]);
    expect(failed).toBe(false);
    expect(stats).toEqual({
      wpm: 0,
      raw: 0,
      accuracy: 100,
      consistency: null,
      durationMs: 25_000,
      chars: { correct: 0, incorrect: 0, extra: 0, missed: 0 },
      keystrokes: { correct: 0, incorrect: 0 },
      perSecond: [],
      words: [],
    });
    expect(record).toMatchObject({ words: [], log: [], status: "finished", startedAt: 0, endedAt: 25_000 });
  });

  it("has as its accuracy the share that was finished and not skipped, right or not", () => {
    // Four things, one of them skipped: 75.
    expect(vimRun([task(), task({ right: false }), skipped, question({ right: false })]).stats.accuracy).toBe(75);
    expect(vimRun([read(1000)]).stats.accuracy).toBe(100);
  });
});
