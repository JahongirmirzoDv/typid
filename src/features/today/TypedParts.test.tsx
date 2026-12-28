// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PRINTABLE } from "@/content/types";
import type { TypingSession } from "@/engine/session";
import { computeStats } from "@/engine/stats";
import { completeRun } from "@/features/progress/complete";
import type { FinishedRun } from "@/features/typing";
import { wipeData } from "@/store/db";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { TextPart, WeakPart } from "./TypedParts";

// The run is "typed" by one press: the first hundred words, every one right, one key every 150 ms.
vi.mock("@/features/typing", async () => ({
  useRun: (await vi.importActual<typeof import("@/features/typing/useRun")>("@/features/typing/useRun")).useRun,
  TypingArea: ({ session, onFinish }: { session: TypingSession; onFinish(run: FinishedRun): void }) => (
    <button
      data-do="finish"
      onClick={() => {
        let t = 0;
        for (const word of session.words.slice(0, 100)) for (const ch of `${word.target} `) session.input(ch, (t += 150));
        session.finish(t + 150);
        const record = session.record();
        onFinish({ record, stats: computeStats(record), failed: false });
      }}
    >
      finish
    </button>
  ),
}));
vi.mock("@/features/progress/complete", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/progress/complete")>()),
  completeRun: vi.fn(),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOON = new Date(2026, 11, 26, 12).getTime();
const DAY = "2026-12-26";

/** The home row, as known after the unit that teaches A and the semicolon. */
const HOME_ROW: readonly string[] = [..."fjdksla;"];
/** Too few real words for a whole drill, so it is filled up with groups of the known letters. */
const FEW_WORDS: readonly string[] = ["ask", "sad", "dad", "lad", "all", "as", "fad", "flask", "salad", "fall", "add", "alas"];

const saved = vi.mocked(completeRun);
let host: HTMLDivElement;
let root: Root;

/** Lets key statistics and the sentence bank arrive. */
const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));

/** Finishes the run on screen and returns how it was recorded. */
async function finishRun() {
  for (let i = 0; i < 100 && !host.querySelector('[data-do="finish"]'); i++) await settle();
  const button = host.querySelector<HTMLButtonElement>('[data-do="finish"]');
  expect(button, "the run").toBeTruthy();
  act(() => button!.click());
  await settle();
  expect(saved).toHaveBeenCalledTimes(1);
  return saved.mock.calls[0][0];
}

beforeEach(async () => {
  // The words of a drill are chosen from the day and the time, so the clock is held still.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOON);
  await wipeData();
  saved.mockReset();
  saved.mockRejectedValue(new Error("not saved in this test"));
  useSettings.setState({ ...DEFAULT_SETTINGS });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("WeakPart: recording the weak-key drill", () => {
  it("counts the real words of a drill that is filled up with letter groups, and never the groups", async () => {
    act(() => root.render(<WeakPart keys={HOME_ROW} pool={FEW_WORDS} day={DAY} onDone={() => {}} />));
    const call = await finishRun();
    expect(call).toMatchObject({ kind: "practice", mode: "today-weak" });

    const typed = [...new Set(call.run.stats.words.map((w) => w.target))];
    const real = typed.filter((word) => FEW_WORDS.includes(word));
    // The drill held both: words from the list, and groups such as "fjdk".
    expect(real.length).toBeGreaterThan(0);
    expect(real.length).toBeLessThan(typed.length);

    const counts = call.missedWords;
    expect(typeof counts).toBe("function");
    expect(typed.filter((word) => typeof counts === "function" && counts(word))).toEqual(real);
  });

  it("counts every word of a drill made of real words", async () => {
    // Sixteen words for five letters: enough for a whole drill, with some for every key.
    const keys = [..."asdfl"];
    const pool = ["sad", "dad", "lad", "all", "as", "fad", "salad", "fall", "add", "alas", "lass", "fads", "lads", "dads", "falls", "salsa"];
    act(() => root.render(<WeakPart keys={keys} pool={pool} day={DAY} onDone={() => {}} />));
    const call = await finishRun();

    const typed = [...new Set(call.run.stats.words.map((w) => w.target))];
    expect(typed.length).toBeGreaterThan(5);
    expect(typed.filter((word) => !pool.includes(word))).toEqual([]);
    const counts = call.missedWords;
    expect(typed.every((word) => typeof counts === "function" && counts(word))).toBe(true);
  });
});

describe("WeakPart: after a break", () => {
  it("names the keys missed in the reviews, and has them in every word", async () => {
    act(() => root.render(<WeakPart keys={HOME_ROW} missed={["f", "k"]} pool={FEW_WORDS} day={DAY} onDone={() => {}} />));
    const call = await finishRun();
    expect(host.textContent).toContain("Every word here has a key you missed: F and K.");
    expect(call).toMatchObject({ mode: "today-weak", info: { focus: "fk" } });
    for (const { target } of call.run.stats.words) expect(target).toMatch(/[fk]/);
  });
});

describe("TextPart: recording the real text", () => {
  it("counts written words, and leaves out a number, a dash or a letter on its own", async () => {
    act(() => root.render(<TextPart source="sentences" keys={[...PRINTABLE]} day={DAY} onDone={() => {}} onEmpty={() => {}} />));
    const call = await finishRun();
    expect(call).toMatchObject({ kind: "practice", mode: "today-text", info: { source: "sentences" } });

    const counts = call.missedWords;
    expect(typeof counts).toBe("function");
    if (typeof counts !== "function") return;
    expect(["The", "minutes.", "isn't", "a"].every(counts)).toBe(true);
    expect(["10:15", "-", "b", "365"].some(counts)).toBe(false);
    // Nearly all of a real text is words.
    const typed = call.run.stats.words.map((w) => w.target);
    expect(typed.filter(counts).length).toBeGreaterThan(typed.length * 0.8);
  });
});
