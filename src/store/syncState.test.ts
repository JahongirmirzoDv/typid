// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ENDED_KEY, SYNC_KEY, endedElsewhere, forgetPast, onSyncSwitch, readSync, startSync, stopSync, updateSync } from "./syncState";

const CODE = "0123456789ABCDEFGHJK0000";

beforeEach(() => stopSync());

describe("what a device remembers about syncing", () => {
  it("is nothing until sync is turned on, and nothing again after it is turned off", () => {
    expect(readSync()).toBeNull();
    startSync(CODE);
    expect(readSync()).toMatchObject({ code: CODE, version: null, syncedAt: null, dirty: true, past: null });
    stopSync();
    expect(readSync()).toBeNull();
    expect(localStorage.getItem(SYNC_KEY)).toBeNull();
  });

  it("has a name for the device that stays, and a new one each time sync is turned on", () => {
    startSync(CODE);
    const { device } = readSync()!;
    expect(device).toMatch(/^[0-9a-f]{12}$/);
    updateSync({ syncedAt: 5, dirty: false });
    expect(readSync()).toMatchObject({ device, syncedAt: 5, dirty: false });
    startSync(CODE);
    expect(readSync()!.device).not.toBe(device);
  });

  it("does not come back when something is written late, after sync was turned off", () => {
    startSync(CODE);
    stopSync();
    updateSync({ syncedAt: 5 });
    expect(readSync()).toBeNull();
  });

  it("tells the page when sync is turned on or off, here or in another tab, and not about anything else", () => {
    const heard: boolean[] = [];
    const stop = onSyncSwitch(() => heard.push(readSync() !== null));
    startSync(CODE);
    updateSync({ syncedAt: 1 });
    stopSync();
    expect(heard).toEqual([true, false]);
    window.dispatchEvent(new StorageEvent("storage", { key: SYNC_KEY }));
    window.dispatchEvent(new StorageEvent("storage", { key: "typid.settings" }));
    expect(heard).toHaveLength(3);
    stop();
    startSync(CODE);
    expect(heard).toHaveLength(3);
  });

  it("remembers that sync was ended on another device, until it is turned on or off here", () => {
    startSync(CODE);
    stopSync("removed");
    expect([readSync(), endedElsewhere()]).toEqual([null, true]);
    startSync(CODE);
    expect(endedElsewhere()).toBe(false);
    stopSync("removed");
    stopSync();
    expect(endedElsewhere()).toBe(false);
    localStorage.setItem(ENDED_KEY, "odd");
    expect(endedElsewhere()).toBe(false);
  });

  it("takes another name when a copied browser goes by the same one", () => {
    startSync(CODE);
    updateSync({ device: "0123456789ab" });
    expect(readSync()!.device).toBe("0123456789ab");
  });

  it("can forget what it had in common with the others and stay on", () => {
    startSync(CODE);
    updateSync({ past: { line: "l", seen: {}, known: null, base: null, sent: null }, version: "7", dirty: false });
    forgetPast();
    expect(readSync()).toMatchObject({ code: CODE, past: null, version: null, dirty: true });
  });

  it("notes a change without writing the rest again, which another tab may just have renewed", () => {
    startSync(CODE);
    updateSync({ version: "7", dirty: false });
    const stored = localStorage.getItem(SYNC_KEY);
    updateSync({ dirty: true });
    expect(localStorage.getItem(SYNC_KEY)).toBe(stored);
    expect(readSync()).toMatchObject({ version: "7", dirty: true });
  });

  it("notes a change before the rest and takes the note back after it, in case the page is closed in between", () => {
    /** The order in which `change` is written. */
    const written = (change: Parameters<typeof updateSync>[0]) => {
      const setItem = vi.spyOn(Storage.prototype, "setItem");
      updateSync(change);
      const keys = setItem.mock.calls.map(([key]) => key);
      setItem.mockRestore();
      return keys;
    };
    startSync(CODE);
    expect(written({ version: "7", dirty: false })).toEqual([SYNC_KEY, "typid.sync.dirty"]);
    expect(written({ version: "8", dirty: true })).toEqual(["typid.sync.dirty", SYNC_KEY]);
    // Noted already.
    expect(written({ version: "9", dirty: true })).toEqual([SYNC_KEY]);
    // By itself, in any tab and at any time.
    expect([written({ dirty: false }), written({ dirty: true }), written({ dirty: true })]).toEqual([["typid.sync.dirty"], ["typid.sync.dirty"], []]);
  });

  it("starts with everything to send each time it is turned on, and leaves nothing behind when it is turned off", () => {
    startSync(CODE);
    updateSync({ dirty: false });
    startSync(CODE);
    expect(readSync()!.dirty).toBe(true);
    updateSync({ dirty: false });
    stopSync();
    expect(Object.keys(localStorage).filter((key) => key.startsWith("typid.sync"))).toEqual([]);
  });

  it("is off when what is stored makes no sense", () => {
    for (const bad of ["", "{", "[]", "null", '{"code":5}', '{"code":"short","device":"abcdefabcdef"}']) {
      localStorage.setItem(SYNC_KEY, bad);
      expect(readSync(), bad).toBeNull();
    }
  });
});
