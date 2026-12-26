import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { newKnowledge, recordFinger } from "@/engine/mastery";
import { computeStats } from "@/engine/stats";
import { session, type } from "@/engine/testing";
import {
  bestResult,
  exportData,
  getDays,
  getKeyStats,
  getKnowledge,
  getMissedWords,
  getPairStats,
  importData,
  learnFromRun,
  listTexts,
  recentResults,
  saveRun,
  saveScore,
  saveText,
  topScores,
  updateKnowledge,
  wipeData,
} from "./db";

const NOON = Date.UTC(2026, 11, 26, 12, 0, 0);

function finishedRun(text: string, keys: string) {
  const s = session(text);
  type(s, keys, 0, 150);
  const record = s.record();
  return { record, stats: computeStats(record) };
}

beforeEach(async () => {
  await wipeData();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("saveRun", () => {
  it("stores a result that can be read back, newest first", async () => {
    const a = finishedRun("cat dog", "cat dog");
    await saveRun({ kind: "test", mode: "words-10", stats: a.stats, at: NOON });
    await saveRun({ kind: "test", mode: "words-10", stats: a.stats, at: NOON + 1000 });
    const rows = await recentResults({ limit: 10 });
    expect(rows).toHaveLength(2);
    expect(rows[0].at).toBe(NOON + 1000);
    expect(rows[0]).toMatchObject({ kind: "test", mode: "words-10", wpm: a.stats.wpm, accuracy: 100 });
    expect(rows[0].id).not.toBe(rows[1].id);
  });

  it("adds the run's time and characters to that day's activity", async () => {
    const a = finishedRun("cat dog", "cat dog");
    await saveRun({ kind: "test", mode: "words-10", stats: a.stats, at: NOON, day: "2026-12-26" });
    await saveRun({ kind: "lesson", mode: "u1-l1", stats: a.stats, at: NOON, day: "2026-12-26" });
    const [day] = await getDays();
    expect(day.day).toBe("2026-12-26");
    expect(day.runs).toBe(2);
    expect(day.activeMs).toBe(a.stats.durationMs * 2);
    expect(day.chars).toBe(14);
  });

  it("finds the best result for a mode by speed", async () => {
    const fast = finishedRun("cat dog", "cat dog");
    const slow = { ...fast.stats, wpm: 5 };
    await saveRun({ kind: "test", mode: "time-30", stats: slow, at: NOON });
    await saveRun({ kind: "test", mode: "time-30", stats: fast.stats, at: NOON + 1 });
    await saveRun({ kind: "test", mode: "time-60", stats: { ...fast.stats, wpm: 999 }, at: NOON + 2 });
    expect((await bestResult("time-30"))?.wpm).toBe(fast.stats.wpm);
    expect(await bestResult("words-100")).toBeUndefined();
  });

  it("filters recent results by kind and mode", async () => {
    const a = finishedRun("cat", "cat");
    await saveRun({ kind: "test", mode: "time-30", stats: a.stats, at: NOON });
    await saveRun({ kind: "lesson", mode: "u1-l1", stats: a.stats, at: NOON + 1 });
    expect(await recentResults({ kind: "lesson" })).toHaveLength(1);
    expect(await recentResults({ mode: "time-30" })).toHaveLength(1);
  });
});

// A page opened over plain http (a phone on the home network, say) has no crypto.randomUUID:
// browsers offer it only on https and localhost. crypto.getRandomValues is there everywhere.
describe("on a plain http page, without crypto.randomUUID", () => {
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

  beforeEach(() => {
    const real = globalThis.crypto;
    vi.stubGlobal("crypto", { getRandomValues: <T extends ArrayBufferView>(a: T) => real.getRandomValues(a as never) as T });
  });

  it("still saves results, each under its own id", async () => {
    expect(typeof (globalThis.crypto as Partial<Crypto>).randomUUID).toBe("undefined");
    const a = finishedRun("cat dog", "cat dog");
    const first = await saveRun({ kind: "test", mode: "words-10", stats: a.stats, at: NOON, day: "2026-12-26" });
    const second = await saveRun({ kind: "test", mode: "words-10", stats: a.stats, at: NOON + 1000, day: "2026-12-26" });
    expect(first.id).toMatch(UUID);
    expect(second.id).toMatch(UUID);
    expect(second.id).not.toBe(first.id);
    expect(await recentResults({})).toHaveLength(2);
    expect((await getDays())[0].runs).toBe(2);
  });

  it("still saves game scores and the learner's own texts", async () => {
    const score = await saveScore("word-rain", 120, NOON);
    const text = await saveText({ title: "Mine", text: "my own words" }, NOON);
    expect(score.id).toMatch(UUID);
    expect(text.id).toMatch(UUID);
    expect(await topScores("word-rain", 5)).toHaveLength(1);
    expect((await listTexts()).map((t) => t.title)).toEqual(["Mine"]);
  });
});

describe("learnFromRun", () => {
  it("updates per-key and per-pair statistics for the layout", async () => {
    const run = finishedRun("cat", "cat");
    await learnFromRun(run.record, run.stats, "qwerty", NOON);
    const keys = await getKeyStats("qwerty");
    expect(Object.keys(keys).sort()).toEqual(["a", "c", "t"]);
    expect(keys.a).toMatchObject({ n: 1, emaMs: 150, emaErr: 0 });
    const pairs = await getPairStats("qwerty");
    expect(Object.keys(pairs).sort()).toEqual(["at", "ca"]);
    expect(await getKeyStats("dvorak")).toEqual({});
  });

  it("accumulates over several runs", async () => {
    const run = finishedRun("cat", "cat");
    await learnFromRun(run.record, run.stats, "qwerty", NOON);
    await learnFromRun(run.record, run.stats, "qwerty", NOON + 5000);
    expect((await getKeyStats("qwerty")).a.n).toBe(2);
  });

  it("counts words that were submitted wrong", async () => {
    const run = finishedRun("cat dog", "cxt dog");
    await learnFromRun(run.record, run.stats, "qwerty", NOON);
    await learnFromRun(run.record, run.stats, "qwerty", NOON + 1);
    expect(await getMissedWords()).toEqual([{ word: "cat", count: 2, lastAt: NOON + 1 }]);
  });

  // Finger drills, number drills and code are not words: "My missed words" must not fill up with them.
  it("leaves the missed words alone when the run's text was not real words", async () => {
    const real = finishedRun("cat dog", "cxt dog");
    await learnFromRun(real.record, real.stats, "qwerty", NOON);
    const drill = finishedRun("aqq 718*45 zaq", "aqx 718*4x zaq");
    await learnFromRun(drill.record, drill.stats, "qwerty", NOON + 1, { missedWords: false });
    expect(await getMissedWords()).toEqual([{ word: "cat", count: 1, lastAt: NOON }]);
    // The keystrokes still count. "z" came up in the drill only: one press, right the first time.
    expect((await getKeyStats("qwerty")).z).toMatchObject({ n: 1, emaErr: 0 });
  });
});

describe("key knowledge", () => {
  it("creates a key's knowledge on first update and keeps later updates", async () => {
    await updateKnowledge("qwerty", "e", NOON, (k) => recordFinger(k, true, "2026-12-26"));
    await updateKnowledge("qwerty", "e", NOON, (k) => recordFinger(k, true, "2026-12-27"));
    const all = await getKnowledge("qwerty");
    expect(all).toHaveLength(1);
    expect(all[0].key).toBe("e");
    expect(all[0].finger.lit).toBe(true);
    expect(all[0].introduced).toBe(NOON);
  });

  it("keeps layouts apart", async () => {
    await updateKnowledge("qwerty", "e", NOON, (k) => k);
    expect(await getKnowledge("dvorak")).toEqual([]);
  });
});

describe("game scores", () => {
  it("returns the highest scores for a game first", async () => {
    await saveScore("word-rain", 120, NOON);
    await saveScore("word-rain", 480, NOON + 1);
    await saveScore("climber", 9000, NOON + 2);
    expect((await topScores("word-rain", 5)).map((s) => s.score)).toEqual([480, 120]);
  });
});

describe("backup", () => {
  it("restores everything after a wipe", async () => {
    const run = finishedRun("cat dog", "cxt dog");
    await saveRun({ kind: "test", mode: "time-30", stats: run.stats, at: NOON, day: "2026-12-26" });
    await learnFromRun(run.record, run.stats, "qwerty", NOON);
    await updateKnowledge("qwerty", "e", NOON, (k) => k);
    await saveScore("word-rain", 480, NOON);

    const backup = await exportData();
    await wipeData();
    expect(await recentResults({})).toHaveLength(0);
    expect(await getKnowledge("qwerty")).toHaveLength(0);

    await importData(backup);
    expect(await recentResults({})).toHaveLength(1);
    expect((await getKeyStats("qwerty")).c.n).toBe(1);
    expect(await getKnowledge("qwerty")).toEqual([{ ...newKnowledge("e", NOON) }].map((k) => expect.objectContaining({ key: k.key })));
    expect(await getMissedWords()).toHaveLength(1);
    expect(await getDays()).toHaveLength(1);
    expect(await topScores("word-rain", 5)).toHaveLength(1);
  });

  it("ignores tables it does not know and survives a malformed backup", async () => {
    await expect(importData({ tables: { unknown: [{ a: 1 }], results: "nope" } } as never)).resolves.toBeDefined();
    expect(await recentResults({})).toHaveLength(0);
  });
});

describe("learnFluencyFromRun", () => {
  it("adds unhinted presses to keys the learner has already been taught", async () => {
    const { learnFluencyFromRun } = await import("./db");
    await updateKnowledge("qwerty", "a", NOON, (k) => k);
    const run = finishedRun("cat", "cat");
    await learnFluencyFromRun(run.record, "qwerty", NOON);
    const [a] = await getKnowledge("qwerty");
    expect(a.key).toBe("a");
    expect(a.fluency.recent).toEqual([true]);
  });

  it("does not create knowledge for keys that were never taught", async () => {
    const { learnFluencyFromRun } = await import("./db");
    await updateKnowledge("qwerty", "a", NOON, (k) => k);
    const run = finishedRun("cat", "cat");
    await learnFluencyFromRun(run.record, "qwerty", NOON);
    expect((await getKnowledge("qwerty")).map((k) => k.key)).toEqual(["a"]);
  });

  it("counts a first-try mistake as a wrong press", async () => {
    const { learnFluencyFromRun } = await import("./db");
    await updateKnowledge("qwerty", "a", NOON, (k) => k);
    const run = finishedRun("cat", "cx<at");
    await learnFluencyFromRun(run.record, "qwerty", NOON);
    const [a] = await getKnowledge("qwerty");
    expect(a.fluency.recent).toEqual([false]);
  });
});
