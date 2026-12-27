// @vitest-environment jsdom
import { act, useEffect, useMemo, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSyncStatus } from "@/features/sync/status";
import type { ScoreRow } from "@/store/db";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { useUi } from "@/store/ui";
import { Segmented } from "@/ui";
import { gameBySlug, type GameInfo } from "./catalog";
import type { GameDef } from "./engine";
import { ENTER_GRACE_MS, GameShell } from "./GameShell";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

// The real module writes the round to the browser database; the shell only needs it to answer.
vi.mock("@/features/progress/complete", () => ({ completeRun: () => Promise.resolve({ award: { xp: 0 } }) }));
vi.mock("@/features/typing/sound", () => ({ playKey: () => {} }));

// Scores are kept in a list instead of the browser database.
let saved: ScoreRow[] = [];
vi.mock("@/store/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/store/db")>()),
  topScores: (game: string) => Promise.resolve(saved.filter((r) => r.game === game)),
  saveScore: (game: string, score: number, at: number, info?: ScoreRow["info"]) => {
    const row: ScoreRow = { id: `s${saved.length + 1}`, game, score, at, info };
    saved.push(row);
    return Promise.resolve(row);
  },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const INFO = gameBySlug("alphabet") as GameInfo;

interface Round {
  events: readonly { type: string }[];
  order: string;
  /** Keys that were right; the round ends on the first key. */
  right: number;
  done: boolean;
}

/** A one-key game with a board for each order, as Alphabet Sprint has. "!" is a wrong key. */
function game(order: string): GameDef<Round> {
  return {
    create: () => ({ events: [], order, right: 0, done: false }),
    step: (s) => s,
    key: (s, ch) => ({ ...s, events: [{ type: ch === "!" ? "wrong" : "hit" }], right: ch === "!" ? 0 : 1, done: true }),
    isOver: (s) => s.done,
    score: () => 3000,
    tally: (s) => ({ durationMs: 3000, correct: s.right, wrong: 1 - s.right }),
    board: order,
    headline: (s) => `Done: ${s.order}`,
  };
}

/** Teaches the game more letters, as a unit that arrives from another device does: another game, on another board. */
let learnMore: () => void = () => {};

/** Every time an order was picked, by mouse or by key. */
let picks: string[] = [];

/**
 * A game with a choice on its start screen, wired the way `AlphabetGame` wires
 * its order of letters: the same control, and a new game for each order.
 */
function Sprint() {
  const [order, setOrder] = useState("a-z");
  useEffect(() => {
    learnMore = () => setOrder("a-z, more letters");
  }, []);
  const def = useMemo(() => game(order), [order]);
  const options = (
    <Segmented
      label="Order of the letters"
      value={order}
      onChange={(next) => {
        picks.push(next);
        setOrder(next);
      }}
      options={["a-z", "z-a"].map((o) => ({ value: o, label: o }))}
    />
  );
  return (
    <GameShell info={INFO} def={def} options={options}>
      {(engine) => <p data-testid="round">{engine.current()?.order}</p>}
    </GameShell>
  );
}

let host: HTMLDivElement;
let root: Root;

const text = () => host.textContent ?? "";
const button = (label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === label);
const choices = () => host.querySelector('[role="radiogroup"][aria-label="Order of the letters"]');
const chosen = () => choices()?.querySelector('[aria-checked="true"]')?.textContent;
const round = () => host.querySelector('[data-testid="round"]')?.textContent;
/** The value under a label on the result screen. */
const stat = (label: string) => [...host.querySelectorAll("div")].find((d) => d.textContent === label)?.nextElementSibling?.textContent;

/** Lets saved scores load and the result be recorded. */
async function settle() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

async function click(el: Element | null | undefined) {
  expect(el).toBeTruthy();
  act(() => (el as HTMLElement).click());
  await settle();
}

/** A click with the mouse, as Chrome does it: the button takes the focus, then it is pressed. */
async function mouseClick(el: Element | null | undefined) {
  expect(el).toBeTruthy();
  act(() => {
    (el as HTMLElement).focus();
    (el as HTMLElement).click();
  });
  await settle();
}

/**
 * The Enter key, as a browser handles it: the key goes to whatever has the
 * focus, and a focused button is pressed by it unless a listener took the key.
 * (jsdom sends the key but does not press the button, so that part is done here.)
 */
