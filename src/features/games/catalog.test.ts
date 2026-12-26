import { describe, expect, it } from "vitest";
import { GAME_COUNT } from "@/content/achievements";
import { GAMES, GAME_SLUGS, formatScore, gameBySlug, isGameSlug } from "./catalog";
import { gameRun } from "./run";

describe("the games", () => {
  it("are the five the site promises, in order", () => {
    expect(GAME_SLUGS).toEqual(["word-rain", "alphabet", "climber", "balloons", "bot-race"]);
    // The "play every game" badge counts game ids: one id per game, no more.
    expect(GAMES).toHaveLength(GAME_COUNT);
  });

  it("each explain themselves in two or three short lines", () => {
    for (const game of GAMES) {
      expect(game.title.length).toBeGreaterThan(0);
      expect(game.description.length).toBeGreaterThan(40);
      expect(game.rules.length).toBeGreaterThanOrEqual(2);
      expect(game.rules.length).toBeLessThanOrEqual(3);
      for (const line of game.rules) expect(line.length).toBeLessThanOrEqual(90);
    }
  });

  it("can be looked up by slug", () => {
    expect(gameBySlug("climber")?.title).toBe("Climber");
    expect(gameBySlug("tetris")).toBeUndefined();
    expect(isGameSlug("bot-race")).toBe(true);
    expect(isGameSlug("constructor")).toBe(false);
  });

  it("only the sprint is won by the lowest score", () => {
    expect(GAMES.filter((g) => g.lowerIsBetter).map((g) => g.slug)).toEqual(["alphabet"]);
  });
});

describe("showing a score", () => {
  it("shows points as whole numbers with thousands separated", () => {
    expect(formatScore("word-rain", 1234)).toBe("1,234");
    expect(formatScore("balloons", 90)).toBe("90");
  });

  it("shows the sprint time in seconds to two places", () => {
    // 5236 ms
    expect(formatScore("alphabet", 5236)).toBe("5.24 s");
    expect(formatScore("alphabet", 12000)).toBe("12.00 s");
  });

  it("shows the climb in steps and the race in words per minute", () => {
    expect(formatScore("climber", 184)).toBe("184 steps");
    expect(formatScore("climber", 1)).toBe("1 step");
    expect(formatScore("bot-race", 41.6)).toBe("42 wpm");
  });
});

describe("a game round as a finished run", () => {
  it("carries the time played and the accuracy of the keys, and no speed", () => {
    const run = gameRun({ durationMs: 61_000, correct: 90, wrong: 10 });
    expect(run.failed).toBe(false);
    expect(run.stats.durationMs).toBe(61_000);
    // 90 right of 100 keys
    expect(run.stats.accuracy).toBe(90);
    expect(run.stats.wpm).toBe(0);
    expect(run.stats.keystrokes).toEqual({ correct: 90, incorrect: 10 });
    expect(run.stats.chars).toEqual({ correct: 90, incorrect: 10, extra: 0, missed: 0 });
    expect(run.record.status).toBe("finished");
    expect(run.record.log).toEqual([]);
    expect(run.record.endedAt).toBe(61_000);
  });

  it("has an accuracy of 0 when no key was pressed", () => {
    expect(gameRun({ durationMs: 15_000, correct: 0, wrong: 0 }).stats.accuracy).toBe(0);
  });

  it("never reports a negative or fractional time", () => {
    expect(gameRun({ durationMs: -5, correct: 1, wrong: 0 }).stats.durationMs).toBe(0);
    expect(gameRun({ durationMs: 1234.6, correct: 1, wrong: 0 }).stats.durationMs).toBe(1235);
  });
});
