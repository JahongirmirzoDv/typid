import { describe, expect, it } from "vitest";
import { newKnowledge, recordPlace } from "@/engine/mastery";
import type { KnowledgeRow, ResultRow } from "@/store/db";
import { DEFAULT_PROGRESS, type Progress } from "@/store/progress";
import { changesTo, mergeProgress, mergeTables, sameTables, asSent, CHARTS_KEPT, type Tables } from "./merge";

const NOON = Date.UTC(2026, 11, 26, 12);

const result = (id: string, over: Partial<ResultRow> = {}): ResultRow => ({
  id,
  at: NOON,
  day: "2026-12-26",
  kind: "test",
  mode: "time-30",
  wpm: 50,
  raw: 52,
  accuracy: 96,
  consistency: 70,
  durationMs: 30_000,
  chars: [100, 2, 0, 0],
  updatedAt: NOON,
  ...over,
});
const day = (d: string, activeMs: number, runs: number, chars: number, xp: number) => ({ day: d, activeMs, runs, chars, xp });
const stat = (key: string, n: number, lastSeen: number, emaMs = 200) => ({ layout: "qwerty", key, n, emaMs, emaErr: 0.1, lastSeen, updatedAt: lastSeen });
const ids = (t: Tables) => (t.results ?? []).map((r) => (r as ResultRow).id).sort();

describe("mergeTables: things with an id", () => {
  const base: Tables = { results: [result("a"), result("b")] };

  it("keeps what either device added", () => {
    const out = mergeTables(base, { results: [...base.results!, result("mine")] }, { results: [...base.results!, result("theirs")] });
    expect(ids(out)).toEqual(["a", "b", "mine", "theirs"]);
  });

  it("carries a delete to the other device, whichever side made it", () => {
    expect(ids(mergeTables(base, { results: [result("a")] }, base))).toEqual(["a"]);
    expect(ids(mergeTables(base, base, { results: [result("b")] }))).toEqual(["b"]);
  });

  it("deletes nothing the first time two devices meet: there is no common past to compare with", () => {
    expect(ids(mergeTables(null, { results: [result("a")] }, { results: [result("b")] }))).toEqual(["a", "b"]);
  });

  it("does not believe a side that has suddenly lost everything", () => {
    const many: Tables = { results: Array.from({ length: 40 }, (_, i) => result(`r${i}`)) };
    expect(ids(mergeTables(many, { results: [] }, many))).toHaveLength(40);
    expect(ids(mergeTables(many, many, { results: [] }))).toHaveLength(40);
    // One result deleted out of one is a learner tidying up, and so are many out of more.
    expect(ids(mergeTables({ results: [result("a")] }, { results: [] }, { results: [result("a")] }))).toEqual([]);
    expect(ids(mergeTables(many, { results: many.results!.slice(0, 5) }, many))).toHaveLength(5);
  });

  it("keeps words off the list that were practised away, however many, even all of them", () => {
    const words: Tables = { missedWords: Array.from({ length: 40 }, (_, i) => ({ word: `w${i}`, count: 1, lastAt: NOON })) };
    expect(mergeTables(words, { missedWords: words.missedWords!.slice(24) }, words).missedWords).toHaveLength(16);
    expect(mergeTables(words, { missedWords: [] }, words).missedWords).toEqual([]);
  });
});

describe("the figures of results", () => {
  const long = result("a", { wpm: 52.38461538461539, raw: 53.1, accuracy: 97.14285714, consistency: null, durationMs: 30012.400000095367 });

  it("are sent with two decimals: the rest is never shown, and doubles the size of a copy", () => {
    const [sent] = asSent({ results: [long] }).results as ResultRow[];
    expect(sent).toEqual({ ...long, wpm: 52.38, accuracy: 97.14, durationMs: 30012 });
    // Sending what was received changes nothing more, or two devices would go on correcting each other.
    expect(asSent({ results: [sent] }).results).toEqual([sent]);
    expect(long.wpm).toBe(52.38461538461539);
  });

  it("stay exact on the device that has them so", () => {
    expect(mergeTables(null, { results: [long] }, asSent({ results: [long] })).results).toEqual([long]);
  });
});

