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
const { db, wipeData } = await import("./db");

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

  it("keeps the file's own last backup when the file does not say when it was made", async () => {
    await restoreBackup(fileWith({ exportedAt: "yesterday", progress: { xp: 10, lastBackupAt: 1234 } }));
    expect(useProgress.getState().lastBackupAt).toBe(1234);

    await restoreBackup(fileWith({ progress: { xp: 10 } }));
    expect(useProgress.getState().lastBackupAt).toBeNull();
  });
});
