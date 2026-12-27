import { describe, expect, it, vi } from "vitest";
import { FILE_MAX_BYTES, FILES_MAX, openFiles, readResults, type PickedFile } from "./files";
import { resultsText, type ResultsFile } from "./results";

const AT = Date.UTC(2026, 11, 27, 12);

const FILE: ResultsFile = {
  what: "typid-assignment-results",
  version: 1,
  assignment: { id: "3k.1abc", title: "Week 3", stars: 2 },
  name: "Ada",
  madeAt: AT,
  lessons: [
    { id: "home-fj", stars: 3, learned: true, accuracy: 98.4, wpm: null, lastAt: AT - 1000, minutes: 6.4 },
    { id: "home-dk", stars: 0, learned: false, accuracy: null, wpm: null, lastAt: null, minutes: 0 },
  ],
};

/** The file with some of its parts replaced, as text. */
const text = (patch: Record<string, unknown> = {}) => JSON.stringify({ ...FILE, ...patch });
/** The file with some parts of its first lesson replaced. */
const lesson = (patch: Record<string, unknown>) => text({ lessons: [{ ...FILE.lessons[0], ...patch }, FILE.lessons[1]] });
const reasonOf = (raw: string) => {
  const read = readResults(raw);
  return read.ok ? "" : read.reason;
};

const NOT_OURS = "This is not a results file from Typid.";
const CHANGED = "Part of this file is missing or was changed. Ask for a new one.";

describe("readResults", () => {
  it("reads what the pupil's page wrote", () => {
    expect(readResults(resultsText(FILE))).toEqual({ ok: true, file: FILE });
  });

  it("reads a file that an editor saved with a byte-order mark", () => {
    expect(readResults(`\ufeff${text()}`)).toEqual({ ok: true, file: FILE });
  });

  it("refuses a file that is something else", () => {
    for (const other of ["", "hello", "{", "null", "5", "[]", "{}", '{"app":"something-else","version":1}', "\u0000\u0001"]) {
      expect(reasonOf(other), other).toBe(NOT_OURS);
    }
  });

  it("knows a Typid backup, which a pupil may hand in by mistake", () => {
    expect(reasonOf('{"app":"typid","version":1,"exportedAt":1,"settings":{}}')).toBe(
      "This is a backup, not results. Ask for the file from the Your assignment page.",
    );
  });

  it("says when a file comes from a newer version of the site", () => {
    expect(reasonOf(text({ version: 2 }))).toBe("This file was made by a newer version of Typid. Reload this page and try again.");
    expect(reasonOf(text({ version: "1" }))).toBe(CHANGED);
  });

  it("cleans the name and the title", () => {
    const read = readResults(text({ name: " A\u202eda\n<b> ", assignment: { ...FILE.assignment, title: "Week\u0000 3" } }));
    expect(read).toMatchObject({ ok: true, file: { name: "Ada <b>", assignment: { title: "Week 3" } } });
    expect(readResults(text({ name: "n".repeat(900) }))).toMatchObject({ file: { name: "n".repeat(40) } });
  });

  it("refuses a file with a part missing or of the wrong kind", () => {
    const bad: string[] = [
      text({ name: "" }),
      text({ name: 7 }),
      text({ assignment: null }),
      text({ assignment: { ...FILE.assignment, id: "" } }),
      text({ assignment: { ...FILE.assignment, id: "<script>" } }),
      text({ assignment: { ...FILE.assignment, title: "\u200b" } }),
      text({ assignment: { ...FILE.assignment, stars: 4 } }),
      text({ madeAt: "yesterday" }),
      text({ madeAt: 1e300 }),
      text({ madeAt: 5 }),
      text({ lessons: {} }),
      text({ lessons: [] }),
      text({ lessons: [null] }),
      text({ lessons: Array.from({ length: 41 }, () => FILE.lessons[0]) }),
      text({ lessons: [FILE.lessons[0], FILE.lessons[0]] }),
      lesson({ id: 3 }),
      lesson({ stars: 4 }),
      lesson({ stars: 1.5 }),
      lesson({ stars: -1 }),
      lesson({ learned: "yes" }),
      lesson({ accuracy: 101 }),
      lesson({ accuracy: "98" }),
      lesson({ accuracy: undefined }),
      lesson({ wpm: -3 }),
      lesson({ wpm: 5000 }),
      lesson({ lastAt: "today" }),
      lesson({ minutes: -1 }),
      lesson({ minutes: 1e12 }),
      lesson({ minutes: null }),
    ];
    for (const raw of bad) expect(reasonOf(raw), raw).toBe(CHANGED);
  });

  it("takes only the fields it knows", () => {
    const read = readResults(text({ extra: "x", lessons: [{ ...FILE.lessons[0], html: "<b>" }, FILE.lessons[1]] }));
    expect(read).toEqual({ ok: true, file: FILE });
  });

  it("keeps a lesson this copy of the site does not have, so that it is counted, and refuses a file with no other", () => {
    const future = { ...FILE.lessons[0], id: "from-the-future" };
    expect(readResults(text({ lessons: [FILE.lessons[0], future] }))).toMatchObject({ ok: true, file: { lessons: [FILE.lessons[0], future] } });
    expect(reasonOf(text({ lessons: [future] }))).toBe("This copy of Typid does not have any of its lessons. Reload this page and try again.");
  });
});

