import { describe, expect, it } from "vitest";
import { backupFileName, parseBackup, shouldRemindBackup } from "./backup";

const valid = {
  app: "typid",
  version: 1,
  exportedAt: 1000,
  settings: { theme: "paper" },
  progress: { xp: 5 },
  data: { version: 1, tables: { results: [] } },
};

describe("parseBackup", () => {
  it("accepts a Typid backup file", () => {
    const r = parseBackup(JSON.stringify(valid));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.backup.settings).toEqual({ theme: "paper" });
  });

  it("rejects text that is not JSON", () => {
    expect(parseBackup("not json")).toEqual({ ok: false, reason: "This file is not a Typid backup." });
  });

  it("rejects JSON from some other app", () => {
    expect(parseBackup(JSON.stringify({ app: "other", version: 1 })).ok).toBe(false);
  });

  it("rejects a backup made by a newer version of the site", () => {
    const r = parseBackup(JSON.stringify({ ...valid, version: 99 }));
    expect(r).toEqual({ ok: false, reason: "This backup was made by a newer version of Typid. Reload the site and try again." });
  });

  it("tolerates a backup with missing sections", () => {
    const r = parseBackup(JSON.stringify({ app: "typid", version: 1, exportedAt: 1 }));
    expect(r.ok).toBe(true);
  });
});

describe("backupFileName", () => {
  it("names the file after the day it was made", () => {
    expect(backupFileName("2026-12-26")).toBe("typid-backup-2026-12-26.json");
  });
});

describe("shouldRemindBackup", () => {
  const DAY = 86_400_000;
  it("does not nag someone who has barely started", () => {
    expect(shouldRemindBackup({ lastBackupAt: null, firstSeenAt: 0, lessonsDone: 2, now: 30 * DAY })).toBe(false);
  });
  it("reminds after two weeks of use without any backup", () => {
    expect(shouldRemindBackup({ lastBackupAt: null, firstSeenAt: 0, lessonsDone: 20, now: 15 * DAY })).toBe(true);
    expect(shouldRemindBackup({ lastBackupAt: null, firstSeenAt: 0, lessonsDone: 20, now: 5 * DAY })).toBe(false);
  });
  it("reminds again thirty days after the last backup", () => {
    expect(shouldRemindBackup({ lastBackupAt: 10 * DAY, firstSeenAt: 0, lessonsDone: 20, now: 45 * DAY })).toBe(true);
    expect(shouldRemindBackup({ lastBackupAt: 10 * DAY, firstSeenAt: 0, lessonsDone: 20, now: 20 * DAY })).toBe(false);
  });
});
