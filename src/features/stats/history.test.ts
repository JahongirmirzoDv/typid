import { describe, expect, it } from "vitest";
import type { ResultRow } from "@/store/db";
import { DEFAULT_SORT, KINDS, ariaSort, filterByKind, historyCsv, nextSort, paginate, sortResults } from "./history";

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

  it("puts free writing last by accuracy, which it does not have", () => {
    const mixed = [
      row("zen", { mode: "zen", accuracy: 100 }),
      row("low", { accuracy: 90 }),
      row("high", { accuracy: 99 }),
    ];
    expect(ids(sortResults(mixed, { key: "accuracy", dir: "desc" }))).toEqual(["high", "low", "zen"]);
    expect(ids(sortResults(mixed, { key: "accuracy", dir: "asc" }))).toEqual(["low", "high", "zen"]);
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

  it("sorts the steps of one unit by their number, so step 3 comes before step 10", () => {
    // Shown as "F and J, step 3" to "F and J, step 12". Read letter by letter, "step 10" would come before "step 3".
    const steps = [10, 3, 12, 4, 11, 9, 6].map((n) => row(`step${n}`, { kind: "lesson", mode: `home-fj.${n}`, at: n }));
    expect(ids(sortResults(steps, { key: "mode", dir: "asc" }))).toEqual([
      "step3",
      "step4",
      "step6",
      "step9",
      "step10",
      "step11",
      "step12",
    ]);
    expect(ids(sortResults(steps, { key: "mode", dir: "desc" }))).toEqual([
      "step12",
      "step11",
      "step10",
      "step9",
      "step6",
      "step4",
      "step3",
    ]);
  });

  it("keeps the units themselves from A to Z, each with its steps in number order", () => {
    const mixed = [
      row("fj10", { kind: "lesson", mode: "home-fj.10" }), // "F and J, step 10"
      row("dk2", { kind: "lesson", mode: "home-dk.2" }), // "D and K, step 2"
      row("fj9", { kind: "lesson", mode: "home-fj.9" }), // "F and J, step 9"
      row("dk12", { kind: "lesson", mode: "home-dk.12" }), // "D and K, step 12"
    ];
    expect(ids(sortResults(mixed, { key: "mode", dir: "asc" }))).toEqual(["dk2", "dk12", "fj9", "fj10"]);
  });

  it("sorts timed tests by how long they are", () => {
    // Shown as "time 15", "time 30", "time 60" and "time 120". Letter by letter, "time 120" would come first.
    const tests = [60, 120, 15, 30].map((n) => row(`t${n}`, { kind: "test", mode: `time-${n}`, at: n }));
    expect(ids(sortResults(tests, { key: "mode", dir: "asc" }))).toEqual(["t15", "t30", "t60", "t120"]);
  });

  it("sorts recall rounds by the exercise name the table shows", () => {
    const recall = [
      row("dictation", { kind: "recall", mode: "recall-dictation" }), // shown as "Letter dictation"
      row("name", { kind: "recall", mode: "recall-name" }), // "What key is this?"
      row("find", { kind: "recall", mode: "recall-find" }), // "Find the key"
      row("part", { kind: "recall", mode: "recall-fill-part" }), // "Fill the keyboard, in part"
      row("fill", { kind: "recall", mode: "recall-fill" }), // "Fill the keyboard"
      row("sweep", { kind: "recall", mode: "recall-sweep" }), // "Finger sweep"
    ];
    // By id the order would be dictation, fill, fill-part, find, name, sweep.
    // By name: Fill the keyboard < Fill the keyboard, in part < Find the key < Finger sweep < Letter dictation < What key is this?
    expect(ids(sortResults(recall, { key: "mode", dir: "asc" }))).toEqual(["fill", "part", "find", "sweep", "dictation", "name"]);
    expect(ids(sortResults(recall, { key: "mode", dir: "desc" }))).toEqual(["name", "dictation", "sweep", "find", "part", "fill"]);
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

  it("knows Vim as a kind of its own", () => {
    expect(KINDS).toContain("vim");
    const rows = [row("a"), row("v", { kind: "vim", mode: "vim-words", wpm: 0, raw: 0, consistency: null, chars: [0, 0, 0, 0] })];
    expect(ids(filterByKind(rows, "vim"))).toEqual(["v"]);
    expect(ids(filterByKind(rows, "lesson"))).toEqual([]);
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
