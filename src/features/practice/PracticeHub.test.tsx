// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UNIT_LIST } from "@/content/curriculum";
import { useSyncStatus } from "@/features/sync/status";
import { DEFAULT_PROGRESS, useProgress } from "@/store/progress";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { resultModeId } from "./catalog";
import { PracticeHub } from "./PracticeHub";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

// The real check waits for the browser's saved settings; here they count as read.
vi.mock("@/features/test/useTestData", () => ({ useSettingsReady: () => true }));

// What is stored: nothing, so no card has a best, unless a test says otherwise.
let stored: { mode: string; wpm: number }[] = [];
vi.mock("@/store/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/store/db")>()),
  db: () => ({ results: { where: () => ({ equals: () => ({ toArray: () => Promise.resolve(stored) }) }) } }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

const mount = (node: ReactNode) => act(() => root.render(node));
const theSwitch = () => host.querySelector<HTMLButtonElement>('button[role="switch"]');
const groups = () => host.querySelectorAll("h2").length;
const cards = () => [...host.querySelectorAll("li")].map((card) => card.querySelector("span")?.textContent);
const passed = { stars: 3 as const, checkPassed: true };

/** Space on the switch, as a browser turns it into a click. */
function press(el: HTMLElement | null) {
  expect(el).toBeTruthy();
  act(() => el!.click());
}

beforeEach(() => {
  stored = [];
  // A new learner: nothing passed, no profile, "Show everything" off.
  useProgress.setState({ ...DEFAULT_PROGRESS, hydrated: true });
  useSettings.setState({ ...DEFAULT_SETTINGS });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("the practice hub before the alphabet checkpoint", () => {
  it("shows four things and says when the rest appear, without calling anything locked", () => {
    useProgress.setState({ units: { "home-fj": passed } } as never);
    mount(<PracticeHub />);
    expect(cards()).toEqual(["Recall", "Weak keys", "Words from keys I know", "Test"]);
    expect(host.querySelectorAll("li a")).toHaveLength(4);
    expect(host.textContent).toContain(
      "The rest of the practice modes appear after the alphabet checkpoint. Turn on Show everything to see them now.",
    );
    // The site promises that nothing is locked: the other modes are only out of sight.
    expect(host.textContent).not.toMatch(/lock/i);
  });

  it("sends somebody who knows no letters yet to the next lesson", () => {
    mount(<PracticeHub />);
    expect(cards()).toEqual(["Next lesson", "Recall", "Test", "Words from keys I know"]);
    // The last one is not a link: there is nothing behind it yet.
    expect([...host.querySelectorAll("li a")].map((a) => a.getAttribute("href"))).toEqual([`/learn/${UNIT_LIST[0].id}/`, "/recall/", "/"]);
  });

  it("keeps the keyboard focus on Show everything when it is turned on, and off again", () => {
    mount(<PracticeHub />);
    theSwitch()!.focus();
    press(theSwitch());
    expect(groups()).toBe(5);
    expect(theSwitch()?.getAttribute("aria-checked")).toBe("true");
    expect(document.activeElement).toBe(theSwitch());

    press(theSwitch());
    expect(groups()).toBe(0);
    expect(theSwitch()?.getAttribute("aria-checked")).toBe("false");
    expect(document.activeElement).toBe(theSwitch());
    expect(host.querySelectorAll('[role="switch"]')).toHaveLength(1);
  });

  it("does not take the focus when the switch was not the thing in use", () => {
    mount(<PracticeHub />);
    const link = host.querySelector("a")!;
    link.focus();
    // Turned on from somewhere else, as the settings page does.
    act(() => useSettings.getState().set("showAllPractice", true));
    expect(groups()).toBe(5);
    expect(document.activeElement).not.toBe(theSwitch());
  });
});

describe("the practice hub, when something arrives from another device", () => {
  it("shows the new bests", async () => {
    useSettings.setState({ showAllPractice: true });
    mount(<PracticeHub />);
    await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
    expect(host.textContent).not.toContain("321");
    stored = [{ mode: resultModeId("quotes"), wpm: 321 }];
    act(() => useSyncStatus.setState((s) => ({ arrived: s.arrived + 1 })));
    await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
    expect(host.textContent).toContain("321");
  });
});

describe("the card of the mode where you write", () => {
  it("shows no best: two words typed fast are not a record", async () => {
    useSettings.setState({ showAllPractice: true });
    stored = [{ mode: resultModeId("your-words"), wpm: 654 }, { mode: resultModeId("quotes"), wpm: 321 }];
    mount(<PracticeHub />);
    await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
    expect(host.textContent).toContain("Your own words");
    expect(host.textContent).toContain("321");
    expect(host.textContent).not.toContain("654");
  });
});
