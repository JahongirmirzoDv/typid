// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CompleteInput } from "@/features/progress/complete";
import type { ScoreRow } from "@/store/db";
import { useProgress } from "@/store/progress";
import { useUi } from "@/store/ui";
import { BotRaceGame } from "./BotRaceGame";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/features/typing/sound", () => ({ playKey: () => {} }));

// Every race is run over the same 20 characters: 15 letters and 5 spaces.
const TEXT = "the sun is up we run";
vi.mock("@/content/quotes.json", () => ({ default: [{ id: "sun", text: "the sun is up we run", length: "short" }] }));

// The real module writes the race to the browser database; here it is kept in a list to look at.
let completed: CompleteInput[] = [];
vi.mock("@/features/progress/complete", () => ({
  completeRun: (input: CompleteInput) => {
    completed.push(input);
    return Promise.resolve({ award: { xp: 0 } });
  },
}));

// No earlier runs and no stored factor, so the bots run at 27, 30 and 33 words per minute.
let saved: ScoreRow[] = [];
vi.mock("@/store/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/store/db")>()),
  recentResults: () => Promise.resolve([]),
  getValue: () => Promise.resolve(undefined),
  setValue: () => Promise.resolve(),
  topScores: (game: string) => Promise.resolve(saved.filter((r) => r.game === game)),
  saveScore: (game: string, score: number, at: number, info?: ScoreRow["info"]) => {
    const row: ScoreRow = { id: `s${saved.length + 1}`, game, score, at, info };
    saved.push(row);
    return Promise.resolve(row);
  },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

/** The clock the page reads. It only moves when a test says so. */
let clock = 0;
/** Frames the page has asked for and not been given yet. */
let frames = new Map<number, FrameRequestCallback>();
let frameIds = 0;
/** What `document.hidden` answers. */
let tabHidden = false;

/** Lets `ms` go by, then draws one frame. */
function pass(ms: number) {
  clock += ms;
  act(() => {
    const due = [...frames.values()];
    frames.clear();
    for (const fn of due) fn(clock);
  });
}

/** Lets the saved speed, the words and the quotes load, and a finished race be recorded. */
async function settle() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

const text = () => host.textContent ?? "";
const button = (label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === label);
/** The hidden field the typing area listens on. */
const field = () => host.querySelector("textarea") as HTMLTextAreaElement;
/** The value under a label on the result screen. */
const stat = (label: string) => [...host.querySelectorAll("div")].find((d) => d.textContent === label)?.nextElementSibling?.textContent;

/** How far along the track a racer's bar is, in percent. */
function bar(name: string): number {
  const label = [...host.querySelectorAll("span")].find((s) => s.firstChild?.nodeValue === name);
  const fill = label?.nextElementSibling?.firstElementChild as HTMLElement | null | undefined;
  expect(fill, `the bar of ${name}`).toBeTruthy();
  return Number.parseFloat((fill as HTMLElement).style.width || "0");
}

const bars = () => ["You", "Steady bot", "Even bot", "Quick bot"].map(bar);

async function click(el: Element | null | undefined) {
  expect(el).toBeTruthy();
  act(() => (el as HTMLElement).click());
  await settle();
}

/** One key, as a browser reports it to the typing area. */
function key(ch: string) {
  act(() => {
    field().dispatchEvent(new InputEvent("beforeinput", { inputType: "insertText", data: ch, bubbles: true, cancelable: true }));
  });
}

/** How long the learner takes over each key. */
const STEP_MS = 400;

/** Types `chars` at a steady pace: a key, then 400 ms, for each. */
function type(chars: string) {
  for (const ch of chars) {
    key(ch);
    pass(STEP_MS);
  }
}

/** A key that is not a character, pressed wherever the focus is. */
function press(name: string, target: Element = document.activeElement ?? document.body): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
}

async function mount() {
  act(() => root.render(<BotRaceGame />));
  // The words and the quotes are files of their own and arrive a moment later.
  for (let i = 0; i < 100 && button("Start the race") === undefined; i++) await settle();
}

async function start() {
  await mount();
  await click(button("Start the race"));
  expect(field()).toBeTruthy();
}

/** Types the first half of the text: ten keys in four seconds. */
function typeFirstHalf() {
  type(TEXT.slice(0, 10));
}

function typeSecondHalf() {
  type(TEXT.slice(10));
}