describe("the charts of results", () => {
  const seconds = { burst: [50, 60], wpm: [50, 55], errors: [0, 1] };
  const charted = (id: string, at = NOON) => result(id, { seconds, at });

  it("are sent with the newest results only: they are the largest part of a result", () => {
    const all: Tables = { results: Array.from({ length: CHARTS_KEPT + 2 }, (_, i) => charted(`r${i}`, NOON + i)) };
    const sent = asSent(all).results as ResultRow[];
    expect(sent.map((r) => r.id)).toEqual((all.results as ResultRow[]).map((r) => r.id));
    expect(sent.filter((r) => r.seconds === undefined).map((r) => r.id)).toEqual(["r0", "r1"]);
    expect((all.results as ResultRow[])[0].seconds).toBeDefined();
  });

  it("reach the other device, and stay on a device that has them", () => {
    const with_: Tables = { results: [charted("a")] };
    const without: Tables = { results: [result("a")] };
    // Whichever side has the chart keeps it, or the two would go on correcting each other for ever.
    for (const base of [null, with_, without]) {
      expect(mergeTables(base, with_, without).results).toEqual(with_.results);
      expect(mergeTables(base, without, with_).results).toEqual(with_.results);
    }
    expect(changesTo(without, with_).put).toEqual(with_);
  });

  it("do not hide a delete made elsewhere", () => {
    const mine: Tables = { results: [charted("a"), charted("b")] };
    expect(mergeTables({ results: [result("a"), result("b")] }, mine, { results: [result("a")] }).results).toEqual([charted("a")]);
  });
});

