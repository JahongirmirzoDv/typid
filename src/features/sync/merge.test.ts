import { describe, expect, it } from "vitest";
import { newKnowledge, recordPlace } from "@/engine/mastery";
import { newVimKnowledge, type VimKnowledge } from "@/engine/vimSkill";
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

  describe("the plan of a day's session", () => {
    const key = "today.2026-12-26";
    const part = (at: number, skipped = false) => ({ at, skipped });
    const unit = (id: string) => ({ id, title: id, newKeys: [], minutes: 4 });
    const plan = (at: number, ...units: string[]) => ({ at, kind: "usual", away: null, units: units.map(unit), weak: false, text: null, drills: null });
    const record = (over: Record<string, unknown>) => ({ day: "2026-12-26", review: null, unit: null, done: {}, ...over });
    /** Merged both ways round: both devices must come to the same. */
    const both = (base: unknown, m: unknown, t: unknown) => {
      const past = base === null ? null : { kv: [kv(key, base, NOON)] };
      // A device that changed nothing still has the very row the two had in common.
      const [mine, theirs] = [kv(key, m, m === base ? NOON : NOON + 5), kv(key, t, NOON + 9)];
      const one = mergeTables(past, { kv: [mine] }, { kv: [theirs] }).kv as { value: Record<string, unknown> }[];
      expect(mergeTables(past, { kv: [theirs] }, { kv: [mine] }).kv).toEqual(one);
      return one[0].value;
    };

    it("is the one of the device that opened the day first, with its unit", () => {
      const early = record({ unit: unit("tour"), plan: plan(1, "tour", "home"), done: { new: part(3), "unit:home": part(4) } });
      const late = record({ unit: unit("home"), plan: plan(2, "home", "fingers"), done: { new: part(5), "unit:fingers": part(6), weak: part(7) } });
      expect(both(null, early, late)).toEqual({
        ...early,
        // "new" on the other device was another unit. What it did besides still counts.
        done: { new: part(3), "unit:home": part(4), "unit:fingers": part(6), weak: part(7) },
      });
      // Nor does it stand for the first unit when that one is still to be done.
      expect(both(null, { ...early, done: {} }, late).done).toEqual({ "unit:fingers": part(6), weak: part(7) });
      // Opened in the same moment: any of the two, but the same one on both.
      expect(["tour", "home"]).toContain((both(null, { ...early, plan: plan(2, "tour", "home") }, late).unit as { id: string }).id);
    });

    it("outlives a device with last week's version, which drops what it does not know", () => {
      const start = record({ unit: unit("tour"), plan: plan(1, "tour", "home"), done: { new: part(3), "unit:home": part(4) } });
      // It read the record, did a part, and wrote back only the fields it has.
      const old = record({ unit: unit("tour"), done: { new: part(3), weak: part(8) } });
      const whole = { ...start, done: { ...start.done, weak: part(8) } };
      // Nothing changed here since the two last met, and still the plan stays.
      expect(both(start, start, old)).toEqual(whole);
      expect(both(start, { ...start, done: { ...start.done, text: part(9) } }, old)).toEqual({ ...whole, done: { ...whole.done, text: part(9) } });
      expect(both(null, start, old)).toEqual(whole);
      // And it has nothing against a day that only the old version knows.
      expect(both(old, old, { ...old, done: { ...old.done, text: part(9) } })).toEqual({ ...old, done: { ...old.done, text: part(9) } });
    });

    it("goes before a unit that last week's version picked on its own", () => {
      const back = record({ unit: unit("dk"), plan: { ...plan(5, "dk"), kind: "back", away: 10 } });
      const old = record({ unit: unit("sl"), done: { new: part(2, true) } });
      expect(both(null, back, old)).toEqual(back);
      // A day of drills has no unit, and takes none.
      const fast = record({ plan: { ...plan(5), kind: "fast" }, done: { speed: part(7) } });
      expect(both(null, fast, record({ done: { weak: part(2) } }))).toEqual({ ...fast, done: { speed: part(7), weak: part(2) } });
    });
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

describe("mergeTables: notes about Vim", () => {
  const kv = (key: string, value: unknown, updatedAt: number) => ({ key, value, updatedAt });
  type Note = { key: string; value: unknown; updatedAt: number };
  /** One note merged both ways round: both devices must come to the same. `base` null: the two never met. "none": they met, without this note. */
  const both = (base: Note | null | "none", mine: Note, theirs: Note): Note => {
    const past: Tables | null = base === null ? null : { kv: base === "none" ? [] : [base] };
    const one = mergeTables(past, { kv: [mine] }, { kv: [theirs] }).kv as Note[];
    expect(mergeTables(past, { kv: [theirs] }, { kv: [mine] }).kv).toEqual(one);
    expect(one).toHaveLength(1);
    return one[0];
  };

  describe("one command", () => {
    const light = (streak: number, day: string | null, lit = false) => ({ streak, lastDay: day, lit });
    const skill = (over: Partial<VimKnowledge> = {}, at = NOON) => kv("vim.skill.find", { ...newVimKnowledge("find", NOON), ...over }, at);

    it("adds what both devices counted since they last met", () => {
      const out = both(skill({ used: 10, missed: 2 }), skill({ used: 13, missed: 2 }, NOON + 5), skill({ used: 11, missed: 4 }, NOON + 9));
      // 10 + 3 + 1 used, 2 + 0 + 2 missed.
      expect(out.value).toMatchObject({ id: "find", used: 14, missed: 4 });
      expect(out.updatedAt).toBe(NOON + 9);
    });

    it("adds them, too, when both counted exactly the same", () => {
      expect(both(skill({ used: 10 }), skill({ used: 12 }, NOON + 5), skill({ used: 12 }, NOON + 5)).value).toMatchObject({ used: 14 });
    });

    it("takes the larger count when the two never met: one may hold a backup of the other", () => {
      expect(both(null, skill({ used: 12, missed: 1 }, NOON + 5), skill({ used: 7, missed: 3 }, NOON + 9)).value).toMatchObject({ used: 12, missed: 3 });
    });

    it("adds what both counted of a command that was met on both since they last met", () => {
      const mine = skill({ introduced: NOON + 7, used: 3 }, NOON + 9);
      const theirs = skill({ introduced: NOON + 2, used: 4, missed: 1 }, NOON + 5);
      expect(both("none", mine, theirs).value).toMatchObject({ introduced: NOON + 2, used: 7, missed: 1 });
    });

    it("keeps a light that either device lit, and one that a miss turned off where only that changed", () => {
      const base = skill({ do: light(2, "2026-12-26"), know: light(2, "2026-12-26", true) });
      const mine = skill({ do: light(3, "2026-12-27", true), know: light(2, "2026-12-26", true) }, NOON + 5);
      const theirs = skill({ do: light(2, "2026-12-26"), know: light(0, "2026-12-26"), choose: light(1, "2026-12-28") }, NOON + 9);
      expect(both(base, mine, theirs).value).toMatchObject({ do: light(3, "2026-12-27", true), know: light(0, "2026-12-26"), choose: light(1, "2026-12-28") });
      // Both changed the same light: nothing earned is taken away.
      expect(both(base, mine, skill({ do: light(0, "2026-12-26") }, NOON + 9)).value).toMatchObject({ do: light(3, "2026-12-27", true) });
    });

    it("follows the later review", () => {
      const passed = { box: 3, due: NOON + 4 * 86_400_000, last: NOON + 10 };
      const missed = { box: 0, due: NOON + 20, last: NOON + 20 };
      expect(both(skill(), skill({ review: passed }, NOON + 10), skill({ review: missed }, NOON + 20)).value).toMatchObject({ review: missed });
      expect(both(null, skill({ review: passed }, NOON + 10), skill({}, NOON + 20)).value).toMatchObject({ review: passed });
    });

    it("keeps the good one of two when the other is damaged, and does not trust a damaged past", () => {
      const good = skill({ used: 5 });
      const bad = kv("vim.skill.find", { id: "find", used: "lots" }, NOON + 99);
      expect(both("none", good, bad)).toEqual(good);
      expect(both(null, bad, good)).toEqual(good);
      // A note of another command under this name is damaged, too.
      expect(both(null, good, kv("vim.skill.find", newVimKnowledge("till", NOON), NOON + 99))).toEqual(good);
      expect(both(bad, skill({ used: 6 }, NOON + 5), skill({ used: 4 }, NOON + 9)).value).toMatchObject({ used: 6 });
    });

    it("carries over what a newer version of the site has added to it", () => {
      const mine = kv("vim.skill.find", { ...newVimKnowledge("find", NOON), used: 1, later: "x" }, NOON + 9);
      expect(both(skill(), mine, skill({ used: 1 }, NOON + 5)).value).toMatchObject({ used: 2, later: "x" });
    });
  });

  describe("a slow habit", () => {
    const habit = (n: number, fixed: number, last: number) => kv("vim.habit.steps-down", { id: "steps-down", n, fixed, last }, last);

    it("adds up how often it was seen and dropped", () => {
      // 5 + 2 + 1 and 1 + 0 + 3
      expect(both(habit(5, 1, NOON), habit(7, 1, NOON + 9), habit(6, 4, NOON + 5))).toEqual(habit(8, 4, NOON + 9));
      expect(both("none", habit(2, 0, NOON + 9), habit(1, 1, NOON + 5))).toEqual(habit(3, 1, NOON + 9));
      expect(both(null, habit(2, 0, NOON + 9), habit(1, 1, NOON + 5))).toEqual(habit(2, 1, NOON + 9));
    });

    it("keeps the good one of two when the other is damaged", () => {
      expect(both("none", habit(2, 0, NOON), kv("vim.habit.steps-down", { n: 9 }, NOON + 9))).toEqual(habit(2, 0, NOON));
    });
  });

  it("keeps the better answer to a golf hole, whichever came later", () => {
    const best = (keys: number, ms: number, at: number) => kv("vim.best.golf-swap", { keys, ms, at }, at);
    expect(both(null, best(8, 9000, NOON), best(9, 100, NOON + 9))).toEqual(best(8, 9000, NOON));
    expect(both(best(12, 5000, NOON - 9), best(8, 9000, NOON), best(8, 7000, NOON + 9))).toEqual(best(8, 7000, NOON + 9));
    expect(both("none", best(8, 7000, NOON), kv("vim.best.golf-swap", { keys: 1 }, NOON + 9))).toEqual(best(8, 7000, NOON));
  });

  it("begins the course where the last placement said", () => {
    const placed = (stages: string[], at: number) => kv("vim.placed", { stages, at }, at);
    expect(both(null, placed(["start"], NOON), placed([], NOON + 9))).toEqual(placed([], NOON + 9));
    expect(both(placed([], NOON - 9), placed(["start", "move"], NOON + 9), placed(["start"], NOON))).toEqual(placed(["start", "move"], NOON + 9));
  });

  it("keeps a job that was done alone before one that was done with help, whichever came later", () => {
    const done = (keys: number, at: number, help = {}) => kv("vim.best.job-soup", { keys, ms: 9000, at, ...help }, at);
    const helped = { helped: true };
    expect(both(null, done(90, NOON), done(60, NOON + 9, helped))).toEqual(done(90, NOON));
    expect(both(done(70, NOON - 9, helped), done(60, NOON + 9, helped), done(90, NOON))).toEqual(done(90, NOON));
    expect(both("none", done(70, NOON, helped), done(60, NOON + 9, helped))).toEqual(done(60, NOON + 9, helped));
  });

  it("keeps the first finish of every Edit of the day, with help or without", () => {
    const tried = (keys: number, at: number) => ({ keys, at, helped: keys > 10 });
    const mine = kv("vim.daily", { "2026-12-27": tried(9, NOON - 100), "2026-12-28": tried(5, NOON + 50) }, NOON + 50);
    const theirs = kv("vim.daily", { "2026-12-26": tried(7, NOON - 200), "2026-12-28": tried(11, NOON + 9) }, NOON + 9);
    expect(both(null, mine, theirs)).toEqual(
      kv("vim.daily", { "2026-12-26": tried(7, NOON - 200), "2026-12-27": tried(9, NOON - 100), "2026-12-28": tried(11, NOON + 9) }, NOON + 50),
    );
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
