import { describe, expect, it } from "vitest";
import { newKnowledge } from "@/engine/mastery";
import { soundRows, soundTables } from "./rows";

const NOON = Date.UTC(2026, 11, 27, 12);
const good: Record<string, Record<string, unknown>> = {
  results: { id: "a", at: NOON, kind: "test", mode: "time-30", wpm: 50, raw: 52, accuracy: 96, consistency: null, durationMs: 30_000, chars: [1, 0, 0, 0], updatedAt: NOON },
  keyStats: { layout: "qwerty", key: "e", n: 4, emaMs: null, emaErr: 0.1, lastSeen: NOON, updatedAt: NOON },
  pairStats: { layout: "qwerty", pair: "th", n: 4, emaMs: 120, emaErr: 0, lastSeen: NOON, updatedAt: NOON },
  knowledge: { ...newKnowledge("e", NOON), layout: "qwerty", updatedAt: NOON },
  missedWords: { word: "their", count: 2, lastAt: NOON },
  days: { day: "2026-12-27", activeMs: 5, runs: 1, chars: 9, xp: 3 },
  texts: { id: "t", title: "Mine", text: "words", createdAt: NOON, updatedAt: NOON },
  bookmarks: { bookId: "alice", page: 3, updatedAt: NOON },
  scores: { id: "s", game: "climber", score: 9, at: NOON },
  kv: { key: "anything", value: { of: ["any", "shape"] }, updatedAt: NOON },
};

describe("soundRows", () => {
  it("lets every kind of row through as the site writes it, unchanged", () => {
    for (const [table, row] of Object.entries(good)) expect(soundRows(table, [row]), table).toEqual([row]);
  });

  it("lets through what older versions left out and later ones may add", () => {
    const { consistency: _a, updatedAt: _b, ...older } = good.results;
    expect(soundRows("results", [older])).toEqual([older]);
    const newer = { ...good.days, streak: 4 };
    expect(soundRows("days", [newer])).toEqual([newer]);
  });

  it("drops a row whose key is missing, or whose numbers and lists are something else", () => {
    const bad: [string, Record<string, unknown>][] = [
      ["results", { id: 5 }],
      ["results", { id: "" }],
      ["results", { wpm: "fast" }],
      ["results", { wpm: null }],
      ["results", { at: Number.NaN }],
      ["results", { durationMs: Number.POSITIVE_INFINITY }],
      ["results", { chars: "no" }],
      ["results", { chars: [1, 2] }],
      ["results", { chars: [1, 2, null, 4] }],
      ["results", { mode: 7 }],
      ["results", { info: "text" }],
      ["results", { seconds: { burst: 5 } }],
      ["keyStats", { n: "4" }],
      ["keyStats", { layout: null }],
      ["knowledge", { place: null }],
      ["knowledge", { fluency: { recent: "x", days: [], lit: false } }],
      ["knowledge", { review: { box: 1 } }],
      ["missedWords", { count: {} }],
      ["days", { day: "yesterday" }],
      ["days", { xp: 1e300 }],
      ["texts", { text: { html: "x" } }],
      ["texts", { title: 5 }],
      ["bookmarks", { page: "3" }],
      ["scores", { score: [] }],
      ["kv", { key: 5 }],
    ];
    for (const [table, patch] of bad) expect(soundRows(table, [{ ...good[table], ...patch }]), `${table} ${JSON.stringify(patch)}`).toEqual([]);
    for (const odd of [null, 5, "x", [good.days]]) expect(soundRows("days", [odd])).toEqual([]);
    expect(soundRows("days", "no")).toEqual([]);
    expect(soundRows("unknown", [good.days])).toEqual([]);
  });

  it("says whether anything was dropped", () => {
    expect(soundTables({ days: [good.days], strange: [1] })).toEqual({ tables: { days: [good.days] }, sound: true });
    expect(soundTables({ days: [good.days, 5] })).toEqual({ tables: { days: [good.days] }, sound: false });
    expect(soundTables({ days: "no" }).sound).toBe(false);
    expect(soundTables(null)).toEqual({ tables: {}, sound: true });
  });
});
