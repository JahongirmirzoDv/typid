// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_PROGRESS, useProgress, type Progress } from "@/store/progress";
import { BackupReminder } from "./BackupReminder";
import { sectionAnchor } from "./rows";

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
const lessons = (n: number): Progress["lessons"] =>
  Object.fromEntries(Array.from({ length: n }, (_, i) => [`unit.${i}`, { done: true, accuracy: 97, wpm: 20, at: 0 }]));

/** A learner who is due a first backup: 40 lessons, here for 60 days, none made. */
const due = (): Partial<Progress> => ({ lessons: lessons(40), firstSeenAt: Date.now() - 60 * DAY, lastBackupAt: null });

let host: HTMLDivElement;
let root: Root;

function show(progress: Partial<Progress>, loaded = true) {
  act(() => useProgress.setState({ ...DEFAULT_PROGRESS, ...progress, hydrated: loaded }));
  act(() => root.render(<BackupReminder />));
}
const text = () => host.textContent ?? "";
const link = () => host.querySelector("a");

beforeEach(() => {
  pathname = "/learn/";
  window.sessionStorage.clear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("BackupReminder", () => {
  it("tells a learner who is due a first backup, on a page that is not Settings", () => {
    show(due());
    expect(text()).toContain("You have learned a lot and have no backup yet.");
    expect(link()?.textContent).toBe("Make a backup");
  });

  it("links to the backup tools in Settings", () => {
    show(due());
    expect(link()?.getAttribute("href")).toBe(`/settings/#${sectionAnchor("data")}`);
  });

  it("tells a learner whose last backup is a month old", () => {
    show({ ...due(), lastBackupAt: Date.now() - 40 * DAY });
    expect(text()).toContain("Your last backup is more than a month old.");
  });

  it("says nothing before saved progress has loaded", () => {
    show(due(), false);
    expect(text()).toBe("");
  });

  it("says nothing when no backup is due", () => {
    show({ ...due(), lessons: lessons(4) });
    expect(text()).toBe("");
    show({ ...due(), lastBackupAt: Date.now() - 3 * DAY });
    expect(text()).toBe("");
  });

  it("leaves it to the note under Your data on the Settings page", () => {
    pathname = "/settings/";
    show(due());
    expect(text()).toBe("");
  });

  it("goes away as soon as a backup is made", () => {
    show(due());
    act(() => useProgress.getState().patch({ lastBackupAt: Date.now() }));
    expect(text()).toBe("");
  });

  // Last on purpose: hiding lasts for the rest of the visit, so for the rest of this file too.
  it("can be hidden for the rest of the visit", () => {
    show(due());
    const hide = host.querySelector("button");
    expect(hide?.getAttribute("aria-label")).toBe("Hide this message for now");
    act(() => hide?.click());
    expect(text()).toBe("");

    // Still hidden on the next page of the same visit.
    act(() => root.unmount());
    root = createRoot(host);
    pathname = "/stats/";
    show(due());
    expect(text()).toBe("");
  });
});