async function pressEnter(): Promise<KeyboardEvent> {
  const target = document.activeElement ?? document.body;
  const event = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
  act(() => {
    target.dispatchEvent(event);
    if (!event.defaultPrevented && target instanceof HTMLButtonElement) target.click();
  });
  await settle();
  return event;
}

/** Moves the clock past the moment after a round in which Enter is not listened to. */
function waitOutTheGrace() {
  const real = performance.now.bind(performance);
  vi.spyOn(performance, "now").mockImplementation(() => real() + ENTER_GRACE_MS + 1);
}

const option = (label: string) => [...(choices()?.querySelectorAll('[role="radio"]') ?? [])].find((b) => b.textContent === label);

/** The hidden field the game listens on. */
const field = () => host.querySelector("input") as HTMLInputElement;

/** One key typed into the game. */
async function type(ch: string) {
  act(() => {
    field().dispatchEvent(new InputEvent("beforeinput", { inputType: "insertText", data: ch, bubbles: true, cancelable: true }));
  });
  await settle();
}

/** Plays one round from the start or result screen, ending it with `ch`. */
async function play(ch = "a") {
  await click(button("Start") ?? button("Play again"));
  await type(ch);
}

beforeEach(() => {
  saved = [];
  picks = [];
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  vi.restoreAllMocks();
  act(() => root.unmount());
  host.remove();
  document.body.innerHTML = "";
});

async function mount() {
  act(() => root.render(<Sprint />));
  await settle();
}

describe("GameShell: a game's choices", () => {
  it("are on the start screen, away during a round, and back on the result screen", async () => {
    await mount();
    expect(choices()).not.toBeNull();

    await click(button("Start"));
    expect(round()).toBe("a-z");
    expect(choices()).toBeNull();

    await type("a");
    expect(text()).toContain("Done: a-z");
    expect(button("Play again")).toBeTruthy();
    expect(choices()).not.toBeNull();
    expect(chosen()).toBe("a-z");
    // The top five sits right above and is not what the choice changes.
    expect(text()).toContain("Next round");
  });

  it("keep the result on screen when another one is picked, and the next round uses it", async () => {
    await mount();
    await play();

    await click(choices()?.querySelector('[aria-checked="false"]'));
    expect(chosen()).toBe("z-a");
    // Still the round that was played: its headline, its time, and its place in the top five.
    expect(text()).toContain("Done: a-z");
    expect(stat("Time")).toBe("3.00 s");
    expect(stat("New best")).toBe("3.00 s");
    expect(text()).toContain("this round");

    await click(button("Play again"));
    expect(round()).toBe("z-a");
  });

  it("do not bring another board's scores into a result", async () => {
    // 2000 ms, shown as "2.00 s": the only score so far, and it is on the z-a board.
    saved = [{ id: "old", game: INFO.slug, score: 2000, at: 1, info: { board: "z-a" } }];
    await mount();
    // No key was right, so this a-z round is shown but not saved.
    await play("!");
    expect(text()).toContain("No key was right this round");
    expect(stat("Best")).toBe("–");
    expect(text()).not.toContain("Top five");

    await click(choices()?.querySelector('[aria-checked="false"]'));
    expect(chosen()).toBe("z-a");
    // The round was a-z, and a-z still has no score.
    expect(stat("Best")).toBe("–");
    expect(text()).not.toContain("Top five");

    // Back on the start screen, z-a is the board to show.
    await click(button("Play again"));
    act(() => {
      field().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });
    await click(button("Stop"));
    expect(text()).toContain("Your best: 2.00 s");
  });
});

describe("GameShell: when something arrives from another device", () => {
  it("lets a round go on, and saves it on the board it was played on", async () => {
    await mount();
    await click(button("Start"));
    act(() => learnMore());
    await settle();
    expect(round()).toBe("a-z");

    await type("a");
    expect(text()).toContain("Done: a-z");
    expect(saved.map((r) => r.info?.board)).toEqual(["a-z"]);
    await click(button("Play again"));
    expect(round()).toBe("a-z, more letters");
  });

  it("shows a better score that came in", async () => {
    await mount();
    expect(text()).not.toContain("Your best");
    saved = [{ id: "phone", game: INFO.slug, score: 2000, at: 1, info: { board: "a-z" } }];
    act(() => useSyncStatus.setState((s) => ({ arrived: s.arrived + 1 })));
    await settle();
    expect(text()).toContain("Your best: 2.00 s");
  });
});

