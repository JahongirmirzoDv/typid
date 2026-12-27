// @vitest-environment jsdom
/**
 * What a round of syncing brings in while a practice text is on screen, with
 * the real typing surface and the real course. The letters typed must stay.
 */
import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSyncStatus } from "@/features/sync/status";
import { localDay, updateValue, wipeData } from "@/store/db";
import { DEFAULT_PROGRESS, useProgress, type UnitProgress } from "@/store/progress";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { useUi } from "@/store/ui";
import { DAILY_KEY } from "./daily";
import { PracticePlayer } from "./PracticePlayer";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const learned: UnitProgress = { stars: 3, checkPassed: true, bestAccuracy: 98, bestWpm: 12, attempts: 1, completedAt: 5 };
const HOME_UNITS = ["home-fj", "home-dk", "home-sl", "home-a-semicolon"];
const unitsOf = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, { ...learned }]));

let host: HTMLDivElement;
let root: Root;

const settle = (ms = 20) => act(async () => void (await new Promise((resolve) => setTimeout(resolve, ms))));
async function until(what: string, done: () => boolean) {
  for (let i = 0; i < 100 && !done(); i++) await settle();
  expect(done(), what).toBe(true);
}

const field = () => host.querySelector<HTMLTextAreaElement>("textarea.ty-input");
const text = () => [...host.querySelectorAll(".ty-word")].map((word) => word.textContent).join(" ");
const typed = () => host.querySelectorAll(".ty-correct, .ty-incorrect").length;
const note = () => host.querySelector("p.dim-while-typing")?.textContent ?? "";

function type(letters: string) {
  for (const data of letters) {
    act(() => void field()!.dispatchEvent(new InputEvent("beforeinput", { inputType: "insertText", data, bubbles: true, cancelable: true })));
  }
}
const button = (label: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;

async function open(id: string) {
  act(() => root.render(<PracticePlayer id={id} />));
  await until(`the text of "${id}"`, () => field() !== null && text() !== "");
}

/** The progress as a round of syncing leaves it: every part of it is a new object. */
const progressArrives = (ids: string[], more = {}) =>
  act(() => useProgress.getState().replace({ ...useProgress.getState(), xp: 900, units: unitsOf(ids), ...more }));
/** Something was stored here by a round. */
const arrives = async (day: string, wpm: number) => {
  await updateValue(DAILY_KEY, (old) => ({ ...(old as object | undefined), [day]: { wpm, accuracy: 97, at: 5 } }), 5);
  act(() => useSyncStatus.setState((s) => ({ arrived: s.arrived + 1 })));
  await settle();
};

beforeEach(async () => {
  await wipeData();
  await useSettings.persist.rehydrate();
  useSettings.setState({ ...DEFAULT_SETTINGS });
  useProgress.setState({ ...DEFAULT_PROGRESS, hydrated: true, profile: "new", units: unitsOf(HOME_UNITS) });
  vi.stubGlobal("fetch", async (url: string) => new Response(readFileSync(path.join(process.cwd(), "public", url), "utf8")));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe("a text that is half typed, when something arrives from another device", () => {
  for (const id of ["known-keys", "quotes", "daily", "bursts", "books", "sprint", "finger"]) {
    it(`stays as it is in "${id}": with new points, and with a new unit`, async () => {
      await open(id);
      const before = text();
      type(before.slice(0, 7));
      const letters = typed();
      expect(letters).toBeGreaterThan(4);
      const surface = field();

      progressArrives(HOME_UNITS);
      expect(typed(), "after new points").toBe(letters);
      progressArrives([...HOME_UNITS, "home-gh", "top-ei"]);
      expect(typed(), "after a new unit").toBe(letters);
      progressArrives(HOME_UNITS, { profile: "experienced" });
      expect(typed(), "after another answer to how they type").toBe(letters);

      expect(text()).toBe(before);
      expect(field()).toBe(surface);
      // And it goes on from there.
      type(before.slice(7, 9));
      expect(typed()).toBeGreaterThan(letters);
    });
  }
});

describe("the keys another device learned", () => {
  it("are in the next text", async () => {
    await open("known-keys");
    type(text().slice(0, 3));
    progressArrives([...HOME_UNITS, "top-ei"]);
    expect(text()).not.toMatch(/[ei]/);
    act(() => button("New text").click());
    await until("a new text", () => typed() === 0);
    expect(text()).toMatch(/[ei]/);
  });

  it("are not in the same text typed once more", async () => {
    await open("known-keys");
    const before = text();
    type(before.replace(/\s+/g, " "));
    await until("the result", () => field() === null);
    progressArrives([...HOME_UNITS, "top-ei"]);
    const again = [...host.querySelectorAll("button")].find((b) => b.textContent?.includes("Repeat"));
    act(() => again!.click());
    await until("the text", () => field() !== null);
    expect(text()).toBe(before);
  });

  it("give a text at once where there was none to type", async () => {
    // A device that has just been joined: nothing was learned on it yet.
    useProgress.setState({ units: {} });
    act(() => root.render(<PracticePlayer id="known-keys" />));
    await until("the empty page", () => (host.textContent ?? "").includes("Go to the course"));
    progressArrives(HOME_UNITS);
    await until("a text", () => field() !== null && text() !== "");
  });
});

describe("the note of the daily challenge", () => {
  const today = localDay(Date.now());

  it("shows the result that counted on another device as soon as it arrives", async () => {
    await open("daily");
    expect(note()).toContain("Your first finished try is the one that counts.");
    await arrives(today, 61);
    expect(note()).toContain("Today's counted result: 61 wpm at 97%.");
  });

  it("is left alone while the text is half typed, and is right for the next one", async () => {
    await open("daily");
    const before = note();
    type(text().slice(0, 7));
    const letters = typed();
    // A pause: only then does a round run.
    act(() => useUi.getState().setHandsOn(false));
    await arrives(today, 61);
    expect(note()).toBe(before);
    expect(typed()).toBe(letters);
    act(() => button("New text").click());
    await until("the note", () => note().includes("Today's counted result: 61 wpm"));
  });
});
