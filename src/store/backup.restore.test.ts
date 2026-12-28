import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ResultRow } from "./db";

// A working localStorage, installed before the stores are imported.
const data = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => data.get(k) ?? null,
  setItem: (k: string, v: string) => void data.set(k, v),
  removeItem: (k: string) => void data.delete(k),
});

const { useProgress } = await import("./progress");
const { useSettings } = await import("./settings");
const { createBackup, eraseEverything, parseBackup, restoreBackup } = await import("./backup");
const { db, joinData, wipeData } = await import("./db");
const { readSync, startSync, stopSync, updateSync } = await import("./syncState");

const NOW = Date.UTC(2026, 11, 26, 12);

const result = (id: string, wpm: number): ResultRow => ({
  id,
  at: 1,
  kind: "test",
  mode: "time-30",
  wpm,
  raw: wpm,
  accuracy: 99,
  consistency: 80,
  durationMs: 30_000,
  chars: [1, 0, 0, 0],
  updatedAt: 1,
});

function fileWith(parts: Record<string, unknown>) {
  const parsed = parseBackup(JSON.stringify({ app: "typid", version: 1, ...parts }));
  if (!parsed.ok) throw new Error(parsed.reason);
  return parsed.backup;
}

beforeEach(async () => {
  data.clear();
  await wipeData();
  useProgress.getState().reset();
  useSettings.getState().reset();
});

describe("restoreBackup", () => {
  it("replaces settings, progress and data with the file's", async () => {
    useProgress.getState().patch({ xp: 5000 });
    useSettings.getState().set("targetWpm", 80);
    await db().results.put(result("mine", 50));

    await restoreBackup(
      fileWith({
        exportedAt: NOW,
        settings: { targetWpm: 20 },
        progress: { xp: 10 },
        data: { version: 1, tables: { results: [result("theirs", 12)] } },
      }),
    );

    expect((await db().results.toArray()).map((r) => r.id)).toEqual(["theirs"]);
    expect(useProgress.getState().xp).toBe(10);
    expect(useSettings.getState().targetWpm).toBe(20);
  });

  // One row the database refuses is enough to undo the whole import; a full disk or a closed tab
  // does the same. The learner's progress and settings must then be left as they were too.
  it("changes nothing when the data cannot be imported", async () => {
    useProgress.getState().patch({ xp: 5000 });
    useSettings.getState().set("targetWpm", 80);
    await db().results.put(result("mine", 50));

    const file = fileWith({
      exportedAt: NOW,
      settings: { targetWpm: 20 },
      progress: { xp: 10 },
      data: { version: 1, tables: { results: [{ wpm: 12 /* no id */ }] } },
    });
    await expect(restoreBackup(file)).rejects.toBeTruthy();

    expect((await db().results.toArray()).map((r) => r.id)).toEqual(["mine"]);
    expect(useProgress.getState().xp).toBe(5000);
    expect(useSettings.getState().targetWpm).toBe(80);
  });

  // The file is put together before "last backup" is set, so a first backup says none was ever made.
  it("remembers when the restored backup was made", async () => {
    useProgress.getState().patch({ xp: 300, firstSeenAt: 1 });
    const backup = await createBackup(NOW);
    expect((backup.progress as { lastBackupAt: number | null }).lastBackupAt).toBeNull();

    await eraseEverything();
    await restoreBackup(backup);

    expect(useProgress.getState().xp).toBe(300);
    expect(useProgress.getState().lastBackupAt).toBe(NOW);
  });

  it("carries a UK keyboard in a form that an older version can open too", async () => {
    useSettings.getState().set("layout", "qwerty-uk");
    const backup = await createBackup(NOW);
    // Such a version keeps any text it finds here, and has no keyboard to draw for "qwerty-uk".
    expect((backup.settings as { layout: string }).layout).toBe("qwerty");
    await eraseEverything();
    expect(useSettings.getState().layout).toBe("qwerty");
    await restoreBackup(fileWith(JSON.parse(JSON.stringify(backup))));
    expect(useSettings.getState().layout).toBe("qwerty-uk");
  });

  it("keeps the file's own last backup when the file does not say when it was made", async () => {
    await restoreBackup(fileWith({ exportedAt: "yesterday", progress: { xp: 10, lastBackupAt: 1234 } }));
    expect(useProgress.getState().lastBackupAt).toBe(1234);

    await restoreBackup(fileWith({ progress: { xp: 10 } }));
    expect(useProgress.getState().lastBackupAt).toBeNull();
  });
});

describe("a damaged or hostile backup file", () => {
  it("brings back what is whole, and leaves out rows that would break a page", async () => {
    const bad = [{ ...result("a", 40), chars: "no" }, { ...result("b", 40), wpm: null }, null, 7];
    await restoreBackup(fileWith({ data: { version: 1, tables: { results: [result("ok", 41), ...bad], days: "no", strange: [{ id: 1 }] } } }));
    expect((await db().results.toArray()).map((r) => r.id)).toEqual(["ok"]);
    expect(await db().days.count()).toBe(0);
  });
});

describe("with sync turned on", () => {
  const CODE = "0123456789ABCDEFGHJK0000";
  const past = () => joinData((_mine, value) => ({ put: {}, drop: {}, past: value, result: value }));
  beforeEach(async () => {
    stopSync();
    startSync(CODE);
    updateSync({ past: { line: "l", seen: {}, known: null, base: null, sent: null }, version: "7", dirty: false });
    await joinData(() => ({ put: {}, drop: {}, past: "in common", result: null }));
  });

  it("a restored backup starts with no past, so nothing it lacks is taken for deleted", async () => {
    await restoreBackup(fileWith({ exportedAt: NOW, data: { version: 1, tables: {} } }));
    expect(readSync()).toMatchObject({ code: CODE, past: null, version: null, dirty: true });
    expect(await past()).toBeUndefined();
  });

  it("erasing everything turns sync off first, so the other devices keep what they have", async () => {
    await eraseEverything();
    expect(readSync()).toBeNull();
    expect(await past()).toBeUndefined();
  });
});
