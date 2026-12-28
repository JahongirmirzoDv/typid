import { describe, expect, it } from "vitest";
import type { Backup } from "@/store/backup";
import { backupHolds, backupNudge, forgetSavedPlaces, formatDay, lessonsDone, summarizeBackup } from "./data";

const backup = (patch: Partial<Backup> = {}): Backup => ({ app: "typid", version: 1, exportedAt: 123, ...patch });

describe("lessonsDone", () => {
  it("counts finished lessons only", () => {
    expect(lessonsDone({ a: { done: true }, b: { done: false }, c: { done: true } })).toBe(2);
  });

  it("counts nothing in anything that is not a set of lessons", () => {
    expect(lessonsDone(undefined)).toBe(0);
    expect(lessonsDone("lessons")).toBe(0);
    expect(lessonsDone([{ done: true }])).toBe(0);
    expect(lessonsDone({ a: null, b: 3 })).toBe(0);
  });
});

describe("summarizeBackup", () => {
  it("says when the backup was made and what is in it", () => {
    const summary = summarizeBackup(
      backup({
        settings: { theme: "ocean" },
        progress: { lessons: { a: { done: true }, b: { done: true } } },
        data: { version: 1, tables: { results: [{}, {}, {}] } },
      }),
    );
    expect(summary).toEqual({ madeAt: 123, hasSettings: true, lessons: 2, vimUnits: 0, results: 3 });
  });

  it("reports an empty backup as empty", () => {
    expect(summarizeBackup(backup())).toEqual({ madeAt: 123, hasSettings: false, lessons: 0, vimUnits: 0, results: 0 });
  });

  it("does not trust odd shapes", () => {
    const odd = backup({ settings: "x", progress: 7, data: { version: 1, tables: { results: "many" as never } } });
    expect(summarizeBackup(odd)).toEqual({ madeAt: 123, hasSettings: false, lessons: 0, vimUnits: 0, results: 0 });
    expect(summarizeBackup(backup({ exportedAt: "today" as never })).madeAt).toBeNull();
  });

  it("counts the finished units of the Vim course, whose steps are not kept as lessons", () => {
    const units = { "vim-words": { checkPassed: true }, "vim-hjkl": { checkPassed: true }, "vim-find": { checkPassed: false }, "home-fj": { checkPassed: true } };
    expect(summarizeBackup(backup({ progress: { lessons: {}, units } }))).toMatchObject({ lessons: 0, vimUnits: 2 });
  });
});

describe("backupHolds", () => {
  const holds = (patch: Partial<Parameters<typeof backupHolds>[0]>) =>
    backupHolds({ madeAt: null, hasSettings: true, lessons: 0, vimUnits: 0, results: 0, ...patch });

  it("names what a typing learner has", () => {
    expect(holds({ lessons: 12, results: 40 })).toBe("your settings, 12 finished lessons and 40 results");
    expect(holds({ hasSettings: false, lessons: 1, results: 1 })).toBe("1 finished lesson and 1 result");
  });

  it("says that there is nothing, when there is nothing", () => {
    expect(holds({})).toBe("your settings, 0 finished lessons and 0 results");
  });

  it("names the Vim units of somebody who learns both", () => {
    expect(holds({ lessons: 12, vimUnits: 30, results: 40 })).toBe("your settings, 12 finished lessons, 30 finished Vim units and 40 results");
  });

  it("does not tell somebody who only learns Vim that they finished 0 lessons", () => {
    expect(holds({ vimUnits: 1, results: 30 })).toBe("your settings, 1 finished Vim unit and 30 results");
  });
});

describe("formatDay", () => {
  it("writes the day in words", () => {
    expect(formatDay(new Date(2026, 11, 26, 15, 30).getTime())).toBe("26 December 2026");
    expect(formatDay(new Date(2027, 0, 5).getTime())).toBe("5 January 2027");
  });
});

describe("forgetSavedPlaces", () => {
  /** Session storage with only the parts the helper uses. */
  function store(entries: Record<string, string>) {
    const map = new Map(Object.entries(entries));
    return {
      map,
      get length() {
        return map.size;
      },
      key: (i: number) => [...map.keys()][i] ?? null,
      removeItem: (k: string) => void map.delete(k),
    };
  }

  it("forgets where every half-done unit stopped, and nothing else", () => {
    const s = store({
      "typid.lesson.home-fj": '{"v":1,"index":9}',
      "typid.test.bannerDismissed": "1",
      "typid.lesson.home-dk": '{"v":1,"index":2}',
      "another.site": "x",
    });
    forgetSavedPlaces(s);
    expect([...s.map.keys()]).toEqual(["typid.test.bannerDismissed", "another.site"]);
  });

  it("leaves storage with no saved place as it is", () => {
    const empty = store({});
    forgetSavedPlaces(empty);
    expect(empty.map.size).toBe(0);
    const other = store({ "typid.test.bannerDismissed": "1" });
    forgetSavedPlaces(other);
    expect([...other.map.keys()]).toEqual(["typid.test.bannerDismissed"]);
  });
});

describe("backupNudge", () => {
  const DAY = 86_400_000;
  const now = 100 * DAY;
  /** `n` finished lessons. */
  const lessons = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`unit.${i}`, { done: true }]));

  it("asks a learner with no backup for a first one", () => {
    // 40 lessons (5 or more), first seen 60 days ago (14 or more), never backed up.
    expect(backupNudge({ lastBackupAt: null, firstSeenAt: now - 60 * DAY, lessons: lessons(40), units: {}, now })).toEqual({
      fact: "You have learned a lot and have no backup yet.",
      ask: "Download one now so it cannot be lost.",
    });
  });

  it("asks for a new one when the last backup is a month old", () => {
    // Backed up 40 days ago (30 or more).
    expect(backupNudge({ lastBackupAt: now - 40 * DAY, firstSeenAt: 0, lessons: lessons(40), units: {}, now })).toEqual({
      fact: "Your last backup is more than a month old.",
      ask: "Download a new one so it stays up to date.",
    });
  });

  it("says nothing when no backup is due", () => {
    // 4 lessons is under the 5 that count as "learned a lot".
    expect(backupNudge({ lastBackupAt: null, firstSeenAt: now - 60 * DAY, lessons: lessons(4), units: {}, now })).toBeNull();
    // First seen 13 days ago: under two weeks.
    expect(backupNudge({ lastBackupAt: null, firstSeenAt: now - 13 * DAY, lessons: lessons(40), units: {}, now })).toBeNull();
    // Backed up 3 days ago.
    expect(backupNudge({ lastBackupAt: now - 3 * DAY, firstSeenAt: 0, lessons: lessons(40), units: {}, now })).toBeNull();
    // Lessons that are not a set of lessons count as none.
    expect(backupNudge({ lastBackupAt: null, firstSeenAt: 0, lessons: "many", units: "many", now })).toBeNull();
  });

  it("asks somebody who only learns Vim: the steps of those units are not kept as lessons", () => {
    const vim = (units: unknown) => backupNudge({ lastBackupAt: null, firstSeenAt: now - 60 * DAY, lessons: {}, units, now });
    expect(vim({ "vim-words": { checkPassed: true } })?.fact).toBe("You have learned a lot and have no backup yet.");
    expect(vim({ "vim-words": { checkPassed: false } })).toBeNull();
    // The lessons of a typing unit are counted one by one already.
    expect(vim({ "home-fj": { checkPassed: true } })).toBeNull();
  });
});
