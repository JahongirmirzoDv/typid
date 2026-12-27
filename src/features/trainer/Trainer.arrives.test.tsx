// @vitest-environment jsdom
/**
 * What a round of syncing brings in while a drill is on screen, with the real
 * typing surface and the real course. The letters typed must stay.
 */
import "fake-indexeddb/auto";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { wipeData } from "@/store/db";
import { DEFAULT_PROGRESS, useProgress, type Progress, type UnitProgress } from "@/store/progress";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { Trainer } from "./Trainer";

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

const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));
async function until(what: string, done: () => boolean) {
  for (let i = 0; i < 100 && !done(); i++) await settle();
  expect(done(), what).toBe(true);
}

const field = () => host.querySelector<HTMLTextAreaElement>("textarea.ty-input");
const text = () => [...host.querySelectorAll(".ty-word")].map((word) => word.textContent).join(" ");
const typed = () => host.querySelectorAll(".ty-correct, .ty-incorrect").length;
/** The tiles of the keys in play, above the text. */
const tiles = () => [...host.querySelectorAll('ul[aria-label^="Keys in play"] button')].map((key) => key.textContent).join("");
const allKeysSwitch = () => host.querySelector('[role="switch"]');
const newDrill = () => act(() => host.querySelector<HTMLButtonElement>('button[aria-label="New drill"]')!.click());

function type(letters: string) {
  for (const data of letters) {
    act(() => void field()!.dispatchEvent(new InputEvent("beforeinput", { inputType: "insertText", data, bubbles: true, cancelable: true })));
  }
}

/** The progress as a round of syncing leaves it: every part of it is a new object. */
const arrives = (more: Partial<Progress>) => act(() => useProgress.getState().replace({ ...useProgress.getState(), ...more }));

beforeEach(async () => {
  await wipeData();
  await useSettings.persist.rehydrate();
  useSettings.setState({ ...DEFAULT_SETTINGS });
  useProgress.setState({ ...DEFAULT_PROGRESS, hydrated: true, profile: "new", units: unitsOf(HOME_UNITS) });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<Trainer />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("a drill that is half typed, when something arrives from another device", () => {
  beforeEach(() => until("the drill", () => field() !== null && text() !== ""));

  const cases: [string, Partial<Progress>][] = [
    ["new points", { xp: 900, units: unitsOf(HOME_UNITS) }],
    ["a new unit", { units: unitsOf([...HOME_UNITS, "home-gh", "top-ei"]) }],
    ["another answer to how they type", { profile: "experienced" }],
  ];
  for (const [what, more] of cases) {
    it(`stays as it is with ${what}`, async () => {
      const before = { text: text(), tiles: tiles(), field: field() };
      expect(before.tiles).toBe("FJDKSLA");
      type(before.text.slice(0, 7));
      const letters = typed();
      expect(letters).toBeGreaterThan(4);

      arrives(more);
      await settle();
      expect(typed()).toBe(letters);
      expect({ text: text(), tiles: tiles(), field: field() }).toEqual(before);
      // Nothing above the text comes or goes either: that would move it.
      expect(allKeysSwitch()).not.toBeNull();
    });
  }

  it("is followed by one with the keys that arrived", async () => {
    type(text().slice(0, 3));
    arrives({ units: unitsOf([...HOME_UNITS, "top-ei"]) });
    newDrill();
    await until("the new drill", () => typed() === 0);
    expect(tiles()).toBe("FJDKSLAEI");
  });

  it("still changes at once when the learner asks for all keys", async () => {
    type(text().slice(0, 3));
    act(() => (allKeysSwitch() as HTMLElement).click());
    await until("the new drill", () => typed() === 0);
    expect(tiles()).toHaveLength(26);
  });
});

describe("the trainer on a device where nothing was learned yet", () => {
  beforeEach(async () => {
    act(() => root.unmount());
    useProgress.setState({ units: {} });
    root = createRoot(host);
    act(() => root.render(<Trainer />));
    await until("the empty page", () => (host.textContent ?? "").includes("No letters to train yet"));
  });

  it("starts as soon as the learned units arrive", async () => {
    arrives({ units: unitsOf(HOME_UNITS) });
    await until("the drill", () => field() !== null && text() !== "");
    expect(tiles()).toBe("FJDKSLA");
  });
});
