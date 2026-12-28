import { describe, expect, it } from "vitest";
import { newKnowledge, type KeyKnowledge } from "@/engine/mastery";
import { DAY_MS, dayKey } from "@/engine/review";
import type { ReviewProgress } from "./plan";
import { dueByTomorrow, goOn, recapLines, type RecapInput } from "./recap";

/** Noon UTC on Saturday 26 December 2026. */
const NOW = Date.UTC(2026, 11, 26, 12);
const HOUR = 3_600_000;

function dueAt(key: string, due: number): KeyKnowledge {
  return { ...newKnowledge(key, NOW - 10 * DAY_MS), review: { box: 1, due, last: NOW - DAY_MS } };
}

function input(over: Partial<RecapInput> = {}): RecapInput {
  return {
    activeMs: 7 * 60_000,
    goalMinutes: 10,
    review: null,
    lightsGained: 0,
    streakDays: 0,
    dueTomorrow: 0,
    nextUnit: null,
    ...over,
  };
}

const round = (first: Record<string, boolean>): ReviewProgress => ({ keys: Object.keys(first), first, again: [] });

describe("dueByTomorrow", () => {
  it("counts keys that are overdue, due today, or due any time tomorrow", () => {
    const list = [
      dueAt("a", NOW - DAY_MS), // overdue
      dueAt("b", NOW + 2 * HOUR), // later today
      dueAt("c", NOW + 35 * HOUR), // 23:00 tomorrow
      dueAt("d", NOW + 37 * HOUR), // 01:00 the day after
      dueAt("e", NOW + 7 * DAY_MS),
    ];
    expect(dueByTomorrow(list, NOW)).toBe(3);
  });

  it("goes by the learner's own calendar day", () => {
    // 23:00 UTC tomorrow is already the day after tomorrow at UTC+2.
    expect(dueByTomorrow([dueAt("c", NOW + 35 * HOUR)], NOW, (t) => dayKey(t, 120))).toBe(0);
  });
});

describe("recapLines: a lost streak", () => {
  it("names the best one instead of saying there has been none", () => {
    expect(recapLines(input({ streakDays: 0, bestStreak: 15 })).streak).toBe("Your best is 15 days. Practise today to start a new one.");
    expect(recapLines(input({ streakDays: 0, bestStreak: 0 })).streak).toBe("No streak yet. Type for a moment today to start one.");
    expect(recapLines(input({ streakDays: 1, bestStreak: 15 })).streak).toBe("1-day streak. Come back tomorrow to make it 2.");
  });
});

describe("goOn", () => {
  const unit = { id: "keyboard-posture", title: "Posture and eyes on screen", newKeys: [], minutes: 4 };

  it("leads to the next unit until the learner knows a letter, because the practice pages are made of letters", () => {
    expect(goOn([" "], unit)).toEqual({ href: "/learn/keyboard-posture/", note: "Keep practising opens the next unit: Posture and eyes on screen." });
    expect(goOn(["f", "j", " "], unit)).toEqual({ href: "/practice/", note: null });
    expect(goOn([" "], null)).toEqual({ href: "/practice/", note: null });
  });
});

describe("recapLines: the daily goal", () => {
  it("sets minutes practised against the goal", () => {
    const lines = recapLines(input());
    expect(lines.minutes).toBe(7);
    expect(lines.goalMet).toBe(false);
    // 7 of 10 minutes done.
    expect(lines.goalValue).toBeCloseTo(0.7);
    expect(lines.goal).toBe("7 of 10 minutes today. 3 minutes to go.");
  });

  it("rounds what is left up, so the goal is never called reached early", () => {
    // 9 minutes 30 seconds: half a minute left reads as 1 minute.
    expect(recapLines(input({ activeMs: 9.5 * 60_000 })).goal).toBe("9 of 10 minutes today. 1 minute to go.");
  });

  it("says so when the goal is reached", () => {
    const lines = recapLines(input({ activeMs: 12 * 60_000 }));
    expect(lines.goalMet).toBe(true);
    expect(lines.goal).toBe("12 minutes today. Daily goal of 10 minutes reached.");
  });
});

describe("recapLines: reviews", () => {
  it("says how many keys were reviewed and how many were remembered", () => {
    const lines = recapLines(input({ review: round({ f: true, j: false, d: true }) }));
    expect(lines.reviewed).toBe("3 keys reviewed, 2 remembered. 1 will come back tomorrow.");
  });

  it("celebrates a clean round quietly", () => {
    expect(recapLines(input({ review: round({ f: true, j: true }) })).reviewed).toBe("2 keys reviewed, all remembered.");
    expect(recapLines(input({ review: round({ f: true }) })).reviewed).toBe("1 key reviewed and remembered.");
  });

  it("is kind about a single missed key", () => {
    expect(recapLines(input({ review: round({ f: false }) })).reviewed).toBe("1 key reviewed. It will come back tomorrow.");
  });

  it("says when there was nothing to review", () => {
    expect(recapLines(input()).reviewed).toBe("No keys were due for review today.");
  });

  it("does not pretend nothing was due when the reviews were skipped", () => {
    expect(recapLines(input({ reviewSkipped: true })).reviewed).toBe(
      "Reviews skipped today. The keys will be waiting tomorrow.",
    );
    // Keys gone through before skipping still count.
    expect(recapLines(input({ reviewSkipped: true, review: round({ f: true, j: true }) })).reviewed).toBe(
      "2 keys reviewed, all remembered.",
    );
  });
});

describe("recapLines: lights, streak and tomorrow", () => {
  it("counts the lights gained today", () => {
    expect(recapLines(input()).lights).toBe("No new lights today. A light turns on when you get a key right on separate days.");
    expect(recapLines(input({ lightsGained: 1 })).lights).toBe("1 light gained today.");
    expect(recapLines(input({ lightsGained: 4 })).lights).toBe("4 lights gained today.");
  });

  it("gives the streak", () => {
    expect(recapLines(input()).streak).toBe("No streak yet. Type for a moment today to start one.");
    expect(recapLines(input({ streakDays: 1 })).streak).toBe("1-day streak. Come back tomorrow to make it 2.");
    expect(recapLines(input({ streakDays: 6 })).streak).toBe("6-day streak. Come back tomorrow to make it 7.");
  });

  it("says what tomorrow holds", () => {
    expect(recapLines(input({ dueTomorrow: 3 })).tomorrow).toBe("Tomorrow: 3 keys will be due for review.");
    expect(recapLines(input({ dueTomorrow: 1 })).tomorrow).toBe("Tomorrow: 1 key will be due for review.");
    expect(recapLines(input()).tomorrow).toBe("Tomorrow: no keys are due for review yet.");
  });

  it("adds the next unit of the course", () => {
    const nextUnit = { id: "top-ru", title: "R and U", newKeys: ["r", "u"], minutes: 11 };
    expect(recapLines(input({ dueTomorrow: 3, nextUnit })).tomorrow).toBe(
      "Tomorrow: 3 keys will be due for review. Next in the course: R and U.",
    );
  });
});