describe("openFiles", () => {
  const picked = (name: string, body: string, size = body.length): PickedFile => ({ name, size, text: async () => body });
  const held = (n: number): ResultsFile[] => Array.from({ length: n }, (_, i) => ({ ...FILE, name: `Open ${i}` }));

  it("reads every file and lists the ones it cannot read, by name, with the reason", async () => {
    const opened = await openFiles([picked("ada.json", text()), picked("notes.txt", "hello"), picked("sam.json", text({ name: "Sam" }))], []);
    expect(opened.files.map((f) => f.name)).toEqual(["Ada", "Sam"]);
    expect(opened.refused).toEqual([{ name: "notes.txt", reason: NOT_OURS }]);
  });

  it("does not even read a file over 200 kB", async () => {
    const big = { name: "big.json", size: FILE_MAX_BYTES + 1, text: vi.fn(async () => text()) };
    const opened = await openFiles([big, picked("full.json", text(), FILE_MAX_BYTES)], []);
    expect(FILE_MAX_BYTES).toBe(200_000);
    expect(big.text).not.toHaveBeenCalled();
    expect(opened.files).toHaveLength(1);
    expect(opened.refused).toEqual([{ name: "big.json", reason: "This file is too big to be a results file." }]);
  });

  it("holds at most 100 files at once, counting the ones already open", async () => {
    const many = Array.from({ length: 4 }, (_, i) => picked(`${i}.json`, text({ name: `Pupil ${i}` })));
    const opened = await openFiles(many, held(98));
    expect(FILES_MAX).toBe(100);
    expect(opened.files.map((f) => f.name)).toEqual(["Pupil 0", "Pupil 1"]);
    expect(opened.refused).toEqual([
      { name: "2.json", reason: "100 files are open already, and that is the most." },
      { name: "3.json", reason: "100 files are open already, and that is the most." },
    ]);
  });

  it("takes a file that is open already only once, so a whole folder can be chosen again", async () => {
    const opened = await openFiles([picked("ada.json", text()), picked("sam.json", text({ name: "Sam" })), picked("sam (1).json", text({ name: "Sam" }))], [FILE]);
    expect(opened).toEqual({ files: [{ ...FILE, name: "Sam" }], refused: [] });
    const full = await openFiles([picked("open 3.json", text({ name: "Open 3" }))], held(100));
    expect(full).toEqual({ files: [], refused: [] });
  });

  it("does not let files that cannot be read take the place of ones that can", async () => {
    const opened = await openFiles([picked("bad.json", "x"), picked("ok.json", text())], held(99));
    expect(opened.files).toHaveLength(1);
    expect(opened.refused).toHaveLength(1);
  });

  it("goes on when the browser cannot open one of them, such as a folder", async () => {
    const folder: PickedFile = { name: "class", size: 96, text: () => Promise.reject(new Error("NotReadableError")) };
    const opened = await openFiles([folder, picked("ada.json", text())], []);
    expect(opened.files).toHaveLength(1);
    expect(opened.refused).toEqual([{ name: "class", reason: "This file could not be opened." }]);
  });

  it("cleans the names of the files it lists", async () => {
    const opened = await openFiles([picked("a\u202egnp.exe\n", "x"), picked("\u200b", "x")], []);
    expect(opened.refused.map((r) => r.name)).toEqual(["agnp.exe", "A file with no name"]);
  });
});