beforeEach(() => {
  completed = [];
  saved = [];
  clock = 1000;
  frames = new Map();
  frameIds = 0;
  tabHidden = false;
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => {
    frameIds += 1;
    frames.set(frameIds, fn);
    return frameIds;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => {
    frames.delete(id);
  });
  Object.defineProperty(document, "hidden", { configurable: true, get: () => tabHidden });
  // Saved progress has loaded, and it is empty: the race uses every letter.
  useProgress.setState({ hydrated: true, units: {} });
  useUi.setState({ typing: false, paletteOpen: false });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, "hidden");
});

describe("Bot Race: a race without a pause", () => {
  it("moves the bots at their own speed from the first key", async () => {
    await start();
    // Nobody moves before the first key.
    pass(5000);
    expect(bars()).toEqual([0, 0, 0, 0]);

    typeFirstHalf();
    // 4 s in. You: 10 of 20 characters. The bots, at 27, 30 and 33 WPM, make 2.25, 2.5 and 2.75
    // characters a second: 9, 10 and 11 of 20.
    expect(bar("You")).toBe(50);
    expect(bar("Steady bot")).toBeCloseTo(45, 6);
    expect(bar("Even bot")).toBeCloseTo(50, 6);
    expect(bar("Quick bot")).toBeCloseTo(55, 6);
  });

  it("ends with the learner's speed and place", async () => {
    await start();
    type(TEXT);
    await settle();

    // 20 keys 400 ms apart: 19 gaps, 7.6 s. The bots need 20 × 12 000 / WPM: 8.9 s, 8.0 s and 7.3 s.
    expect(text()).toContain("Second place");
    // 4 words in 7.6 s: 4 / (7.6 / 60) = 31.58
    expect(stat("Speed")).toBe("32 wpm");
    expect(stat("Place")).toBe("2nd of 4");
    expect(completed).toHaveLength(1);
    expect(completed[0].run.stats.durationMs).toBe(7600);
    expect(completed[0].run.stats.wpm).toBe(31.58);
    expect(completed[0].info).toMatchObject({ place: 2 });
  });
});

describe("Bot Race: when something arrives from another device", () => {
  it("goes on with the same text, from the same place", async () => {
    await start();
    typeFirstHalf();
    const area = field();
    // Units passed elsewhere: from now on a race keeps to these letters, and TEXT needs others.
    const passed = { stars: 3 as const, checkPassed: true, bestAccuracy: 98, bestWpm: 12, attempts: 1, completedAt: 5 };
    act(() => useProgress.setState({ units: { "home-fj": passed, "home-dk": passed } }));
    await settle();
    pass(0);
    expect(field()).toBe(area);
    expect(bar("You")).toBe(50);

    typeSecondHalf();
    await settle();
    expect(text()).toContain("Second place");
    expect(completed[0].run.stats.durationMs).toBe(7600);
    // The next race is run over the letters learned.
    await click(button("Race again"));
    expect(field()).toBeTruthy();
    key(TEXT[0]);
    pass(STEP_MS);
    expect(bar("You")).toBe(0);
  });
});