describe("GameShell: Enter after a choice was made with the mouse", () => {
  it("starts the round on the start screen, with the order just chosen", async () => {
    await mount();
    await mouseClick(option("z-a"));
    expect(chosen()).toBe("z-a");
    // The click left the focus on the option, as it does in Chrome.
    expect(document.activeElement).toBe(option("z-a"));

    const enter = await pressEnter();
    expect(round()).toBe("z-a");
    expect(choices()).toBeNull();
    // The key was used up: the option was not pressed a second time.
    expect(enter.defaultPrevented).toBe(true);
    expect(picks).toEqual(["z-a"]);
    // The game has the keyboard now.
    expect(document.activeElement).toBe(field());
  });

  it("starts the next round on the result screen, with the order just chosen", async () => {
    await mount();
    await play();
    expect(text()).toContain("Done: a-z");
    waitOutTheGrace();

    await mouseClick(option("z-a"));
    expect(chosen()).toBe("z-a");
    expect(text()).toContain("Done: a-z");

    await pressEnter();
    expect(round()).toBe("z-a");
    expect(picks).toEqual(["z-a"]);
  });

  it("starts the round when the order that was clicked is the one already chosen", async () => {
    await mount();
    await mouseClick(option("a-z"));
    await pressEnter();
    expect(round()).toBe("a-z");
  });

  it("still waits a moment after a round, so a key meant for the round does not start the next", async () => {
    await mount();
    await play();
    // Straight after the round, with the focus on the chosen order.
    act(() => (option("a-z") as HTMLElement).focus());
    const enter = await pressEnter();
    expect(enter.defaultPrevented).toBe(false);
    expect(round()).toBeUndefined();
    expect(text()).toContain("Done: a-z");
  });
});

describe("GameShell: Enter on other controls", () => {
  it("chooses an order that is not chosen yet, and only the next Enter starts the round", async () => {
    await mount();
    // Reached with Tab, not clicked.
    act(() => (option("z-a") as HTMLElement).focus());

    const first = await pressEnter();
    expect(first.defaultPrevented).toBe(false);
    expect(chosen()).toBe("z-a");
    expect(round()).toBeUndefined();
    expect(button("Start")).toBeTruthy();

    await pressEnter();
    expect(round()).toBe("z-a");
    expect(picks).toEqual(["z-a"]);
  });

  it("leaves the Start button and the links to do their own work", async () => {
    await mount();
    const back = host.querySelector('a[href="/games/"]') as HTMLElement;
    act(() => back.focus());
    const onLink = await pressEnter();
    expect(onLink.defaultPrevented).toBe(false);
    expect(round()).toBeUndefined();

    act(() => (button("Start") as HTMLElement).focus());
    const onStart = await pressEnter();
    // Not taken by the page: the button's own press starts the round, once.
    expect(onStart.defaultPrevented).toBe(false);
    expect(round()).toBe("a-z");
  });

  it("does not take Enter from a chosen option that is not one of the game's own", async () => {
    await mount();
    const other = document.createElement("button");
    other.setAttribute("role", "radio");
    other.setAttribute("aria-checked", "true");
    document.body.append(other);
    other.focus();

    const enter = await pressEnter();
    expect(enter.defaultPrevented).toBe(false);
    expect(round()).toBeUndefined();
    expect(button("Start")).toBeTruthy();
  });

  it("starts the round from anywhere else on the page", async () => {
    await mount();
    const enter = await pressEnter();
    expect(enter.defaultPrevented).toBe(true);
    expect(round()).toBe("a-z");
  });
});

describe("GameShell: busy hands", () => {
  const busy = () => useUi.getState().handsOn;

  afterEach(() => useSettings.setState({ ...DEFAULT_SETTINGS }));

  it("are reported while a round is played, whatever the focus mode is", async () => {
    for (const focusMode of [true, false]) {
      useSettings.setState({ focusMode });
      act(() => root.unmount());
      root = createRoot(host);
      await mount();
      expect(busy()).toBe(false);
      await click(button("Start"));
      expect(busy()).toBe(true);
      expect(useUi.getState().typing).toBe(focusMode);
      await type("a");
      expect(text()).toContain("Done: a-z");
      expect(busy()).toBe(false);
    }
  });

  it("are free during a pause and after leaving the page", async () => {
    await mount();
    await click(button("Start"));
    await click(button("Pause"));
    expect(busy()).toBe(false);
    await click(button("Resume") ?? button("Carry on") ?? button("Continue"));
    expect(busy()).toBe(true);
    act(() => root.render(null));
    expect(busy()).toBe(false);
  });
});
