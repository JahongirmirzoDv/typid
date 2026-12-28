// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db, localDay, wipeData } from "@/store/db";
import { DEFAULT_PROGRESS, useProgress, type Progress } from "@/store/progress";
import { startSync, stopSync } from "@/store/syncState";
import { BackupReminder } from "./BackupReminder";
import { forgetDeviceNotes, noteReminderClosed } from "./deviceNotes";
import { rowLabelId, sectionAnchor } from "./rows";

let pathname = "/learn/";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DAY = 86_400_000;
const FIRST = "Your progress is saved in this browser, and a browser can clear what it saved.";
const lessons = (n: number): Progress["lessons"] =>
  Object.fromEntries(Array.from({ length: n }, (_, i) => [`unit.${i}`, { done: true, accuracy: 97, wpm: 20, at: 0 }]));
const old = (): Partial<Progress> => ({ lastBackupAt: Date.now() - 40 * DAY });

let host: HTMLDivElement;
let root: Root;

/** Practice on the last `n` days, today included. */
async function practised(n: number) {
  await db().days.clear();
  for (let i = 0; i < n; i++) await db().days.put({ day: localDay(Date.now() - i * DAY), activeMs: 60_000, runs: 1, chars: 100, xp: 5, updatedAt: 1 } as never);
}
async function show(progress: Partial<Progress> = {}, loaded = true) {
  act(() => useProgress.setState({ ...DEFAULT_PROGRESS, lessons: lessons(5), ...progress, hydrated: loaded }));
  await act(async () => {
    root.render(<BackupReminder />);
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}
const again = async (progress: Partial<Progress> = {}) => {
  act(() => root.unmount());
  root = createRoot(host);
  await show(progress);
};
const text = () => host.textContent ?? "";
const links = () => [...host.querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href")]);
const close = () => host.querySelector("button")!;

beforeEach(async () => {
  pathname = "/learn/";
  window.sessionStorage.clear();
  forgetDeviceNotes();
  stopSync();
  await wipeData();
  await practised(3);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("BackupReminder, for progress that nothing keeps safe", () => {
  it("offers a backup and sync after five steps, on the third day of practice", async () => {
    await show();
    expect(text()).toBe(`${FIRST} Save a backup or turn on sync.`);
    expect(links()).toEqual([
      ["Save a backup", `/settings/#${rowLabelId("backup")}`],
      ["turn on sync", `/settings/#${rowLabelId("sync")}`],
    ]);
  });

  it("waits for the third day and for the fifth step", async () => {
    await practised(2);
    await show();
    expect(text()).toBe("");
    await practised(3);
    await again({ lessons: lessons(4) });
    expect(text()).toBe("");
  });

  it("comes with the first run of the third day, on the page that is open", async () => {
    await practised(2);
    await show();
    await practised(3);
    await act(async () => {
      useProgress.getState().addXp(5);
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(text()).toContain(FIRST);
  });

  it("says nothing with sync on, and goes away when it is turned on", async () => {
    await show();
    act(() => startSync("A".repeat(24)));
    expect(text()).toBe("");
  });

  it("rests for two weeks after it is closed, also after a reload", async () => {
    await show();
    expect(close().getAttribute("aria-label")).toBe("Close this reminder");
    act(() => close().click());
    expect(text()).toBe("");
    await again();
    expect(text()).toBe("");
    noteReminderClosed(Date.now() - 14 * DAY + 60_000);
    await again();
    expect(text()).toBe("");
    noteReminderClosed(Date.now() - 14 * DAY);
    await again();
    expect(text()).toContain(FIRST);
  });

  it("goes away as soon as a backup is made", async () => {
    await show();
    act(() => useProgress.getState().patch({ lastBackupAt: Date.now() }));
    expect(text()).toBe("");
  });
});

describe("BackupReminder", () => {
  it("tells a learner whose last backup is a month old", async () => {
    await show(old());
    expect(text()).toBe("Your last backup is more than a month old. Make a backup");
    expect(links()).toEqual([["Make a backup", `/settings/#${sectionAnchor("data")}`]]);
  });

  it("says nothing before saved progress has loaded", async () => {
    await show({}, false);
    expect(text()).toBe("");
  });

  it("leaves it to the note under Your data on the Settings page", async () => {
    pathname = "/settings/";
    await show();
    expect(text()).toBe("");
  });

  // Last on purpose: hiding lasts for the rest of the visit, so for the rest of this file too.
  it("can be hidden for the rest of the visit when the backup is old", async () => {
    await show(old());
    expect(close().getAttribute("aria-label")).toBe("Hide this message for now");
    act(() => close().click());
    expect(text()).toBe("");
    // Still hidden on the next page of the same visit.
    pathname = "/stats/";
    await again(old());
    expect(text()).toBe("");
  });
});