describe("Bot Race: pausing", () => {
  it("is paused by Escape, and the screen says so and how to carry on", async () => {
    await start();
    typeFirstHalf();

    const escape = press("Escape");

    expect(text()).toContain("Paused");
    expect(text()).toContain("Press Enter to carry on.");
    expect(button("Carry on")).toBeTruthy();
    // The race is still there underneath, not thrown away.
    expect(field()).toBeTruthy();
    expect(text()).not.toContain("How to play");
    expect(escape.defaultPrevented).toBe(true);
  });

  it("uses the Escape key up when it pauses, so the command palette stays shut", async () => {
    await start();
    typeFirstHalf();
    const heard: string[] = [];
    const onKey = (e: KeyboardEvent) => heard.push(e.key);
    window.addEventListener("keydown", onKey);

    const first = press("Escape");
    // Already paused: this one is not the race's, and goes on to whoever else wants it.
    const second = press("Escape");
    window.removeEventListener("keydown", onKey);

    expect(first.defaultPrevented).toBe(true);
    expect(second.defaultPrevented).toBe(false);
    expect(heard).toEqual(["Escape"]);
    expect(text()).toContain("Paused");
  });

  it("freezes the bots and the clock while paused", async () => {
    await start();
    typeFirstHalf();
    press("Escape");
    const atPause = bars();
    // 4 s in, as in the race without a pause.
    expect(atPause[0]).toBe(50);
    expect(atPause[1]).toBeCloseTo(45, 6);
    expect(atPause[2]).toBeCloseTo(50, 6);
    expect(atPause[3]).toBeCloseTo(55, 6);

    // A minute goes by, a frame at a time.
    for (let i = 0; i < 60; i++) pass(1000);

    expect(bars()).toEqual(atPause);
    expect(text()).toContain("Paused");
  });

  it("stops the bots at the moment of the pause, not at the last frame drawn", async () => {
    await start();
    typeFirstHalf();
    // 200 ms more, and no frame is drawn before the key.
    clock += 200;
    press("Escape");

    // 4.2 s at 2.5 characters a second: 10.5 of 20.
    expect(bar("Even bot")).toBeCloseTo(52.5, 6);
  });

  it("takes no keys while paused", async () => {
    await start();
    typeFirstHalf();
    press("Escape");

    // The key that is wanted next, and a wrong one.
    key(TEXT[10]);
    key("x");
    pass(STEP_MS);

    expect(bar("You")).toBe(50);
    press("Enter");
    // Back in the race and drawn again: still 10 of 20, nothing was typed behind the pause.
    pass(0);
    expect(bar("You")).toBe(50);
    // The same key is still the one wanted, and now it counts.
    key(TEXT[10]);
    pass(STEP_MS);
    // 11 of 20
    expect(bar("You")).toBeCloseTo(55, 6);
  });

  it("carries on from the same place on Enter", async () => {
    await start();
    typeFirstHalf();
    press("Escape");
    const atPause = bars();
    for (let i = 0; i < 60; i++) pass(1000);

    const enter = press("Enter");

    expect(enter.defaultPrevented).toBe(true);
    expect(text()).not.toContain("Paused");
    expect(document.activeElement).toBe(field());
    // Not a step further than where they stood.
    pass(0);
    expect(bars()).toEqual(atPause);

    // 400 ms of racing later the race is 4.4 s old, not 64.4 s: 9.9, 11 and 12.1 of 20 characters.
    pass(400);
    expect(bar("Steady bot")).toBeCloseTo(49.5, 6);
    expect(bar("Even bot")).toBeCloseTo(55, 6);
    expect(bar("Quick bot")).toBeCloseTo(60.5, 6);
  });

  it("carries on from the button too", async () => {
    await start();
    typeFirstHalf();
    press("Escape");

    await click(button("Carry on"));

    expect(text()).not.toContain("Paused");
    expect(document.activeElement).toBe(field());
  });

  it("carries on with Enter when the focus is somewhere on the page", async () => {
    await start();
    typeFirstHalf();
    act(() => field().blur());
    expect(text()).toContain("Paused");
    expect(document.activeElement).toBe(document.body);

    press("Enter");

    expect(text()).not.toContain("Paused");
    expect(document.activeElement).toBe(field());
  });

  it("gives the keyboard back to the text when Carry on is pressed from the keyboard", async () => {
    await start();
    typeFirstHalf();
    press("Escape");
    // Tab to the button, then Enter, which a browser turns into a click with the focus still on the button.
    const carryOn = button("Carry on")!;
    act(() => carryOn.focus());
    act(() => carryOn.click());
    await settle();

    expect(text()).not.toContain("Paused");
    expect(document.activeElement).toBe(field());
  });

  it("stays paused when Enter is meant for the open command palette", async () => {
    await start();
    typeFirstHalf();
    press("Escape");
    act(() => useUi.setState({ paletteOpen: true }));

    const enter = press("Enter");

    expect(enter.defaultPrevented).toBe(false);
    expect(text()).toContain("Paused");
  });

  it("leaves Enter to a button or link that has the focus", async () => {
    await start();
    typeFirstHalf();
    const back = host.querySelector('a[href="/games/"]') as HTMLElement;
    act(() => back.focus());
    expect(text()).toContain("Paused");

    const enter = press("Enter");

    expect(enter.defaultPrevented).toBe(false);
    expect(text()).toContain("Paused");
  });

  it("is paused when the tab is hidden", async () => {
    await start();
    typeFirstHalf();
    const before = bars();

    tabHidden = true;
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    // Hidden for a minute; a hidden tab draws no frames.
    clock += 60_000;
    tabHidden = false;
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    pass(0);

    expect(text()).toContain("Paused");
    expect(bars()).toEqual(before);
  });

  it("is paused when the focus leaves the typing area", async () => {
    await start();
    typeFirstHalf();
    const before = bars();

    act(() => field().blur());
    for (let i = 0; i < 60; i++) pass(1000);

    expect(text()).toContain("Paused");
    expect(bars()).toEqual(before);
  });

  it("is paused by its own button", async () => {
    await start();
    typeFirstHalf();

    await click(button("Pause"));

    expect(text()).toContain("Paused");
    expect(button("Pause")?.disabled).toBe(true);
  });

  it("can be paused before the first key", async () => {
    await start();
    press("Escape");
    expect(text()).toContain("Paused");

    pass(30_000);
    press("Enter");
    type(TEXT);
    await settle();

    expect(completed[0].run.stats.durationMs).toBe(7600);
  });

  it("brings the rest of the page back while paused", async () => {
    await start();
    typeFirstHalf();
    expect(useUi.getState().typing).toBe(true);

    press("Escape");

    expect(useUi.getState().typing).toBe(false);
  });

  it("goes back to the start when the race is stopped from the pause screen", async () => {
    await start();
    typeFirstHalf();
    press("Escape");

    await click(button("Stop"));

    expect(text()).toContain("How to play");
    expect(text()).not.toContain("Paused");
    expect(completed).toHaveLength(0);
    // The next race starts fresh.
    await click(button("Start the race"));
    pass(STEP_MS);
    expect(bars()).toEqual([0, 0, 0, 0]);
    expect(text()).not.toContain("Paused");
  });

  it("tells a screen reader how to pause", async () => {
    await start();
    expect(field().getAttribute("aria-label")).toContain("Press Escape to pause.");
    expect(text()).toContain("pauses the race");
  });
});

