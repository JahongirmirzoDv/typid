import { describe, expect, it } from "vitest";
import type { Backup } from "@/store/backup";
import { formatDay, lessonsDone, summarizeBackup } from "./data";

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
