import { describe, expect, it } from "vitest";
import type { Backup } from "@/store/backup";
import { backupNudge, forgetSavedPlaces, formatDay, lessonsDone, summarizeBackup } from "./data";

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
    expect(summary).toEqual({ madeAt: 123, hasSettings: true, lessons: 2, results: 3 });
  });

  it("reports an empty backup as empty", () => {
    expect(summarizeBackup(backup())).toEqual({ madeAt: 123, hasSettings: false, lessons: 0, results: 0 });
  });

  it("does not trust odd shapes", () => {
    const odd = backup({ settings: "x", progress: 7, data: { version: 1, tables: { results: "many" as never } } });
    expect(summarizeBackup(odd)).toEqual({ madeAt: 123, hasSettings: false, lessons: 0, results: 0 });
    expect(summarizeBackup(backup({ exportedAt: "today" as never })).madeAt).toBeNull();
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
    expect(backupNudge({ lastBackupAt: null, firstSeenAt: now - 60 * DAY, lessons: lessons(40), now })).toEqual({
      fact: "You have learned a lot and have no backup yet.",
      ask: "Download one now so it cannot be lost.",
    });
  });

  it("asks for a new one when the last backup is a month old", () => {
    // Backed up 40 days ago (30 or more).
    expect(backupNudge({ lastBackupAt: now - 40 * DAY, firstSeenAt: 0, lessons: lessons(40), now })).toEqual({
      fact: "Your last backup is more than a month old.",
      ask: "Download a new one so it stays up to date.",
    });
  });

  it("says nothing when no backup is due", () => {
    // 4 lessons is under the 5 that count as "learned a lot".
    expect(backupNudge({ lastBackupAt: null, firstSeenAt: now - 60 * DAY, lessons: lessons(4), now })).toBeNull();
    // First seen 13 days ago: under two weeks.
    expect(backupNudge({ lastBackupAt: null, firstSeenAt: now - 13 * DAY, lessons: lessons(40), now })).toBeNull();
    // Backed up 3 days ago.
    expect(backupNudge({ lastBackupAt: now - 3 * DAY, firstSeenAt: 0, lessons: lessons(40), now })).toBeNull();
    // Lessons that are not a set of lessons count as none.
    expect(backupNudge({ lastBackupAt: null, firstSeenAt: 0, lessons: "many", now })).toBeNull();
  });
});
