// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startSync, stopSync } from "@/store/syncState";
import { Toaster } from "@/ui";
import { useSyncStatus } from "./engine";
import { PROBLEMS } from "./messages";
import { SyncMount } from "./SyncMount";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** `arrives`: the code for syncing can be fetched. */
const net = vi.hoisted(() => ({ arrives: true, asked: 0, running: 0 }));
vi.mock("./watch", () => ({
  get watch() {
    net.asked++;
    if (!net.arrives) throw new Error("Failed to fetch dynamically imported module");
    return () => {
      net.running++;
      return () => void net.running--;
    };
  },
}));

const CODE = "0123456789ABCDEFGHJK0000";
let host: HTMLDivElement;
let root: Root;
/** Time goes on, and what waits for it is done. */
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const toasts = () => [...host.querySelectorAll('[aria-live="polite"] > div')].map((toast) => toast.textContent);
/** What a round does that learns that the copy is gone. */
const findOut = () => act(async () => {
  stopSync();
  useSyncStatus.setState({ on: false, working: false, problem: "removed" });
});
let hidden = false;
const setHidden = (value: boolean) => {
  hidden = value;
  document.dispatchEvent(new Event("visibilitychange"));
};

async function visit() {
  await act(async () => root.render(<><SyncMount /><Toaster /></>));
  await vi.waitFor(async () => {
    await pass(0);
    if (net.asked === 0) throw new Error("not asked for yet");
  });
  await pass(0);
}

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(net, { arrives: true, asked: 0, running: 0 });
  hidden = false;
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  useSyncStatus.setState({ on: false, working: false, syncedAt: null, problem: null, triedAt: null, failures: 0 });
  startSync(CODE);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  // Every message goes away in the end: the next test starts without any.
  await pass(60_000);
  act(() => root.unmount());
  host.remove();
  stopSync();
  vi.useRealTimers();
});

describe("the code for syncing", () => {
  it("runs while sync is on, and stops when it is turned off", async () => {
    await visit();
    expect(net.running).toBe(1);
    await act(async () => stopSync());
    expect(net.running).toBe(0);
  });

  it("is fetched again as soon as there is a connection", async () => {
    net.arrives = false;
    await visit();
    expect(net.running).toBe(0);
    net.arrives = true;
    await act(async () => void window.dispatchEvent(new Event("online")));
    await pass(0);
    expect(net.running).toBe(1);
    // Going offline and online again later does not start it twice.
    await act(async () => void window.dispatchEvent(new Event("online")));
    await pass(5 * 60_000);
    expect(net.running).toBe(1);
  });

  it("is fetched again after a minute, for as long as it takes", async () => {
    net.arrives = false;
    await visit();
    const before = net.asked;
    await pass(59_000);
    expect(net.asked).toBe(before);
    await pass(1_000);
    expect(net.asked).toBeGreaterThan(before);
    expect(net.running).toBe(0);
    net.arrives = true;
    await pass(60_000);
    expect(net.running).toBe(1);
  });

  it("is not asked for any more once sync is off or the page is gone", async () => {
    net.arrives = false;
    await visit();
    const before = net.asked;
    act(() => root.render(<Toaster />));
    await act(async () => void window.dispatchEvent(new Event("online")));
    await pass(5 * 60_000);
    expect(net.asked).toBe(before);
  });
});

describe("when sync was turned off on another device", () => {
  it("says so once, on whatever page the learner is", async () => {
    await visit();
    await findOut();
    expect(toasts()).toEqual([PROBLEMS.removed]);
    expect(net.running).toBe(0);
    // The status stays as it is until sync is turned on or off here.
    await act(async () => useSyncStatus.setState({ on: false, problem: "removed" }));
    expect(toasts()).toHaveLength(1);
  });

  it("does not say it when the learner turned it off here", async () => {
    await visit();
    await act(async () => {
      stopSync();
      useSyncStatus.setState({ on: false, problem: null });
    });
    expect(toasts()).toEqual([]);
  });

  it("waits until the page is in view: rounds also run when the learner has just left it", async () => {
    await visit();
    setHidden(true);
    await findOut();
    await pass(60_000);
    expect(toasts()).toEqual([]);
    await act(async () => setHidden(false));
    expect(toasts()).toEqual([PROBLEMS.removed]);
  });

  it("waits until an open dialog is closed, which would cover the message", async () => {
    await visit();
    const dialog = document.createElement("dialog");
    dialog.setAttribute("open", "");
    document.body.append(dialog);
    await findOut();
    expect(toasts()).toEqual([]);
    await act(async () => {
      dialog.removeAttribute("open");
      dialog.dispatchEvent(new Event("close"));
    });
    expect(toasts()).toEqual([PROBLEMS.removed]);
    dialog.remove();
  });

  it("keeps quiet when sync was turned on again meanwhile", async () => {
    await visit();
    setHidden(true);
    await findOut();
    await act(async () => startSync(CODE));
    await act(async () => setHidden(false));
    expect(toasts()).toEqual([]);
  });
});