describe("mergeTables: things that are counted", () => {
  it("adds up what both devices counted since they last met, once", () => {
    // 60 s and 2 runs together; then one device typed 30 s more, the other 45 s more.
    const base: Tables = { days: [day("2026-12-26", 60_000, 2, 200, 100)] };
    const mine: Tables = { days: [day("2026-12-26", 90_000, 3, 300, 160)] };
    const theirs: Tables = { days: [day("2026-12-26", 105_000, 4, 350, 190)] };
    // 60 + 30 + 45 = 135 s; 2 + 1 + 2 = 5 runs; 200 + 100 + 150 = 450; 100 + 60 + 90 = 250.
    expect(mergeTables(base, mine, theirs).days).toEqual([day("2026-12-26", 135_000, 5, 450, 250)]);
  });

  it("takes the larger number when there is no common past, so a restored backup is never counted twice", () => {
    const mine: Tables = { days: [day("2026-12-26", 90_000, 3, 300, 160)] };
    const theirs: Tables = { days: [day("2026-12-26", 60_000, 4, 200, 190)] };
    expect(mergeTables(null, mine, theirs).days).toEqual([day("2026-12-26", 90_000, 4, 300, 190)]);
  });

  it("counts a day from the results of both when there is no common past", () => {
    // Different runs on the same day: 30 s + 45 s, 102 + 102 characters.
    const mine: Tables = { results: [result("a", { durationMs: 30_000 })], days: [day("2026-12-26", 30_000, 1, 102, 60)] };
    const theirs: Tables = { results: [result("b", { durationMs: 45_000 })], days: [day("2026-12-26", 45_000, 1, 102, 90)] };
    expect(mergeTables(null, mine, theirs).days).toEqual([day("2026-12-26", 75_000, 2, 204, 90)]);
  });

  it("adds the presses of a key and keeps the speed of whoever used it last", () => {
    const base: Tables = { keyStats: [stat("e", 10, NOON)] };
    const mine: Tables = { keyStats: [stat("e", 14, NOON + 5, 180)] };
    const theirs: Tables = { keyStats: [stat("e", 13, NOON + 9, 150)] };
    expect(mergeTables(base, mine, theirs).keyStats).toEqual([stat("e", 17, NOON + 9, 150)]);
  });

  it("adds both when the two devices happened to count exactly the same", () => {
    const both: Tables = { keyStats: [stat("e", 13, NOON + 5)], days: [day("2026-12-26", 90_000, 3, 300, 160)] };
    const out = mergeTables({ keyStats: [stat("e", 10, NOON)], days: [day("2026-12-26", 60_000, 2, 200, 100)] }, both, structuredClone(both));
    expect(out.keyStats).toEqual([stat("e", 16, NOON + 5)]);
    // 60 + 30 + 30 s, 2 + 1 + 1 runs, 200 + 100 + 100, 100 + 60 + 60.
    expect(out.days).toEqual([day("2026-12-26", 120_000, 4, 400, 220)]);
  });

  it("adds what both counted of something that was not there when they last met", () => {
    // They have met, and neither had pressed E yet: 4 here and 3 there are 7, not 4.
    const out = mergeTables(
      {},
      { keyStats: [stat("e", 4, NOON + 5)], missedWords: [{ word: "cat", count: 2, lastAt: NOON }], days: [day("2026-12-26", 9, 1, 9, 9)] },
      { keyStats: [stat("e", 3, NOON)], missedWords: [{ word: "cat", count: 1, lastAt: NOON }], days: [day("2026-12-26", 5, 1, 5, 5)] },
    );
    expect(out.keyStats).toEqual([stat("e", 7, NOON + 5)]);
    expect(out.missedWords).toEqual([{ word: "cat", count: 3, lastAt: NOON }]);
    expect(out.days).toEqual([day("2026-12-26", 14, 2, 14, 14)]);
  });

  it("counts a day again from its results when both devices changed it, so one result deleted on both is taken off once", () => {
    const [a, b] = [result("a", { durationMs: 30_000 }), result("b", { durationMs: 45_000 })];
    const base: Tables = { results: [a, b], days: [day("2026-12-26", 75_000, 2, 204, 90)] };
    const after: Tables = { results: [b], days: [day("2026-12-26", 45_000, 1, 102, 90)] };
    expect(mergeTables(base, after, structuredClone(after)).days).toEqual([day("2026-12-26", 45_000, 1, 102, 90)]);
    const none: Tables = { results: [], days: [day("2026-12-26", 0, 0, 0, 90)] };
    expect(mergeTables(base, none, structuredClone(none)).days).toEqual([day("2026-12-26", 0, 0, 0, 90)]);
  });

  it("counts a day again when one device deleted its only run, which removed the day there, and the other practised", () => {
    const [bad, good] = [result("bad", { durationMs: 30_000 }), result("good", { durationMs: 30_000 })];
    const base: Tables = { results: [bad], days: [day("2026-12-26", 30_000, 1, 102, 0)] };
    const laptop: Tables = { results: [], days: [] };
    const phone: Tables = { results: [bad, good], days: [day("2026-12-26", 60_000, 2, 204, 50)] };
    const right = { results: [good], days: [day("2026-12-26", 30_000, 1, 102, 50)] };
    for (const [m, t] of [[laptop, phone], [phone, laptop]]) {
      const out = mergeTables(base, m, t);
      expect({ results: out.results, days: out.days }).toEqual(right);
    }
  });

  it("counts results from before their day was kept, too", () => {
    const old = (id: string) => result(id, { day: undefined, durationMs: 30_000 });
    const [a, b, mine, theirs] = [old("a"), old("b"), result("m", { durationMs: 30_000 }), result("t", { durationMs: 30_000 })];
    const base: Tables = { results: [a, b], days: [day("2026-12-26", 60_000, 2, 204, 0)] };
    const out = mergeTables(
      base,
      { results: [a, b, mine], days: [day("2026-12-26", 90_000, 3, 306, 0)] },
      { results: [a, b, theirs], days: [day("2026-12-26", 90_000, 3, 306, 0)] },
    );
    expect(out.days).toEqual([day("2026-12-26", 120_000, 4, 408, 0)]);
    // They are sent with their day, and a device that has one without takes it over: two time zones do not argue.
    expect((asSent({ results: [a] }).results as ResultRow[])[0].day).toBe("2026-12-26");
    expect(mergeTables(null, { results: [a] }, { results: [{ ...a, day: "2026-12-25" }] }).results).toEqual([{ ...a, day: "2026-12-25" }]);
  });

  it("keeps layouts apart", () => {
    const other = { ...stat("e", 3, NOON), layout: "dvorak" };
    expect(mergeTables(null, { keyStats: [stat("e", 5, NOON)] }, { keyStats: [other] }).keyStats).toHaveLength(2);
  });

  it("adds missed words, and forgets one that was cleared", () => {
    const word = (w: string, count: number, lastAt = NOON) => ({ word: w, count, lastAt });
    const base: Tables = { missedWords: [word("their", 2), word("cat", 1)] };
    const out = mergeTables(base, { missedWords: [word("their", 3, NOON + 1), word("cat", 1)] }, { missedWords: [word("their", 4, NOON + 2)] });
    expect(out.missedWords).toEqual([word("their", 5, NOON + 2)]);
  });
});

