import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { newKnowledge, recordFinger } from "@/engine/mastery";
import { computeStats } from "@/engine/stats";
import { session, type } from "@/engine/testing";
import {
  addDayXp,
  bestResult,
  clearPast,
  db,
  deleteResult,
  exportData,
  getDays,
  getKeyStats,
  getKnowledge,
  getMissedWords,
  getPairStats,
  getValue,
  importData,
  joinData,
  learnFromRun,
  listTexts,
  localDay,
  recentResults,
  restoreResult,
  resultDay,
  saveRun,
  saveScore,
  saveText,
  topScores,
  updateKnowledge,
  updateValue,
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
    expect((await bestResult(["time-30"], () => true))?.wpm).toBe(fast.stats.wpm);
    expect(await bestResult(["words-100"], () => true)).toBeUndefined();
  });

  it("finds the best only among the results the caller says can be compared", async () => {
    const { stats } = finishedRun("cat dog", "cat dog");
    await saveRun({ kind: "test", mode: "time-30", stats: { ...stats, wpm: 40 }, at: NOON, info: { tier: "200" } });
    await saveRun({ kind: "test", mode: "time-30", stats: { ...stats, wpm: 70 }, at: NOON + 1, info: { tier: "200" } });
    await saveRun({ kind: "test", mode: "time-30", stats: { ...stats, wpm: 30 }, at: NOON + 2, info: { tier: "10k" } });
    expect((await bestResult(["time-30"], (r) => r.info?.tier === "10k"))?.wpm).toBe(30);
    expect((await bestResult(["time-30"], (r) => r.info?.tier === "200"))?.wpm).toBe(70);
    expect(await bestResult(["time-30"], (r) => r.info?.tier === "1k")).toBeUndefined();
  });

  it("looks under every mode id it is given", async () => {
    const { stats } = finishedRun("cat dog", "cat dog");
    await saveRun({ kind: "test", mode: "quote-short", stats: { ...stats, wpm: 50 }, at: NOON });
    await saveRun({ kind: "test", mode: "quote-all", stats: { ...stats, wpm: 60 }, at: NOON + 1 });
    await saveRun({ kind: "test", mode: "time-30", stats: { ...stats, wpm: 90 }, at: NOON + 2 });
    expect((await bestResult(["quote-short", "quote-all"], () => true))?.wpm).toBe(60);
    expect((await bestResult(["quote-short"], () => true))?.wpm).toBe(50);
  });

  it("never gives a run that ended early as the best, and gives the earlier of two equal ones", async () => {
    const { stats } = finishedRun("cat dog", "cat dog");
    await saveRun({ kind: "test", mode: "time-30", stats: { ...stats, wpm: 99 }, at: NOON, failed: true });
    const second = await saveRun({ kind: "test", mode: "time-30", stats: { ...stats, wpm: 50 }, at: NOON + 2 });
    const first = await saveRun({ kind: "test", mode: "time-30", stats: { ...stats, wpm: 50 }, at: NOON + 1 });
    expect(second.at).toBeGreaterThan(first.at);
    expect((await bestResult(["time-30"], () => true))?.id).toBe(first.id);
  });

  it("filters recent results by kind and mode", async () => {
    const a = finishedRun("cat", "cat");
    await saveRun({ kind: "test", mode: "time-30", stats: a.stats, at: NOON });
    await saveRun({ kind: "lesson", mode: "u1-l1", stats: a.stats, at: NOON + 1 });
    expect(await recentResults({ kind: "lesson" })).toHaveLength(1);
    expect(await recentResults({ mode: "time-30" })).toHaveLength(1);
  });
});