describe("Bot Race: a race with a pause in it", () => {
  /** Runs one whole race and returns what was saved and shown. */
  async function race(pauses: "none" | "escape" | "hidden tab and lost focus") {
    await start();
    typeFirstHalf();
    if (pauses === "escape") {
      press("Escape");
      for (let i = 0; i < 60; i++) pass(1000);
      press("Enter");
    }
    if (pauses === "hidden tab and lost focus") {
      tabHidden = true;
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      clock += 45_000;
      tabHidden = false;
      await click(button("Carry on"));
      act(() => field().blur());
      for (let i = 0; i < 15; i++) pass(1000);
      press("Enter");
    }
    typeSecondHalf();
    await settle();

    const shown = { headline: host.querySelector("h2")?.textContent, speed: stat("Speed"), place: stat("Place"), standings: host.querySelector("ol")?.textContent };
    const [done] = completed;
    const [score] = saved;
    act(() => root.unmount());
    host.remove();
    return { shown, run: done.run, info: done.info, score: score.score, scoreInfo: score.info };
  }

  /** A clean page for the second race of a test. */
  function again() {
    completed = [];
    saved = [];
    clock = 1000;
    frames = new Map();
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  }

  it("ends exactly as the same race without one", async () => {
    const plain = await race("none");
    again();
    const paused = await race("escape");

    // 7.6 s of typing. With the minute spent paused it would be 67.6 s, and last place.
    expect(paused.run.stats.durationMs).toBe(7600);
    expect(paused.info).toMatchObject({ place: 2 });
    expect(paused.shown.headline).toBe("Second place");
    expect(paused.shown.speed).toBe("32 wpm");
    expect(paused.shown.standings).toContain("7.6 s");
    // Every key at the same moment of the race, so the saved run and everything worked out from it are the same.
    expect(paused.run).toEqual(plain.run);
    expect(paused.info).toEqual(plain.info);
    expect(paused.score).toBe(plain.score);
    expect(paused.scoreInfo).toEqual(plain.scoreInfo);
    expect(paused.shown).toEqual(plain.shown);
  });

  it("ends the same after a hidden tab and a lost focus too", async () => {
    const plain = await race("none");
    again();
    const paused = await race("hidden tab and lost focus");

    expect(paused.run.stats.durationMs).toBe(7600);
    expect(paused.run).toEqual(plain.run);
    expect(paused.info).toEqual(plain.info);
    expect(paused.score).toBe(plain.score);
    expect(paused.shown).toEqual(plain.shown);
  });
});