describe("mergeTables: what is known about a key", () => {
  const known = (over: Partial<KnowledgeRow> = {}): KnowledgeRow => ({ ...newKnowledge("e", NOON), layout: "qwerty", updatedAt: NOON, ...over });
  const only = (row: KnowledgeRow): Tables => ({ knowledge: [row] });

  it("takes the side that changed", () => {
    const base = known();
    const learned = { ...base, ...recordPlace(base, { correct: true, ms: 900 }, "2026-12-27"), updatedAt: NOON + 9 } as KnowledgeRow;
    expect(mergeTables(only(base), only(learned), only(base)).knowledge).toEqual([learned]);
    expect(mergeTables(only(base), only(base), only(learned)).knowledge).toEqual([learned]);
  });

  it("never loses a light that either device lit", () => {
    const base = known();
    const mine = known({ place: { streak: 3, lastDay: "2026-12-28", lit: true }, updatedAt: NOON + 1 });
    const theirs = known({ finger: { streak: 2, lastDay: "2026-12-27", lit: true }, updatedAt: NOON + 2 });
    const [out] = mergeTables(only(base), only(mine), only(theirs)).knowledge as KnowledgeRow[];
    expect([out.place.lit, out.finger.lit]).toEqual([true, true]);
    expect(out.place).toEqual(mine.place);
    expect(out.finger).toEqual(theirs.finger);
  });

  it("puts days of fluency from two devices together", () => {
    const recent = Array.from({ length: 30 }, () => true);
    const mine = known({ fluency: { recent, days: ["2026-12-26"], lit: false }, updatedAt: NOON + 1 });
    const theirs = known({ fluency: { recent, days: ["2026-12-27"], lit: false }, updatedAt: NOON + 2 });
    const [out] = mergeTables(only(known()), only(mine), only(theirs)).knowledge as KnowledgeRow[];
    expect(out.fluency).toEqual({ recent, days: ["2026-12-26", "2026-12-27"], lit: true });
  });

  it("follows the latest review answer, and the earlier of two dates before there is one", () => {
    const mine = known({ review: { box: 3, due: NOON + 9e8, last: NOON + 10 }, updatedAt: NOON + 10 });
    const theirs = known({ review: { box: 0, due: NOON + 20, last: NOON + 20 }, updatedAt: NOON + 20 });
    expect((mergeTables(only(known()), only(mine), only(theirs)).knowledge as KnowledgeRow[])[0].review).toEqual(theirs.review);
    const early = known({ review: { box: 0, due: NOON + 1, last: null } });
    const late = known({ review: { box: 0, due: NOON + 2, last: null } });
    expect((mergeTables(null, only(late), only(early)).knowledge as KnowledgeRow[])[0].review.due).toBe(NOON + 1);
  });
});

