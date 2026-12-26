// @vitest-environment jsdom
import { act, useMemo, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ScoreRow } from "@/store/db";
import { gameBySlug, type GameInfo } from "./catalog";
import type { GameDef } from "./engine";
import { GameShell } from "./GameShell";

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

/** A game with a choice on its start screen, wired the way `AlphabetGame` wires its order of letters. */
function Sprint() {
  const [order, setOrder] = useState("a-z");
  const def = useMemo(() => game(order), [order]);
  const options = (
    <div role="radiogroup" aria-label="Order of the letters">
      {["a-z", "z-a"].map((o) => (
        <button key={o} type="button" role="radio" aria-checked={o === order} onClick={() => setOrder(o)}>
          {o}
        </button>
      ))}
    </div>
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
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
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
