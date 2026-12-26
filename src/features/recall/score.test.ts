import { describe, expect, it } from "vitest";
import { newKnowledge, type KeyKnowledge } from "@/engine/mastery";
import { DAY_MS } from "@/engine/review";
import {
  formatSeconds,
  isBetter,
  lightsFor,
  reviewEvents,
  roundRun,
  runMode,
  scoreRound,
  type Answer,
  type BestScore,
} from "./score";

const NOW = Date.UTC(2026, 11, 26, 12);

const right = (key: string, ms: number, scored = true): Answer => ({ key, correct: true, ms, scored });
const wrong = (key: string, ms: number, scored = true): Answer => ({ key, correct: false, ms, scored });

const ROUND: Answer[] = [
  right("a", 1000),
  wrong("b", 2000),
  right("c", 3000),
  right("b", 1000, false), // b came back and was right
  wrong("d", 500),
  wrong("d", 700, false), // d came back and was missed again
];

describe("scoreRound", () => {
  it("scores first tries only: a key that comes back does not count twice", () => {
    const score = scoreRound(ROUND);
    // First tries: a right, b wrong, c right, d wrong = 2 of 4 = 50%.
    expect(score.total).toBe(4);
    expect(score.correct).toBe(2);
    expect(score.percent).toBe(50);
  });

  it("averages the time of every right answer", () => {
    // (1000 + 3000 + 1000) / 3 = 1666.67, rounded to 1667.
    expect(scoreRound(ROUND).avgMs).toBe(1667);
  });

  it("lists the keys missed, the most missed first", () => {
    // d was missed twice, b once.
    expect(scoreRound(ROUND).missed).toEqual(["d", "b"]);
  });

  it("lists the slowest keys by their average right-answer time", () => {
    // c 3000, then a 1000 and b 1000 (a was seen first).
    expect(scoreRound(ROUND).slowest).toEqual([
      { key: "c", ms: 3000 },
      { key: "a", ms: 1000 },
      { key: "b", ms: 1000 },
    ]);
    const many = [right("a", 100), right("b", 400), right("c", 300), right("d", 200), right("b", 600)];
    // b averages (400 + 600) / 2 = 500; only the top three are kept.
    expect(scoreRound(many).slowest).toEqual([
      { key: "b", ms: 500 },
      { key: "c", ms: 300 },
      { key: "d", ms: 200 },
    ]);
  });

  it("counts keys never reached as part of the total and as missed", () => {
    const score = scoreRound(ROUND, ["x", "y"]);
    // 2 right of 4 answered + 2 not reached = 2 of 6 = 33.33%, rounded to 33.
    expect(score.total).toBe(6);
    expect(score.correct).toBe(2);
    expect(score.percent).toBe(33);
    expect(score.missed).toEqual(["d", "b", "x", "y"]);
  });

  it("copes with an empty round", () => {
    expect(scoreRound([])).toEqual({ total: 0, correct: 0, percent: 0, avgMs: null, missed: [], slowest: [] });
  });

  it("has no average time when nothing was right", () => {
    expect(scoreRound([wrong("a", 900)]).avgMs).toBeNull();
  });
});

describe("roundRun", () => {
  it("describes a round as a finished run, so it can be saved with the others", () => {
    const run = roundRun(ROUND, scoreRound(ROUND), 42_000);
    expect(run.failed).toBe(false);
    expect(run.stats.accuracy).toBe(50);
    expect(run.stats.durationMs).toBe(42_000);
    // A recall round is not a speed test.
    expect(run.stats.wpm).toBe(0);
    expect(run.stats.raw).toBe(0);
    expect(run.stats.consistency).toBeNull();
    // Three right answers and three wrong ones, retries included.
    expect(run.stats.keystrokes).toEqual({ correct: 3, incorrect: 3 });
    expect(run.stats.chars).toEqual({ correct: 3, incorrect: 3, extra: 0, missed: 0 });
    expect(run.record.status).toBe("finished");
    expect(run.record.log).toEqual([]);
  });
});