describe("mergeTables: texts, bookmarks and small notes", () => {
  const text = (id: string, body: string, updatedAt: number) => ({ id, title: id, text: body, createdAt: NOON, updatedAt });

  it("keeps the newer of two versions", () => {
    const base: Tables = { texts: [text("t", "old", NOON)] };
    const out = mergeTables(base, { texts: [text("t", "mine", NOON + 5)] }, { texts: [text("t", "theirs", NOON + 9)] });
    expect(out.texts).toEqual([text("t", "theirs", NOON + 9)]);
  });

  it("carries a delete, but not over a text the other device has changed since", () => {
    const base: Tables = { texts: [text("gone", "x", NOON), text("changed", "x", NOON)] };
    const theirs: Tables = { texts: [text("gone", "x", NOON), text("changed", "better", NOON + 9)] };
    expect(mergeTables(base, { texts: [] }, theirs).texts).toEqual([text("changed", "better", NOON + 9)]);
  });

  const kv = (key: string, value: unknown, updatedAt: number) => ({ key, value, updatedAt });

  it("keeps the better of two best recall rounds, not the later", () => {
    const key = "recall.best.qwerty.find";
    const good = kv(key, { correct: 20, total: 20, avgMs: 900, at: NOON }, NOON);
    const later = kv(key, { correct: 15, total: 20, avgMs: 900, at: NOON + 9 }, NOON + 9);
    expect(mergeTables(null, { kv: [good] }, { kv: [later] }).kv).toEqual([good]);
    expect(mergeTables(null, { kv: [later] }, { kv: [good] }).kv).toEqual([good]);
  });

  it("keeps every day of the daily challenge that either device played, and the first try of a day", () => {
    const tryAt = (at: number) => ({ wpm: 40, accuracy: 95, at });
    const days20 = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`2026-12-${String(i + 6).padStart(2, "0")}`, tryAt(NOON + i)]));
    const phone = { "2026-12-26": tryAt(NOON + 99), "2026-12-25": tryAt(NOON - 5) };
    const key = "practice.daily";
    for (const [m, t] of [[days20, phone], [phone, days20]]) {
      const [row] = mergeTables(null, { kv: [kv(key, m, NOON)] }, { kv: [kv(key, t, NOON + 9)] }).kv as { value: Record<string, unknown> }[];
      expect(Object.keys(row.value)).toHaveLength(21);
      expect(row.value["2026-12-25"]).toEqual(tryAt(NOON - 5));
    }
  });

  it("puts the finished parts of today's session together", () => {
    const part = (at: number, skipped = false) => ({ at, skipped });
    const review = (n: number) => ({ keys: ["e", "i", "r"], first: Object.fromEntries(["e", "i", "r"].slice(0, n).map((k) => [k, true])), again: [] });
    const unit = { id: "home-dk", title: "D and K", newKeys: ["d", "k"], minutes: 6 };
    const laptop = { day: "2026-12-26", review: review(3), unit, done: { review: part(1), weak: part(2, true) } };
    const phone = { day: "2026-12-26", review: review(1), unit: null, done: { text: part(3), weak: part(4) } };
    const key = "today.2026-12-26";
    for (const [m, t] of [[laptop, phone], [phone, laptop]]) {
      const [row] = mergeTables(null, { kv: [kv(key, m, NOON)] }, { kv: [kv(key, t, NOON + 9)] }).kv as { value: unknown }[];
      // A part that was done counts for more than one that was skipped.
      expect(row.value).toEqual({ day: "2026-12-26", review: review(3), unit, done: { review: part(1), weak: part(4), text: part(3) } });
    }
  });

  it("keeps the assignments a teacher made on either device, the newest first", () => {
    const made = (...at: number[]) => at.map((n) => ({ code: `1.c${n}`, at: n }));
    const list = (rows: unknown, at: number) => kv("teacher-assignments", rows, at);
    const out = mergeTables(null, { kv: [list(made(9, 3), 9)] }, { kv: [list(made(7, 3), 7)] }).kv;
    expect(out).toEqual([list(made(9, 7, 3), 9)]);
    // Eight are kept, as on the teacher's page. Something else in its place does no harm.
    const many = mergeTables(null, { kv: [list(made(16, 14, 12, 10, 8, 6), 16)] }, { kv: [list(made(15, 13, 11, 9, 7), 15)] }).kv as { value: unknown[] }[];
    expect(many[0].value).toEqual(made(16, 15, 14, 13, 12, 11, 10, 9));
    expect(mergeTables(null, { kv: [list("odd", 9)] }, { kv: [list(made(7), 7)] }).kv).toEqual([list(made(7), 9)]);
  });

  it("never sends the badge totals, and keeps this device's own only while its results are all there is", () => {
    const totals = kv("motivation.totals", { v: 1, runs: { test: 1 } }, NOON);
    const other = kv("own.text", "x", NOON);
    const mine: Tables = { results: [result("a")], kv: [totals, other] };
    expect(asSent(mine).kv).toEqual([other]);
    // Nothing new from the others: they still count what is here.
    expect(mergeTables(null, mine, { results: [result("a")], kv: [] }).kv).toEqual([totals, other]);
    // With results from elsewhere, or without one that was deleted, they are counted again from the results.
    expect(mergeTables(null, mine, { results: [result("b")] }).kv).toEqual([other]);
    expect(mergeTables({ results: [result("a")] }, mine, { results: [], kv: [other] }).kv).toEqual([other]);
  });
});

