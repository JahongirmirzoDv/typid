// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setValue } from "@/store/db";
import { useProgress } from "@/store/progress";
import { readSync, startSync, stopSync, updateSync } from "@/store/syncState";
import { useUi } from "@/store/ui";
import { syncNow, useSyncStatus } from "./engine";
import { watch } from "./watch";

vi.mock("./engine", async (importOriginal) => ({ ...(await importOriginal<typeof import("./engine")>()), syncNow: vi.fn(async () => null) }));

const rounds = vi.mocked(syncNow);
const MINUTE = 60_000;
let stop: () => void;
let hidden = false;

/** A round that ends well, the way the real one leaves things. */
function endsWell() {
  rounds.mockImplementation(async () => {
    updateSync({ dirty: false, syncedAt: Date.now() });
    useSyncStatus.setState({ on: true, working: false, problem: null, failures: 0, triedAt: Date.now(), syncedAt: Date.now() });
    return null;
  });
}
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const come = (away: boolean) => {
  hidden = away;
  document.dispatchEvent(new Event("visibilitychange"));
};

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  hidden = false;
  rounds.mockReset();
  endsWell();
  useUi.setState({ typing: false, handsOn: false });
  // The page has loaded what is saved.
  useProgress.setState({ hydrated: true });
  startSync("0123456789ABCDEFGHJK0000");
  updateSync({ dirty: false, syncedAt: Date.now() });
  useSyncStatus.setState({ on: true, working: false, problem: null, failures: 0, triedAt: Date.now(), syncedAt: Date.now() });
  stop = watch();
});

afterEach(() => {
  stop();
  stopSync();
  vi.useRealTimers();
});

describe("rounds that run by themselves", () => {
  it("follow a change after twenty quiet seconds", async () => {
    useProgress.getState().addXp(5);
    expect(readSync()!.dirty).toBe(true);
    await pass(19_000);
    expect(rounds).not.toHaveBeenCalled();
    await pass(2000);
    expect(rounds).toHaveBeenCalledTimes(1);
    await pass(MINUTE);
    expect(rounds).toHaveBeenCalledTimes(1);
  });

  it("notice what is written to the database, and not their own notes there", async () => {
    await setValue("note", 1, 1);
    await vi.waitFor(() => expect(readSync()!.dirty).toBe(true));
    await pass(21_000);
    expect(rounds).toHaveBeenCalledTimes(1);
    const { joinData } = await import("@/store/db");
    await joinData(() => ({ put: {}, drop: {}, past: 1, result: null }));
    await pass(MINUTE);
    expect(readSync()!.dirty).toBe(false);
    expect(rounds).toHaveBeenCalledTimes(1);
  });

  it("do not follow what a round itself brought here", async () => {
    const { joinData, getValue } = await import("@/store/db");
    await joinData(() => ({ put: { kv: [{ key: "note", value: 2, updatedAt: 2 }] }, drop: {}, past: 1, result: null }));
    await pass(MINUTE);
    expect([await getValue("note"), readSync()!.dirty]).toEqual([2, false]);
    expect(rounds).not.toHaveBeenCalled();
  });

  it("wait until the learner stops typing", async () => {
    useUi.setState({ typing: true });
    useProgress.getState().addXp(5);
    await pass(10 * MINUTE);
    expect(rounds).not.toHaveBeenCalled();
    useUi.setState({ typing: false });
    await pass(1);
    expect(rounds).toHaveBeenCalledTimes(1);
  });

  it("run at once when the learner leaves with something new, and not when there is nothing new", async () => {
    come(true);
    await pass(1);
    expect(rounds).not.toHaveBeenCalled();
    come(false);
    useProgress.getState().addXp(5);
    come(true);
    await pass(1);
    expect(rounds).toHaveBeenCalledTimes(1);
  });

  it("look for news soon after the page is opened, when the last time is more than a minute ago", async () => {
    stop();
    updateSync({ syncedAt: Date.now() - 5 * MINUTE });
    stop = watch();
    await pass(1);
    expect(rounds).toHaveBeenCalledTimes(1);
    await pass(5 * MINUTE);
    expect(rounds).toHaveBeenCalledTimes(1);
  });

  it("wait for busy hands whatever the focus mode setting says", async () => {
    useUi.setState({ handsOn: true });
    useProgress.getState().addXp(5);
    await pass(5 * MINUTE);
    expect(rounds).not.toHaveBeenCalled();
    useUi.setState({ handsOn: false });
    await pass(1);
    expect(rounds).toHaveBeenCalledTimes(1);
  });

  it("do not wait for a round that was left open in a page nobody looks at", async () => {
    useUi.setState({ handsOn: true });
    useProgress.getState().addXp(5);
    come(true);
    await pass(1);
    expect(rounds).toHaveBeenCalledTimes(1);
  });

  it("look for news every ten minutes, and when the learner comes back after a while", async () => {
    await pass(10 * MINUTE + 1);
    expect(rounds).toHaveBeenCalledTimes(1);
    come(true);
    await pass(60 * MINUTE);
    expect(rounds).toHaveBeenCalledTimes(1);
    come(false);
    await pass(1);
    expect(rounds).toHaveBeenCalledTimes(2);
  });

  it("wait after a failure, and try again as soon as the connection is back", async () => {
    rounds.mockImplementation(async () => {
      useSyncStatus.setState((s) => ({ problem: "offline", failures: s.failures + 1, triedAt: Date.now() }));
      return "offline";
    });
    useProgress.getState().addXp(5);
    await pass(21_000);
    expect(rounds).toHaveBeenCalledTimes(1);
    await pass(30_000);
    expect(rounds).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new Event("online"));
    await pass(1);
    expect(rounds).toHaveBeenCalledTimes(2);
  });

  it("stop when sync is turned off", async () => {
    useProgress.getState().addXp(5);
    stopSync();
    await pass(60 * MINUTE);
    expect(rounds).not.toHaveBeenCalled();
    startSync("0123456789ABCDEFGHJK0000");
    updateSync({ dirty: false, syncedAt: Date.now() });
    stop();
    useProgress.getState().addXp(5);
    expect(readSync()!.dirty).toBe(false);
    await pass(60 * MINUTE);
    expect(rounds).not.toHaveBeenCalled();
  });
});