describe("isBetter", () => {
  const best = (correct: number, total: number, avgMs: number | null): BestScore => ({ correct, total, avgMs, at: NOW });

  it("counts any finished round as a best when there is none yet", () => {
    expect(isBetter({ correct: 3, total: 20, avgMs: 2000 }, undefined)).toBe(true);
    expect(isBetter({ correct: 0, total: 0, avgMs: null }, undefined)).toBe(false);
  });

  it("prefers the round with more right answers", () => {
    expect(isBetter({ correct: 19, total: 20, avgMs: 3000 }, best(18, 20, 900))).toBe(true);
    // A perfect short round does not beat a longer round with more right answers.
    expect(isBetter({ correct: 6, total: 6, avgMs: 300 }, best(18, 20, 900))).toBe(false);
    // Fill the keyboard: 24 of 26 letters is more than 8 of 8.
    expect(isBetter({ correct: 24, total: 26, avgMs: 2000 }, best(8, 8, 900))).toBe(true);
  });

  it("breaks a tie by fewer misses, then by the faster answers", () => {
    // 18 right out of 19 has one miss; 18 out of 20 has two.
    expect(isBetter({ correct: 18, total: 19, avgMs: 2000 }, best(18, 20, 500))).toBe(true);
    expect(isBetter({ correct: 18, total: 20, avgMs: 100 }, best(18, 19, 2000))).toBe(false);
    expect(isBetter({ correct: 20, total: 20, avgMs: 1500 }, best(20, 20, 2000))).toBe(true);
    expect(isBetter({ correct: 20, total: 20, avgMs: 2000 }, best(20, 20, 2000))).toBe(false);
    expect(isBetter({ correct: 20, total: 20, avgMs: 2500 }, best(20, 20, 2000))).toBe(false);
  });
});

describe("formatSeconds", () => {
  it("writes milliseconds as seconds with one decimal", () => {
    expect(formatSeconds(1234)).toBe("1.2 s");
    expect(formatSeconds(12_000)).toBe("12.0 s");
    expect(formatSeconds(0)).toBe("0.0 s");
  });

  it("shows a dash when there is no time", () => {
    expect(formatSeconds(null)).toBe("–");
  });
});

describe("reviewEvents", () => {
  const due = (key: string, dueAt: number): KeyKnowledge => ({ ...newKnowledge(key, NOW - 9 * DAY_MS), review: { box: 2, due: dueAt, last: NOW - 4 * DAY_MS } });

  it("passes the review of a due key that was right every time", () => {
    const byKey = { a: due("a", NOW - 1) };
    expect(reviewEvents([right("a", 800), right("a", 700)], byKey, NOW)).toEqual([{ kind: "review", key: "a", correct: true }]);
  });

  it("does not push a key further out when its review is not due yet", () => {
    const byKey = { a: due("a", NOW + DAY_MS) };
    expect(reviewEvents([right("a", 800)], byKey, NOW)).toEqual([]);
  });

  it("fails the review of any key that was missed, due or not", () => {
    const byKey = { a: due("a", NOW + DAY_MS), b: due("b", NOW - 1) };
    const events = reviewEvents([wrong("a", 800), right("a", 700, false), wrong("b", 500)], byKey, NOW);
    expect(events).toEqual([
      { kind: "review", key: "a", correct: false },
      { kind: "review", key: "b", correct: false },
    ]);
  });

  it("starts the schedule of a key met for the first time", () => {
    expect(reviewEvents([right("q", 800)], {}, NOW)).toEqual([{ kind: "review", key: "q", correct: true }]);
  });

  it("has one event per key, in the order the keys were first asked", () => {
    const events = reviewEvents([right("c", 1), wrong("a", 1), right("c", 1), right("b", 1)], {}, NOW);
    expect(events.map((e) => e.key)).toEqual(["c", "a", "b"]);
  });
});

describe("lightsFor", () => {
  const lit = (key: string, place: boolean, finger: boolean, fluency: boolean): KeyKnowledge => {
    const k = newKnowledge(key, NOW);
    return {
      ...k,
      place: { ...k.place, lit: place },
      finger: { ...k.finger, lit: finger },
      fluency: { ...k.fluency, lit: fluency },
    };
  };

  it("counts the lights of the keys in play, out of all the keys in play", () => {
    const knowledge = [lit("a", true, true, true), lit("s", true, true, false), lit("d", true, false, false), lit("z", true, true, true)];
    // In play: a, s, d and f. "z" is not in play and "f" was never practised.
    expect(lightsFor(["a", "s", "d", "f"], knowledge)).toEqual({ total: 4, learned: 1, place: 3, finger: 2, fluency: 1 });
  });

  it("is all zeros for a learner who has not started", () => {
    expect(lightsFor(["a", "s"], [])).toEqual({ total: 2, learned: 0, place: 0, finger: 0, fluency: 0 });
  });
});

describe("runMode", () => {
  const letters = "abcdefghijklmnopqrstuvwxyz".split("");

  it("names a round after its exercise", () => {
    expect(runMode("find", letters, letters)).toBe("recall-find");
    expect(runMode("neighbours", letters, ["e"])).toBe("recall-neighbours");
  });

  it("calls Fill the keyboard a full round only when every letter was asked", () => {
    expect(runMode("fill", letters, letters)).toBe("recall-fill");
    expect(runMode("fill", letters, [...letters, ";"])).toBe("recall-fill");
    // Eight taught keys, or a few missed letters again, is not the whole keyboard.
    expect(runMode("fill", letters, ["f", "j", "d", "k"])).toBe("recall-fill-part");
  });
});