describe("mergeTables: in general", () => {
  const a: Tables = { results: [result("a")], days: [day("2026-12-26", 5, 1, 1, 1)], keyStats: [stat("e", 2, NOON)] };

  it("changes nothing when neither side changed, and is the other side when only that one did", () => {
    const b: Tables = { results: [result("a"), result("b")], days: [day("2026-12-26", 9, 2, 2, 2)], keyStats: [stat("e", 4, NOON + 1)] };
    expect(sameTables(mergeTables(a, a, a), a)).toBe(true);
    expect(sameTables(mergeTables(a, a, b), b)).toBe(true);
    expect(sameTables(mergeTables(a, b, a), b)).toBe(true);
  });

  it("does not depend on the order of rows, and leaves its arguments alone", () => {
    const frozen = JSON.stringify(a);
    const shuffled: Tables = { ...a, results: [...a.results!].reverse() };
    expect(sameTables(a, shuffled)).toBe(true);
    mergeTables(a, { results: [] }, a);
    expect(JSON.stringify(a)).toBe(frozen);
  });

  it("skips rows that are not rows, and tables it does not know", () => {
    const odd = { results: [null, 5, { noId: true }, result("ok")], strange: [{ id: 1 }], days: "no" } as unknown as Tables;
    const out = mergeTables(null, odd, {});
    expect(ids(out)).toEqual(["ok"]);
    expect(out).not.toHaveProperty("strange");
    expect(out.days).toEqual([]);
  });
});

describe("changesTo", () => {
  it("names only the rows to write and the keys to remove, so that a round does not rewrite everything", () => {
    const mine: Tables = { results: [result("a"), result("b")], keyStats: [stat("e", 1, NOON), stat("f", 1, NOON)] };
    const merged: Tables = { results: [result("a"), result("c")], keyStats: [stat("e", 2, NOON)] };
    expect(changesTo(mine, merged)).toEqual({
      put: { results: [result("c")], keyStats: [stat("e", 2, NOON)] },
      drop: { results: ["b"], keyStats: [["qwerty", "f"]] },
    });
    expect(changesTo(mine, structuredClone(mine))).toEqual({ put: {}, drop: {} });
  });
});

