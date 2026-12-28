import { describe, expect, it } from "vitest";
import type { Streak } from "@/engine/motivation";
import { statusView, type StatusInput } from "./statusText";

const TODAY = "2026-03-10";
const YESTERDAY = "2026-03-09";

const streak = (over: Partial<Streak> = {}): Streak => ({ current: 5, best: 9, lastDay: TODAY, freezes: 0, ...over });

const view = (over: Partial<StatusInput> = {}) =>
  statusView({ streak: streak(), today: TODAY, activeMs: 0, goalMinutes: 10, xp: 0, ...over });

describe("statusView: streak", () => {
  it("shows the streak and says it is safe once today is done", () => {
    const v = view();
    expect(v.streakDays).toBe(5);
    expect(v.practisedToday).toBe(true);
    expect(v.streakLabel).toBe("5-day streak");
    expect(v.streakTip).toBe("5 days in a row. Come back tomorrow to make it 6.");
  });

  it("asks for practice today when the last practice was yesterday", () => {
    const v = view({ streak: streak({ lastDay: YESTERDAY }) });
    expect(v.streakDays).toBe(5);
    expect(v.practisedToday).toBe(false);
    expect(v.streakTip).toBe("5 days in a row. Practise today to keep it going.");
  });

  it("remembers the best one once a streak has been lost", () => {
    const v = view({ streak: streak({ lastDay: "2026-03-05", best: 15 }) });
    expect(v.streakDays).toBe(0);
    expect(v.streakLabel).toBe("No streak at the moment");
    expect(v.streakTip).toBe("Your best is 15 days. Practise today to start a new one.");
    expect(view({ streak: streak({ lastDay: "2026-03-05", best: 1 }) }).streakTip).toBe("Your best is 1 day. Practise today to start a new one.");
  });

  it("shows no streak before the first practice", () => {
    const v = view({ streak: { current: 0, best: 0, lastDay: null, freezes: 0 } });
    expect(v.streakDays).toBe(0);
    expect(v.practisedToday).toBe(false);
    expect(v.streakLabel).toBe("No streak yet");
    expect(v.streakTip).toBe("Practise today to start a streak.");
  });

  it("uses the singular for one day", () => {
    const v = view({ streak: streak({ current: 1 }) });
    expect(v.streakLabel).toBe("1-day streak");
    expect(v.streakTip).toBe("1 day in a row. Come back tomorrow to make it 2.");
  });

  it("mentions saved freezes and what they do", () => {
    expect(view({ streak: streak({ freezes: 1 }) }).streakTip).toBe(
      "5 days in a row. Come back tomorrow to make it 6. 1 freeze saved: it covers one missed day.",
    );
    expect(view({ streak: streak({ freezes: 2 }) }).streakTip).toContain("2 freezes saved: each covers one missed day.");
  });
});

describe("statusView: daily goal", () => {
  it("shows whole minutes done against the goal", () => {
    // 6 min 40 s typed: 6 whole minutes, two thirds of the way
    const v = view({ activeMs: 400_000 });
    expect(v.minutesDone).toBe(6);
    expect(v.goalValue).toBeCloseTo(2 / 3, 10);
    expect(v.goalMet).toBe(false);
    expect(v.goalLabel).toBe("Daily goal: 6 of 10 minutes");
    expect(v.goalTip).toBe("6 of 10 minutes today. 4 minutes to go.");
  });

  it("rounds the time left up, so it never says 0 minutes to go", () => {
    // 9 min 30 s typed: 30 s left
    expect(view({ activeMs: 570_000 }).goalTip).toBe("9 of 10 minutes today. 1 minute to go.");
  });

  it("starts empty", () => {
    const v = view();
    expect(v.goalValue).toBe(0);
    expect(v.goalTip).toBe("0 of 10 minutes today. 10 minutes to go.");
  });

  it("says when the goal is reached, and keeps counting", () => {
    const v = view({ activeMs: 13 * 60_000 });
    expect(v.goalValue).toBe(1);
    expect(v.goalMet).toBe(true);
    expect(v.goalLabel).toBe("Daily goal reached: 13 of 10 minutes");
    expect(v.goalTip).toBe("Daily goal reached. 13 minutes today.");
  });

  it("uses the singular for a one-minute goal", () => {
    expect(view({ goalMinutes: 1 }).goalLabel).toBe("Daily goal: 0 of 1 minute");
  });
});

describe("statusView: level", () => {
  it("shows the level and what the next one needs", () => {
    // 250 XP: level 2 (starts at 100, needs 200), 150 in, 50 to go
    const v = view({ xp: 250 });
    expect(v.level).toBe(2);
    expect(v.levelLabel).toBe("Level 2");
    expect(v.levelTip).toBe("Level 2. 50 XP to level 3.");
  });

  it("starts at level 1", () => {
    expect(view().levelTip).toBe("Level 1. 100 XP to level 2.");
  });
});
