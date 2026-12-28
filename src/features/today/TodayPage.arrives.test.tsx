// @vitest-environment jsdom
/**
 * What a round of syncing brings in while the daily session is open, with its
 * real parts: the list of parts shows it, and a part under way keeps its text.
 */
import "fake-indexeddb/auto";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UNIT_LIST } from "@/content/curriculum/meta";
import { useSyncStatus } from "@/features/sync/status";
import { getValue, localDay, updateKnowledge, updateValue, wipeData } from "@/store/db";
import { DEFAULT_PROGRESS, useProgress, type UnitProgress } from "@/store/progress";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { useUi } from "@/store/ui";
import { dayStateFrom, stateKey, type DayState, type PartDone, type PartId } from "./plan";
import { TodayPage } from "./TodayPage";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: () => {} }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DAY_MS = 86_400_000;
const today = localDay(Date.now());
const KEY = stateKey(today);
const learned: UnitProgress = { stars: 3, checkPassed: true, bestAccuracy: 98, bestWpm: 12, attempts: 1, completedAt: 5 };
/** The units before the letters, and the first four with letters. What comes next is a unit of ten minutes: enough for a day. */
const HOME_UNITS = [
  "keyboard-tour",
  "keyboard-home-position",
  "keyboard-fingers",
  "keyboard-space-enter-backspace",
  "keyboard-posture",
  "home-fj",
  "home-dk",
  "home-sl",
  "home-a-semicolon",
];
/** Every unit before this one. */
const before = (id: string) => UNIT_LIST.slice(0, UNIT_LIST.findIndex((u) => u.id === id)).map((u) => u.id);
const unitsOf = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, { ...learned }]));
const there: PartDone = { at: 5, skipped: false };

let host: HTMLDivElement;
let root: Root;

const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));
async function until(what: string, done: () => boolean) {
  for (let i = 0; i < 150 && !done(); i++) await settle();
  expect(done(), what).toBe(true);
}
const said = () => (host.textContent ?? "").replace(/\s+/g, " ");
const partSays = (title: string) =>
  [...host.querySelectorAll("ol li")].find((li) => li.textContent?.includes(title))?.textContent ?? "";
const field = () => host.querySelector<HTMLTextAreaElement>("textarea.ty-input");
const text = () => [...host.querySelectorAll(".ty-word")].map((word) => word.textContent).join(" ");
const typed = () => host.querySelectorAll(".ty-correct, .ty-incorrect").length;

/** A key met three days ago: its review is due. */
const isDue = (key: string) => updateKnowledge("qwerty", key, Date.now() - 3 * DAY_MS, (k) => k);

async function open(units: string[], done: Partial<Record<PartId, PartDone>> = {}) {
  useProgress.setState({ ...DEFAULT_PROGRESS, profile: "new", onboardedAt: 5, units: unitsOf(units), hydrated: true });
  await updateValue(KEY, () => ({ ...dayStateFrom(undefined, today), done }), 5);
  act(() => root.render(<TodayPage />));
  await until("the session", () => !said().includes("Getting your session ready"));
}
async function start() {
  const button = [...host.querySelectorAll("button")].find((b) => /^(Start|Continue)$/.test(b.textContent?.trim() ?? ""));
  act(() => button!.click());
  await until("the text", () => field() !== null && text() !== "");
  await settle();
}
function type(letters: string) {
  for (const data of letters) {
    act(() => void field()!.dispatchEvent(new InputEvent("beforeinput", { inputType: "insertText", data, bubbles: true, cancelable: true })));
  }
  // A pause: only then does a round run.
  act(() => useUi.getState().setHandsOn(false));
}

/** What a round does: the record of the day and the progress as they are now, and word that something arrived. */
async function arrives(done: Partial<Record<PartId, PartDone>>, units?: string[]) {
  await updateValue(KEY, (old) => {
    const state: DayState = dayStateFrom(old, today);
    return { ...state, done: { ...state.done, ...done } };
  }, 5);
  act(() => {
    if (units) useProgress.getState().replace({ ...useProgress.getState(), units: unitsOf(units) });
    useSyncStatus.setState((s) => ({ arrived: s.arrived + 1 }));
  });
  for (let i = 0; i < 5; i++) await settle();
}
async function comeBack() {
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  for (let i = 0; i < 5; i++) await settle();
}

beforeEach(async () => {
  await wipeData();
  window.scrollTo = () => {};
  useSettings.setState({ ...DEFAULT_SETTINGS });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("the list of parts, when something arrives", () => {
  it("shows the parts done on another device", async () => {
    await isDue("f");
    await open(HOME_UNITS);
    expect(partSays("Reviews")).toContain("(next)");
    await arrives({ review: there, new: there });
    expect(partSays("Reviews")).toContain("(done)");
    expect(partSays("Next unit")).toContain("(done)");
    expect(partSays("Weak keys")).toContain("(next)");
  });

  it("shows the keys that are due now", async () => {
    await isDue("f");
    await open(HOME_UNITS);
    expect(partSays("Reviews")).toContain("1 key due");
    await isDue("j");
    await arrives({});
    expect(partSays("Reviews")).toContain("2 keys due");
  });
});

describe("a part that is under way, when something arrives", () => {
  const stays = async (what: () => Promise<void>) => {
    const words = text();
    type(words.slice(0, 7));
    const letters = typed();
    expect(letters).toBeGreaterThan(4);
    const surface = field();
    const title = host.querySelector("h2")?.textContent;
    await what();
    expect(typed()).toBe(letters);
    expect(text()).toBe(words);
    expect(field()).toBe(surface);
    expect(host.querySelector("h2")?.textContent).toBe(title);
  };

  it("is not pushed aside by a review of keys learned on the other device", async () => {
    // Known here from a look around, and due; its unit was learned on the other device.
    await isDue("g");
    await open(HOME_UNITS, { new: there });
    await start();
    expect(host.querySelector("h1")?.textContent).toContain("Weak keys");
    await stays(() => arrives({ text: there }, [...HOME_UNITS, "home-review", "home-gh"]));
    expect(host.querySelector("h1")?.textContent).toContain("Weak keys");
  });

  it("goes on with its phrases when the other device finished the alphabet", async () => {
    await open(HOME_UNITS, { new: there, weak: there });
    await start();
    expect(said()).toContain("Phrases from the keys you know");
    await stays(() => arrives({}, before("caps-left-shift")));
  });

  it("does not begin the drill of a review again after a look at another window", async () => {
    // A capital is only typed: its drill comes at once.
    await isDue("J");
    await open(before("caps-right-shift"));
    await start();
    expect(host.querySelector("h1")?.textContent).toContain("Reviews");
    await stays(async () => {
      await arrives({ text: there });
      await comeBack();
    });
    // What was done there is kept all the same.
    expect(dayStateFrom(await getValue(KEY), today).done.text).toEqual(there);
  });
});
