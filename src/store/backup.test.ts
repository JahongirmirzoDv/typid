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
  const first = { lastBackupAt: null, synced: false, daysPractised: 3, stepsDone: 5, now: 100 * DAY };

  it("reminds after five steps, on the third day of practice", () => {
    expect(shouldRemindBackup(first)).toBe(true);
    expect(shouldRemindBackup({ ...first, stepsDone: 4 })).toBe(false);
    expect(shouldRemindBackup({ ...first, daysPractised: 2 })).toBe(false);
  });
  it("leaves a learner alone whose progress is kept by syncing", () => {
    expect(shouldRemindBackup({ ...first, synced: true })).toBe(false);
  });
  it("reminds again thirty days after the last backup, also with sync on", () => {
    // 100 - 70 = 30 days, 100 - 71 = 29 days.
    for (const synced of [false, true]) {
      expect(shouldRemindBackup({ ...first, synced, lastBackupAt: 70 * DAY })).toBe(true);
      expect(shouldRemindBackup({ ...first, synced, lastBackupAt: 71 * DAY })).toBe(false);
    }
    // How many days were practised does not matter then.
    expect(shouldRemindBackup({ ...first, lastBackupAt: 0, daysPractised: 1 })).toBe(true);
  });
});
