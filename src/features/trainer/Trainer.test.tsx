// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { knownKeysAfter } from "@/content/curriculum";
import words1k from "@/content/words/en-1k.json";
import type { TypingSession } from "@/engine/session";
import { computeStats } from "@/engine/stats";
import { completeRun } from "@/features/progress/complete";
import type { FinishedRun } from "@/features/typing";
import { wipeData } from "@/store/db";
import { DEFAULT_PROGRESS, useProgress, type Profile } from "@/store/progress";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { Trainer } from "./Trainer";

const POOL: readonly string[] = words1k;
const LISTED = new Set(POOL);

/** F and J alone: no real word fits, so the drill is made-up words (jfj, fjjf). */
const F_AND_J = knownKeysAfter(["home-fj"]);

let knownKeys: readonly string[] = F_AND_J;

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/features/test/useTestData", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/test/useTestData")>()),
  useSettingsReady: () => true,
  useWordPool: (tier: string | null) => (tier ? POOL : null),
}));
vi.mock("@/features/learn/useCourse", () => ({ useCourse: () => ({ ready: true, knownKeys }) }));
// The drill is "typed" by one press: every word right, one key every 150 ms.
vi.mock("@/features/typing", () => ({
  TypingArea: ({ session, onFinish }: { session: TypingSession; onFinish(run: FinishedRun): void }) => (
    <button
      data-do="finish"
      onClick={() => {
        let t = 0;
        for (const word of [...session.words]) for (const ch of word.target + word.sep) session.input(ch, (t += 150));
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

const saved = vi.mocked(completeRun);
let host: HTMLDivElement;
let root: Root;

/** Lets stored choices and key statistics arrive. */
const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));

/** Opens the trainer and finishes its first drill. Returns how the drill was recorded. */
async function finishDrill(profile: Profile | null) {
  useProgress.setState({ ...DEFAULT_PROGRESS, hydrated: true, profile });
  act(() => root.render(<Trainer />));
  await settle();
  const button = host.querySelector<HTMLButtonElement>('[data-do="finish"]');
  expect(button, "the drill").toBeTruthy();
  act(() => button!.click());
  await settle();
  expect(saved).toHaveBeenCalledTimes(1);
  return saved.mock.calls[0][0];
}

beforeEach(async () => {
  await wipeData();
  knownKeys = F_AND_J;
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
});

describe("Trainer: recording a finished drill", () => {
  it("counts missed words when the whole drill is real words", async () => {
    // Someone who already types has every letter in play, and the word list has words for each.
    const call = await finishDrill("experienced");
    const words = call.run.stats.words.map((w) => w.target);
    expect(words.length).toBeGreaterThan(0);
    expect(words.filter((w) => !LISTED.has(w))).toEqual([]);
    expect(call).toMatchObject({ kind: "practice", mode: "trainer", missedWords: true });
  });

  it("does not count them when the drill had to make words up", async () => {
    // A new learner who knows F and J: nothing in the word list fits.
    const call = await finishDrill("new");
    const words = call.run.stats.words.map((w) => w.target);
    expect(words.length).toBeGreaterThan(0);
    expect(words.some((w) => !LISTED.has(w))).toBe(true);
    expect(call).toMatchObject({ kind: "practice", mode: "trainer", missedWords: false });
  });
});