describe("mergeProgress", () => {
  const p = (over: Partial<Progress> = {}): Progress => ({ ...DEFAULT_PROGRESS, ...over });
  const unit = (over = {}) => ({ stars: 1 as const, checkPassed: true, bestAccuracy: 92, bestWpm: 20, attempts: 2, completedAt: NOON, ...over });

  it("adds the points both devices earned since they last met, once", () => {
    // 100 together; +40 here, +25 there.
    expect(mergeProgress(p({ xp: 100 }), p({ xp: 140 }), p({ xp: 125 }), []).xp).toBe(165);
    // No common past: the larger, never the sum.
    expect(mergeProgress(null, p({ xp: 140 }), p({ xp: 125 }), []).xp).toBe(140);
    // Unless the days that are now together hold more than either.
    expect(mergeProgress(null, p({ xp: 140 }), p({ xp: 125 }), [day("a", 0, 0, 0, 140), day("b", 0, 0, 0, 90)]).xp).toBe(230);
  });

  it("keeps the best of each unit and adds the attempts", () => {
    const out = mergeProgress(
      p({ units: { "home-fj": unit() } }),
      p({ units: { "home-fj": unit({ stars: 3, attempts: 3, bestAccuracy: 99 }) } }),
      p({ units: { "home-fj": unit({ bestWpm: 31, attempts: 4, completedAt: NOON + 9 }), "home-dk": unit() } }),
      [],
    );
    expect(out.units).toEqual({ "home-fj": unit({ stars: 3, attempts: 5, bestAccuracy: 99, bestWpm: 31 }), "home-dk": unit() });
  });

  it("adds the attempts at a unit that both began after they last met", () => {
    const out = mergeProgress(p(), p({ units: { "home-fj": unit({ attempts: 3 }) } }), p({ units: { "home-fj": unit({ attempts: 2 }) } }), []);
    expect(out.units["home-fj"].attempts).toBe(5);
    expect(mergeProgress(null, p({ units: { "home-fj": unit({ attempts: 3 }) } }), p({ units: { "home-fj": unit({ attempts: 2 }) } }), []).units["home-fj"].attempts).toBe(3);
  });

  it("keeps every badge with the day it was first earned", () => {
    const out = mergeProgress(null, p({ badges: { a: 5, b: 9 } }), p({ badges: { b: 7, c: 8 } }), []);
    expect(out.badges).toEqual({ a: 5, b: 7, c: 8 });
  });

  it("joins the days of two devices into one streak", () => {
    const streak = (current: number, lastDay: string) => ({ current, best: current, lastDay, freezes: 0 });
    // The 24th and 25th here, the 26th there: three days in a row.
    const days = ["2026-12-24", "2026-12-25", "2026-12-26"].map((d) => day(d, 60_000, 1, 50, 10));
    const out = mergeProgress(null, p({ streak: streak(2, "2026-12-25") }), p({ streak: streak(1, "2026-12-26") }), days);
    expect(out.streak).toEqual({ current: 3, best: 3, lastDay: "2026-12-26", freezes: 0 });
  });

  it("agrees on one streak on both devices, also about the days it can still survive", () => {
    const mine = { current: 1, best: 9, lastDay: "2026-12-26", freezes: 2 };
    const theirs = { current: 1, best: 1, lastDay: "2026-12-26", freezes: 0 };
    const days = [day("2026-12-26", 1, 1, 1, 1)];
    const [a, b] = [mergeProgress(null, p({ streak: mine }), p({ streak: theirs }), days), mergeProgress(null, p({ streak: theirs }), p({ streak: mine }), days)];
    expect(a.streak).toEqual(mine);
    expect(b.streak).toEqual(mine);
  });

  it("finds the days in between when both streaks look the same", () => {
    // Both reached 16 on the 17th by using a freeze; one practised on the 15th, the other on the 16th.
    const streak = { current: 16, best: 16, lastDay: "2026-12-17", freezes: 1 };
    const days = Array.from({ length: 17 }, (_, i) => day(`2026-12-${String(i + 1).padStart(2, "0")}`, 60_000, 1, 50, 10));
    expect(mergeProgress(p({ streak }), p({ streak }), p({ streak }), days).streak).toMatchObject({ current: 17, best: 17, lastDay: "2026-12-17" });
  });

  it("counts a day that earned points, also when its result was deleted later", () => {
    const streak = (current: number, lastDay: string) => ({ current, best: current, lastDay, freezes: 0 });
    const days = [day("2026-12-24", 60_000, 1, 50, 10), day("2026-12-25", 0, 0, 0, 10), day("2026-12-26", 60_000, 1, 50, 10)];
    expect(mergeProgress(null, p({ streak: streak(1, "2026-12-26") }), p({ streak: streak(1, "2026-12-25") }), days).streak.current).toBe(3);
  });

  it("never shortens a streak because old days are no longer stored", () => {
    const long = { current: 40, best: 52, lastDay: "2026-12-26", freezes: 2 };
    expect(mergeProgress(null, p({ streak: long }), p(), [day("2026-12-26", 1, 1, 1, 1)]).streak).toEqual(long);
  });

  it("takes the first visit, the last backup, and answers a new device has not been given", () => {
    const mine = p({ firstSeenAt: 9, lastBackupAt: 5 });
    const theirs = p({ firstSeenAt: 3, lastBackupAt: 7, profile: "new", onboardedAt: 4, certificateName: "Sam" });
    expect(mergeProgress(null, mine, theirs, [])).toMatchObject({ firstSeenAt: 3, lastBackupAt: 7, profile: "new", onboardedAt: 4, certificateName: "Sam" });
  });

  it("follows the side that changed an answer", () => {
    const base = p({ certificateName: "Sam", profile: "new", onboardedAt: 4 });
    const renamed = { ...base, certificateName: "Samira" };
    expect(mergeProgress(base, renamed, base, []).certificateName).toBe("Samira");
    expect(mergeProgress(base, base, renamed, []).certificateName).toBe("Samira");
  });
});
