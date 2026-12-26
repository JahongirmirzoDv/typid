import { describe, expect, it } from "vitest";
import type { ResultRow } from "@/store/db";
import { DEFAULT_SORT, ariaSort, filterByKind, historyCsv, nextSort, paginate, sortResults } from "./history";

function row(id: string, patch: Partial<ResultRow> = {}): ResultRow {
  return {
    id,
    at: 0,
    kind: "test",
    mode: "time-30",
    wpm: 40,
    raw: 42,
    accuracy: 96,
    consistency: 70,
    durationMs: 30_000,
    chars: [100, 4, 0, 0],
    updatedAt: 0,
    ...patch,
  };
}

const ids = (rows: readonly ResultRow[]) => rows.map((r) => r.id);

describe("sortResults", () => {
  const rows = [
    row("a", { at: 100, wpm: 40, consistency: 60, mode: "words-25", kind: "test" }),
    row("b", { at: 300, wpm: 55, consistency: null, mode: "home-fj", kind: "lesson" }),
    row("c", { at: 200, wpm: 40, consistency: 80, mode: "time-30", kind: "test" }),
  ];

  it("shows the newest first by default", () => {
    expect(DEFAULT_SORT).toEqual({ key: "at", dir: "desc" });
    expect(ids(sortResults(rows, DEFAULT_SORT))).toEqual(["b", "c", "a"]);
    expect(ids(sortResults(rows, { key: "at", dir: "asc" }))).toEqual(["a", "c", "b"]);
  });

  it("sorts by a number and puts the newer of two equal rows first", () => {
    expect(ids(sortResults(rows, { key: "wpm", dir: "desc" }))).toEqual(["b", "c", "a"]);
    expect(ids(sortResults(rows, { key: "wpm", dir: "asc" }))).toEqual(["c", "a", "b"]);
  });

  it("sorts text from A to Z", () => {
    expect(ids(sortResults(rows, { key: "mode", dir: "asc" }))).toEqual(["b", "c", "a"]);
    expect(ids(sortResults(rows, { key: "kind", dir: "asc" }))).toEqual(["b", "c", "a"]);
    expect(ids(sortResults(rows, { key: "kind", dir: "desc" }))).toEqual(["c", "a", "b"]);
  });

  it("sorts the mode column by the words it shows, not by the stored id", () => {
    const mixed = [
      row("shift", { kind: "lesson", mode: "caps-left-shift.2" }), // shown as "Left Shift, step 2"
      row("dk", { kind: "lesson", mode: "home-dk.12" }), // "D and K, step 12"
      row("pairs", { kind: "practice", mode: "practice-slow-pairs" }), // "slow pairs"
      row("rain", { kind: "game", mode: "word-rain" }), // "Word Rain"
      row("time", { kind: "test", mode: "time-30" }), // "time 30"
    ];
    // By id the order would start "caps-…", "home-…": Left Shift before D and K.
    expect(ids(sortResults(mixed, { key: "mode", dir: "asc" }))).toEqual(["dk", "shift", "pairs", "time", "rain"]);
    expect(ids(sortResults(mixed, { key: "mode", dir: "desc" }))).toEqual(["rain", "time", "pairs", "shift", "dk"]);
  });

  it("keeps rows with no consistency at the end either way", () => {
    expect(ids(sortResults(rows, { key: "consistency", dir: "desc" }))).toEqual(["c", "a", "b"]);
    expect(ids(sortResults(rows, { key: "consistency", dir: "asc" }))).toEqual(["a", "c", "b"]);
  });

  it("does not change the list it was given", () => {
    const before = ids(rows);
    sortResults(rows, { key: "wpm", dir: "asc" });
    expect(ids(rows)).toEqual(before);
  });
});

describe("nextSort", () => {
  it("flips the direction when the same column is chosen again", () => {
    expect(nextSort({ key: "wpm", dir: "desc" }, "wpm")).toEqual({ key: "wpm", dir: "asc" });
    expect(nextSort({ key: "wpm", dir: "asc" }, "wpm")).toEqual({ key: "wpm", dir: "desc" });
  });

  it("starts numbers and dates high to low, and text from A to Z", () => {
    expect(nextSort(DEFAULT_SORT, "accuracy")).toEqual({ key: "accuracy", dir: "desc" });
    expect(nextSort({ key: "wpm", dir: "asc" }, "at")).toEqual({ key: "at", dir: "desc" });
    expect(nextSort(DEFAULT_SORT, "mode")).toEqual({ key: "mode", dir: "asc" });
    expect(nextSort(DEFAULT_SORT, "kind")).toEqual({ key: "kind", dir: "asc" });
  });
});

describe("ariaSort", () => {
  it("names the sorted column for screen readers", () => {
    expect(ariaSort({ key: "wpm", dir: "desc" }, "wpm")).toBe("descending");
    expect(ariaSort({ key: "wpm", dir: "asc" }, "wpm")).toBe("ascending");
    expect(ariaSort({ key: "wpm", dir: "asc" }, "at")).toBe("none");
  });
});

describe("filterByKind", () => {
  const rows = [row("a"), row("b", { kind: "lesson" }), row("c", { kind: "game" })];
  it("keeps one kind, or everything", () => {
    expect(ids(filterByKind(rows, "lesson"))).toEqual(["b"]);
    expect(ids(filterByKind(rows, "all"))).toEqual(["a", "b", "c"]);
    expect(filterByKind(rows, "recall")).toEqual([]);
  });
});

describe("paginate", () => {
  const rows = Array.from({ length: 45 }, (_, i) => row(`r${i + 1}`));

  it("cuts the list into pages", () => {
    const first = paginate(rows, 1, 20);
    expect(first.rows).toHaveLength(20);
    expect(first).toMatchObject({ page: 1, pages: 3, from: 1, to: 20, total: 45 });
    const last = paginate(rows, 3, 20);
    expect(ids(last.rows)).toEqual(["r41", "r42", "r43", "r44", "r45"]);
    expect(last).toMatchObject({ page: 3, pages: 3, from: 41, to: 45, total: 45 });
  });

  it("brings a page number that is out of range back inside", () => {
    expect(paginate(rows, 9, 20).page).toBe(3);
    expect(paginate(rows, 0, 20).page).toBe(1);
    expect(paginate(rows, Number.NaN, 20).page).toBe(1);
  });

  it("has one empty page for an empty list", () => {
    expect(paginate([], 1, 20)).toEqual({ rows: [], page: 1, pages: 1, from: 0, to: 0, total: 0 });
  });
});

describe("historyCsv", () => {
  it("writes a header and one line per result, in the order given", () => {
    const csv = historyCsv(
      [
        row("a", { at: 2, mode: "time-30", wpm: 41.236, raw: 44, accuracy: 96.5, consistency: 71.25, durationMs: 30_000 }),
        row("b", { at: 1, kind: "lesson", mode: "home, fj", wpm: 20, raw: 21, accuracy: 100, consistency: null, durationMs: 12_500 }),
      ],
      (at) => `day ${at}`,
    );
    expect(csv).toBe(
      [
        "date,kind,mode,wpm,raw,accuracy,consistency,seconds",
        "day 2,test,time-30,41.24,44,96.5,71.25,30",
        'day 1,lesson,"home, fj",20,21,100,,12.5',
        "",
      ].join("\r\n"),
    );
  });
});
