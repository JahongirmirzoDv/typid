import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { topScores, wipeData, type ScoreRow } from "@/store/db";
import { alphabetBoard, bestScores, isBetter, loadBoard, rankScores, recordScore } from "./scores";

const row = (score: number, at = 0, info?: ScoreRow["info"]): ScoreRow => ({ id: `${score}-${at}`, game: "climber", score, at, info });

describe("ranking scores", () => {
  it("puts the highest first and keeps five", () => {
    const rows = [row(10), row(70), row(30), row(90), row(50), row(20), row(60)];
    expect(rankScores(rows).map((r) => r.score)).toEqual([90, 70, 60, 50, 30]);
  });

  it("puts the lowest first where a lower score is better (a time)", () => {
    const rows = [row(5200), row(4100), row(9000)];
    expect(rankScores(rows, { lowerIsBetter: true }).map((r) => r.score)).toEqual([4100, 5200, 9000]);
  });

  it("lets the earlier of two equal scores keep its place", () => {
    const rows = [row(50, 200), row(50, 100)];
    expect(rankScores(rows).map((r) => r.at)).toEqual([100, 200]);
  });

  it("looks at one board only when asked", () => {
    const rows = [row(4000, 0, { board: "a-z:26" }), row(3000, 0, { board: "z-a:26" }), row(5000, 0, { board: "a-z:26" })];
    expect(rankScores(rows, { lowerIsBetter: true, board: "a-z:26" }).map((r) => r.score)).toEqual([4000, 5000]);
  });

  it("takes a different limit", () => {
    expect(rankScores([row(1), row(2), row(3)], { limit: 2 }).map((r) => r.score)).toEqual([3, 2]);
  });
});

describe("comparing two scores", () => {
  it("wants more points, or less time", () => {
    expect(isBetter(120, 100, false)).toBe(true);
    expect(isBetter(100, 100, false)).toBe(false);
    expect(isBetter(4100, 5200, true)).toBe(true);
    expect(isBetter(5200, 4100, true)).toBe(false);
  });

  it("counts any score as better than none", () => {
    expect(isBetter(0, undefined, false)).toBe(true);
    expect(isBetter(9000, undefined, true)).toBe(true);
  });
});

describe("the Alphabet Sprint boards", () => {
  it("keeps one board for each variant and number of letters", () => {
    expect(alphabetBoard("a-z", 26)).toBe("a-z:26");
    expect(alphabetBoard("spaced", 8)).toBe("spaced:8");
  });
});

describe("saved scores", () => {
  beforeEach(async () => {
    await wipeData();
  });

  it("saves a score and says where it stands", async () => {
    const first = await recordScore("climber", 40, { at: 1000 });
    expect(first.isBest).toBe(true);
    expect(first.previousBest).toBeUndefined();
    expect(first.top.map((r) => r.score)).toEqual([40]);

    const lower = await recordScore("climber", 25, { at: 2000 });
    expect(lower.isBest).toBe(false);
    expect(lower.previousBest?.score).toBe(40);
    expect(lower.top.map((r) => r.score)).toEqual([40, 25]);
    expect(lower.row.score).toBe(25);

    const higher = await recordScore("climber", 90, { at: 3000 });
    expect(higher.isBest).toBe(true);
    expect(higher.previousBest?.score).toBe(40);
    expect(higher.top[0].id).toBe(higher.row.id);
  });

  it("saves under the game's own id, so the badges can count the games played", async () => {
    await recordScore("balloons", 120, { at: 1 });
    await recordScore("alphabet", 5200, { at: 2, board: alphabetBoard("a-z", 26), info: { variant: "a-z" } });
    expect((await topScores("balloons", 5)).map((r) => r.score)).toEqual([120]);
    const [saved] = await topScores("alphabet", 5);
    expect(saved.info).toEqual({ variant: "a-z", board: "a-z:26" });
  });

  it("ranks times the other way round and keeps the boards apart", async () => {
    await recordScore("alphabet", 5200, { at: 1, board: "a-z:26" });
    await recordScore("alphabet", 3000, { at: 2, board: "z-a:26" });
    const faster = await recordScore("alphabet", 4100, { at: 3, board: "a-z:26" });
    expect(faster.isBest).toBe(true);
    expect(faster.previousBest?.score).toBe(5200);
    expect(faster.top.map((r) => r.score)).toEqual([4100, 5200]);
    expect((await loadBoard("alphabet", "z-a:26")).map((r) => r.score)).toEqual([3000]);
    expect((await loadBoard("alphabet")).map((r) => r.score)).toEqual([3000, 4100, 5200]);
  });

  it("keeps the top five", async () => {
    for (const s of [10, 20, 30, 40, 50, 60, 70]) await recordScore("word-rain", s, { at: s });
    expect((await loadBoard("word-rain")).map((r) => r.score)).toEqual([70, 60, 50, 40, 30]);
  });

  it("lists the best score of every game that was played", async () => {
    await recordScore("word-rain", 30, { at: 1 });
    await recordScore("word-rain", 80, { at: 2 });
    await recordScore("alphabet", 5200, { at: 3, board: "a-z:26" });
    await recordScore("alphabet", 4100, { at: 4, board: "a-z:26" });
    await recordScore("alphabet", 2000, { at: 5, board: "a-z:8" });
    const best = await bestScores({ alphabet: "a-z:26" });
    expect(best["word-rain"]?.score).toBe(80);
    expect(best.alphabet?.score).toBe(4100);
    expect(best.climber).toBeUndefined();
  });
});
