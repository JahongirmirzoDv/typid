import { beforeEach, describe, expect, it, vi } from "vitest";

// A fake localStorage that counts writes, installed before the store is imported.
const data = new Map<string, string>();
const setItem = vi.fn((k: string, v: string) => void data.set(k, v));
vi.stubGlobal("localStorage", {
  getItem: (k: string) => data.get(k) ?? null,
  setItem,
  removeItem: (k: string) => void data.delete(k),
});

const { useProgress, PROGRESS_KEY, PROGRESS_VERSION } = await import("./progress");

beforeEach(() => {
  data.clear();
  setItem.mockClear();
});

describe("loading saved progress", () => {
  it("marks the store as loaded and reads the saved values", async () => {
    data.set(PROGRESS_KEY, JSON.stringify({ state: { xp: 420 }, version: PROGRESS_VERSION }));
    await useProgress.persist.rehydrate();
    expect(useProgress.getState().hydrated).toBe(true);
    expect(useProgress.getState().xp).toBe(420);
  });

  // Writing during a load would echo stale data to other tabs and revert their newer changes.
  it("never writes back to storage while loading", async () => {
    data.set(PROGRESS_KEY, JSON.stringify({ state: { xp: 420 }, version: PROGRESS_VERSION }));
    await useProgress.persist.rehydrate();
    expect(setItem).not.toHaveBeenCalled();
  });

  it("is loaded even when nothing was saved yet", async () => {
    await useProgress.persist.rehydrate();
    expect(useProgress.getState().hydrated).toBe(true);
    expect(setItem).not.toHaveBeenCalled();
  });
});