describe("deleting a result", () => {
  // "cat dog" at 150 ms a key: 7 keys, 6 gaps, 900 ms of typing. "cat" alone: 3 keys, 300 ms.
  const long = () => finishedRun("cat dog", "cat dog").stats;
  const short = () => finishedRun("cat", "cat").stats;
  const DAY = "2026-12-26";

  it("remembers which day a run was counted under", async () => {
    const row = await saveRun({ kind: "test", mode: "time-30", stats: long(), at: NOON, day: DAY });
    expect(row.day).toBe(DAY);
    expect((await recentResults({}))[0].day).toBe(DAY);
    // Left to itself, a run counts for the local day it ended on.
    expect((await saveRun({ kind: "test", mode: "time-30", stats: long(), at: NOON })).day).toBe(localDay(NOON));
  });

  it("reads the day of a result saved before the day was kept from when it ended", () => {
    expect(resultDay({ at: NOON })).toBe(localDay(NOON));
    expect(resultDay({ at: NOON, day: "2026-12-25" })).toBe("2026-12-25");
    // Something that is not a day is not believed.
    expect(resultDay({ at: NOON, day: "yesterday" })).toBe(localDay(NOON));
  });

  it("works the day's typing time, runs and characters out again from the results that remain", async () => {
    const kept = await saveRun({ kind: "test", mode: "time-30", stats: long(), at: NOON, day: DAY });
    const gone = await saveRun({ kind: "lesson", mode: "home-fj.1", stats: short(), at: NOON + 60_000, day: DAY });
    // 900 ms + 300 ms; 7 + 3 characters.
    expect(await getDays()).toEqual([{ day: DAY, activeMs: 1200, runs: 2, chars: 10, xp: 0 }]);

    const change = await deleteResult(gone.id);
    const after = { day: DAY, activeMs: 900, runs: 1, chars: 7, xp: 0 };
    expect(change).toEqual({ day: DAY, row: after });
    expect(await getDays()).toEqual([after]);
    expect((await recentResults({})).map((r) => r.id)).toEqual([kept.id]);
  });

  it("leaves the points earned that day as they are", async () => {
    const a = await saveRun({ kind: "test", mode: "time-30", stats: long(), at: NOON, day: DAY, xp: 12 });
    await saveRun({ kind: "test", mode: "time-30", stats: long(), at: NOON + 1, day: DAY, xp: 12 });
    await addDayXp(DAY, 5);
    await deleteResult(a.id);
    // 12 + 12 + 5 = 29 points, all kept; one run of 900 ms and 7 characters left.
    expect(await getDays()).toEqual([{ day: DAY, activeMs: 900, runs: 1, chars: 7, xp: 29 }]);
  });

  it("keeps a day whose last result was deleted for as long as it holds points, with no typing time", async () => {
    const only = await saveRun({ kind: "test", mode: "time-30", stats: long(), at: NOON, day: DAY, xp: 12 });
    expect(await deleteResult(only.id)).toEqual({ day: DAY, row: { day: DAY, activeMs: 0, runs: 0, chars: 0, xp: 12 } });
    expect(await getDays()).toEqual([{ day: DAY, activeMs: 0, runs: 0, chars: 0, xp: 12 }]);
  });

  it("takes a day with no results and no points off the calendar", async () => {
    const only = await saveRun({ kind: "test", mode: "time-30", stats: long(), at: NOON, day: DAY });
    expect(await deleteResult(only.id)).toEqual({ day: DAY, row: null });
    expect(await getDays()).toEqual([]);
  });

  it("touches only the day of the deleted result", async () => {
    const before = await saveRun({ kind: "test", mode: "time-30", stats: short(), at: NOON - 86_400_000, day: "2026-12-25" });
    const gone = await saveRun({ kind: "test", mode: "time-30", stats: long(), at: NOON, day: DAY });
    await saveRun({ kind: "test", mode: "time-30", stats: long(), at: NOON + 1, day: DAY });
    await deleteResult(gone.id);
    expect(await getDays()).toEqual([
      { day: "2026-12-25", activeMs: 300, runs: 1, chars: 3, xp: 0 },
      { day: DAY, activeMs: 900, runs: 1, chars: 7, xp: 0 },
    ]);
    expect(resultDay(before)).toBe("2026-12-25");
  });

  it("still finds a result whose day is not the day it ended on here, as after a journey", async () => {
    // Saved as the 25th far to the west; on this device, now, it ended on the 26th.
    await saveRun({ kind: "test", mode: "time-30", stats: long(), at: NOON, day: "2026-12-25" });
    const gone = await saveRun({ kind: "test", mode: "time-30", stats: short(), at: NOON - 86_400_000, day: "2026-12-25" });
    await deleteResult(gone.id);
    expect(await getDays()).toEqual([{ day: "2026-12-25", activeMs: 900, runs: 1, chars: 7, xp: 0 }]);
  });

  it("counts letters typed past the end of a word too", async () => {
    const extra = await saveRun({ kind: "test", mode: "time-30", stats: finishedRun("cat dog", "catss dog").stats, at: NOON, day: DAY });
    expect(extra.chars[2]).toBe(2);
    // c a t s s, the space, d o g: nine keys.
    expect((await getDays())[0].chars).toBe(9);
    const gone = await saveRun({ kind: "test", mode: "time-30", stats: short(), at: NOON + 1, day: DAY });
    await deleteResult(gone.id);
    expect((await getDays())[0].chars).toBe(9);
  });

  it("counts from the results, not from what the day said before", async () => {
    // A day left over-counted by an earlier delete, which used to remove the result only.
    const a = await saveRun({ kind: "test", mode: "time-30", stats: long(), at: NOON, day: DAY });
    await saveRun({ kind: "test", mode: "time-30", stats: short(), at: NOON + 1, day: DAY });
    await db().days.put({ day: DAY, activeMs: 99_000, runs: 9, chars: 500, xp: 40 });
    await deleteResult(a.id);
    expect(await getDays()).toEqual([{ day: DAY, activeMs: 300, runs: 1, chars: 3, xp: 40 }]);
  });

  it("counts a result saved before the day was kept under the day it ended on", async () => {
    const old = await saveRun({ kind: "test", mode: "time-30", stats: long(), at: NOON });
    const { day: _dropped, ...withoutDay } = old;
    await db().results.put(withoutDay);
    const gone = await saveRun({ kind: "test", mode: "time-30", stats: short(), at: NOON + 1 });
    await deleteResult(gone.id);
    expect(await getDays()).toEqual([{ day: localDay(NOON), activeMs: 900, runs: 1, chars: 7, xp: 0 }]);
  });

  // A backup is restored as it is: a damaged row in it must not turn a day's totals into "not a number".
  it("counts a result with no usable time or characters as none, and still counts the run", async () => {
    const good = await saveRun({ kind: "test", mode: "time-30", stats: long(), at: NOON, day: DAY });
    const gone = await saveRun({ kind: "test", mode: "time-30", stats: short(), at: NOON + 1, day: DAY });
    const { durationMs: _ms, chars: _chars, ...damaged } = good;
    await db().results.put({ ...damaged, id: "damaged", at: NOON + 2 } as never);
    await deleteResult(gone.id);
    // The good run's 900 ms and 7 characters; two runs left.
    expect(await getDays()).toEqual([{ day: DAY, activeMs: 900, runs: 2, chars: 7, xp: 0 }]);
  });

  it("changes nothing when there is no such result", async () => {
    await saveRun({ kind: "test", mode: "time-30", stats: long(), at: NOON, day: DAY });
    expect(await deleteResult("no-such-id")).toBeNull();
    expect(await getDays()).toEqual([{ day: DAY, activeMs: 900, runs: 1, chars: 7, xp: 0 }]);
  });

  it("leaves what the keys learned from the run as it is", async () => {
    const run = finishedRun("cat dog", "cxt dog");
    const row = await saveRun({ kind: "test", mode: "time-30", stats: run.stats, at: NOON, day: DAY });
    await learnFromRun(run.record, run.stats, "qwerty", NOON);
    await updateKnowledge("qwerty", "a", NOON, (k) => k);
    const [keys, pairs, missed, known] = [await getKeyStats("qwerty"), await getPairStats("qwerty"), await getMissedWords(), await getKnowledge("qwerty")];

    await deleteResult(row.id);
    expect(await getKeyStats("qwerty")).toEqual(keys);
    expect(await getPairStats("qwerty")).toEqual(pairs);
    expect(await getMissedWords()).toEqual(missed);
    expect(await getKnowledge("qwerty")).toEqual(known);
  });

  it("puts a deleted result back and counts its day again", async () => {
    await saveRun({ kind: "test", mode: "time-30", stats: long(), at: NOON, day: DAY, xp: 12 });
    const gone = await saveRun({ kind: "test", mode: "time-30", stats: short(), at: NOON + 1, day: DAY, xp: 3 });
    const before = await getDays();
    await deleteResult(gone.id);

    const change = await restoreResult(gone);
    // 900 ms + 300 ms, 7 + 3 characters, and the 15 points that never left.
    expect(change).toEqual({ day: DAY, row: { day: DAY, activeMs: 1200, runs: 2, chars: 10, xp: 15 } });
    expect(await getDays()).toEqual(before);
    expect((await recentResults({})).map((r) => r.id)).toContain(gone.id);
  });

  it("brings back a day that was taken off the calendar", async () => {
    const only = await saveRun({ kind: "test", mode: "time-30", stats: long(), at: NOON, day: DAY });
    await deleteResult(only.id);
    await restoreResult(only);
    expect(await getDays()).toEqual([{ day: DAY, activeMs: 900, runs: 1, chars: 7, xp: 0 }]);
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

describe("what is known on the two QWERTYs", () => {
  it("is one store, under the name every version of the site knows", async () => {
    const { learnFluencyFromRun } = await import("./db");
    const run = finishedRun("cat", "cat");
    await learnFromRun(run.record, run.stats, "qwerty", NOON);
    await learnFromRun(run.record, run.stats, "qwerty-uk", NOON + 5000);
    await updateKnowledge("qwerty-uk", "a", NOON, (k) => recordFinger(k, true, "2026-12-26"));
    await updateKnowledge("qwerty", "a", NOON, (k) => recordFinger(k, true, "2026-12-27"));
    await learnFluencyFromRun(run.record, "qwerty-uk", NOON);

    // Two runs of "cat", so two presses of a; two right answers, one from each; one press without hints.
    for (const layout of ["qwerty", "qwerty-uk"]) {
      expect((await getKeyStats(layout)).a.n, layout).toBe(2);
      expect((await getPairStats(layout)).ca.n, layout).toBe(2);
      const [a] = await getKnowledge(layout);
      expect([a.finger.streak, a.fluency.recent], layout).toEqual([2, [true]]);
    }
    const tables = [await db().keyStats.toArray(), await db().pairStats.toArray(), await db().knowledge.toArray()];
    expect(new Set(tables.flat().map((row) => row.layout))).toEqual(new Set(["qwerty"]));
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

describe("joinData", () => {
  const nothing = { put: {}, drop: {}, past: "p1" };

  it("shows everything stored, and what was remembered the last time", async () => {
    await saveRun({ kind: "test", mode: "time-30", stats: finishedRun("cat", "cat").stats, at: NOON });
    const first = await joinData((mine, past) => ({ ...nothing, result: [mine.results?.length, past] }));
    expect(first).toEqual([1, undefined]);
    expect(await joinData((_mine, past) => ({ ...nothing, result: past }))).toBe("p1");
  });

  it("writes and removes rows, in tables with one key and with two", async () => {
    const row = await saveRun({ kind: "test", mode: "time-30", stats: finishedRun("cat", "cat").stats, at: NOON });
    await learnFromRun(finishedRun("cat", "cat").record, finishedRun("cat", "cat").stats, "qwerty", NOON);
    await joinData(() => ({
      put: { results: [{ ...row, id: "new" }] },
      drop: { results: [row.id], keyStats: [["qwerty", "a"]] },
      past: null,
      result: null,
    }));
    expect((await recentResults({})).map((r) => r.id)).toEqual(["new"]);
    expect(Object.keys(await getKeyStats("qwerty")).sort()).toEqual(["c", "t"]);
  });

  it("changes nothing at all when the work in the middle fails", async () => {
    await joinData(() => ({ ...nothing, result: null }));
    await expect(joinData(() => { throw new Error("no"); })).rejects.toThrow("no");
    await expect(joinData(() => ({ put: { days: [{ day: "2026-12-26" }], results: [{ noId: 1 }] }, drop: {}, past: "p2", result: null }))).rejects.toThrow();
    expect(await getDays()).toEqual([]);
    expect(await joinData((_mine, past) => ({ ...nothing, result: past }))).toBe("p1");
  });

  it("forgets what it remembered when a backup is put in its place or everything is erased", async () => {
    for (const clear of [() => importData({ version: 1, tables: {} }), () => wipeData()]) {
      await joinData(() => ({ ...nothing, result: null }));
      await clear();
      expect(await joinData((_mine, past) => ({ ...nothing, result: past }))).toBeUndefined();
    }
  });

  it("is no part of a backup", async () => {
    await joinData(() => ({ ...nothing, past: { secret: 1 }, result: null }));
    expect(JSON.stringify(await exportData())).not.toContain("secret");
  });
});

describe("updateValue", () => {
  it("changes a stored value from what it is at that moment, however many changes come at once", async () => {
    await Promise.all(Array.from({ length: 20 }, (_, i) => updateValue<number>("n", (old) => (typeof old === "number" ? old : 0) + 1, i)));
    expect(await getValue("n")).toBe(20);
  });

  it("gives what is stored afterwards, and writes nothing when there is nothing to change", async () => {
    expect(await updateValue("list", () => [1], 5)).toEqual([1]);
    expect(await updateValue("list", () => undefined, 9)).toEqual([1]);
    expect((await db().kv.get("list"))?.updatedAt).toBe(5);
  });

  it("does not run through a round of syncing", async () => {
    await updateValue("totals", () => 10, 1);
    const [, after] = await Promise.all([
      joinData(() => ({ put: { kv: [{ key: "totals", value: 500, updatedAt: 2 }] }, drop: {}, past: null, result: null })),
      updateValue<number>("totals", (old) => (old as number) + 1, 3),
    ]);
    expect(after).toBe(501);
  });
});

describe("clearPast", () => {
  it("forgets what this device had in common with the others, and nothing else", async () => {
    const row = await saveRun({ kind: "test", mode: "time-30", stats: finishedRun("cat", "cat").stats, at: NOON });
    await joinData(() => ({ put: {}, drop: {}, past: { texts: "secret diary" }, result: null }));
    await clearPast();
    expect(await db().sync.count()).toBe(0);
    expect((await recentResults({})).map((r) => r.id)).toEqual([row.id]);
  });
});
