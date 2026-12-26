import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { computeStats } from "@/engine/stats";
import { session, type } from "@/engine/testing";
import { getKeyStats, recentResults, wipeData } from "@/store/db";
import { completeRun } from "./complete";

const NOON = Date.UTC(2026, 11, 26, 12);

function run(text: string, keys: string, step = 150) {
  const s = session(text);
  type(s, keys, 0, step);
  const record = s.record();
  return { record, stats: computeStats(record), failed: s.status === "failed" };
}

beforeEach(async () => {
  await wipeData();
});

describe("completeRun", () => {
  it("saves the result and tags it with the keyboard layout", async () => {
    const done = await completeRun({ kind: "test", mode: "words-10", run: run("cat dog", "cat dog"), at: NOON });
    const rows = await recentResults({});
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(done.row.id);
    expect(rows[0].info).toMatchObject({ layout: "qwerty" });
  });

  it("feeds the keystrokes into the per-key statistics", async () => {
    await completeRun({ kind: "test", mode: "words-10", run: run("cat", "cat"), at: NOON });
    expect(Object.keys(await getKeyStats("qwerty")).sort()).toEqual(["a", "c", "t"]);
  });

  it("can skip learning, for runs that are not ordinary typing", async () => {
    await completeRun({ kind: "game", mode: "word-rain", run: run("cat", "cat"), at: NOON, learn: false });
    expect(await getKeyStats("qwerty")).toEqual({});
  });

  it("reports a personal best the first time and whenever the speed improves", async () => {
    const slow = await completeRun({ kind: "test", mode: "words-10", run: run("cat dog", "cat dog", 400), at: NOON });
    expect(slow.isBest).toBe(true);
    expect(slow.previousBest).toBeUndefined();

    const fast = await completeRun({ kind: "test", mode: "words-10", run: run("cat dog", "cat dog", 100), at: NOON + 1 });
    expect(fast.isBest).toBe(true);
    expect(fast.previousBest?.wpm).toBe(slow.row.wpm);

    const slower = await completeRun({ kind: "test", mode: "words-10", run: run("cat dog", "cat dog", 300), at: NOON + 2 });
    expect(slower.isBest).toBe(false);
  });

  it("never counts a failed run as a personal best", async () => {
    const failed = { ...run("cat dog", "cat dog"), failed: true };
    const done = await completeRun({ kind: "practice", mode: "zero-mistake", run: failed, at: NOON });
    expect(done.isBest).toBe(false);
    expect(done.row.failed).toBe(true);
  });
});
