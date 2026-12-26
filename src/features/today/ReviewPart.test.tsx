// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TypingSession } from "@/engine/session";
import { computeStats } from "@/engine/stats";
import type { Token } from "@/engine/types";
import type { FirstTry, Question } from "@/features/learn/steps/KeyQuiz";
import { completeRun } from "@/features/progress/complete";
import type { FinishedRun } from "@/features/typing";
import { wipeData } from "@/store/db";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import type { ReviewProgress } from "./plan";
import { ReviewPart } from "./ReviewPart";

// The questions are "answered" by one press, both right.
vi.mock("@/features/learn/steps/KeyQuiz", () => ({
  KeyQuiz: ({ questions, onFinish }: { questions: Question[]; onFinish(first: FirstTry[]): void }) => (
    <button data-do="quiz" onClick={() => onFinish(questions.map((q) => ({ ...q, correct: true, ms: 900 })))}>
      quiz
    </button>
  ),
}));
// The drill is "typed" by one press: every word right, one key every 150 ms.
vi.mock("@/features/learn/steps/TypeStep", () => ({
  TypingRun: ({ tokens, onFinish }: { tokens: Token[]; onFinish(run: FinishedRun, extra: { wrongShift: number; wrongCapitals: number }): void }) => (
    <button
      data-do="drill"
      onClick={() => {
        const session = new TypingSession(tokens);
        let t = 0;
        for (const token of tokens) for (const ch of token.text + token.sep) session.input(ch, (t += 150));
        const record = session.record();
        onFinish({ record, stats: computeStats(record), failed: false }, { wrongShift: 0, wrongCapitals: 0 });
      }}
    >
      drill
    </button>
  ),
}));
vi.mock("@/features/progress/complete", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/progress/complete")>()),
  completeRun: vi.fn(),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DAY = "2026-12-26";
/** The home row, as known after the unit that teaches A and the semicolon. */
const HOME_ROW: readonly string[] = [..."fjdksla;"];

const saved = vi.mocked(completeRun);
let host: HTMLDivElement;
let root: Root;

const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));
const press = (what: "quiz" | "drill") => {
  const button = host.querySelector<HTMLButtonElement>(`[data-do="${what}"]`);
  expect(button, what).toBeTruthy();
  act(() => button!.click());
};

/** Opens a round of one key with these words to draw on, and returns how its drill was recorded. */
async function reviewKey(key: string, allowed: readonly string[], pool: readonly string[]) {
  const round: ReviewProgress = { keys: [key], first: {}, again: [] };
  act(() =>
    root.render(
      <ReviewPart progress={round} allowed={allowed} pool={pool} day={DAY} knowledge={{}} onProgress={() => {}} onSaved={() => {}} onDone={() => {}} />,
    ),
  );
  await settle();
  // A capital has no questions: it is only typed.
  if (host.querySelector('[data-do="quiz"]')) press("quiz");
  press("drill");
  await settle();
  expect(saved).toHaveBeenCalledTimes(1);
  return saved.mock.calls[0][0];
}

beforeEach(async () => {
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
});

describe("ReviewPart: recording the drill of a reviewed key", () => {
  it("counts the real words of a drill that is filled up with made-up ones, and never those", async () => {
    // Three real words have an A in them; a drill wants six different ones.
    const pool = ["ask", "sad", "dad"];
    const call = await reviewKey("a", HOME_ROW, pool);
    expect(call).toMatchObject({ kind: "practice", mode: "today-review", info: { key: "a" }, fluency: false });

    const typed = [...new Set(call.run.stats.words.map((w) => w.target))];
    const real = typed.filter((word) => pool.includes(word));
    expect(real.length).toBeGreaterThan(0);
    expect(real.length).toBeLessThan(typed.length);

    const counts = call.missedWords;
    expect(typeof counts).toBe("function");
    expect(typed.filter((word) => typeof counts === "function" && counts(word))).toEqual(real);
  });

  it("counts a real word that the drill wrote with a capital", async () => {
    // A capital D is drilled on words that start with it: "Dad", "Dads", "Dal".
    const pool = ["dad", "dads", "dal", "dada", "dales", "desk", "did", "disk"];
    const call = await reviewKey("D", [...HOME_ROW, "e", "i"], pool);
    expect(call).toMatchObject({ kind: "practice", mode: "today-review", info: { key: "D" } });

    const typed = [...new Set(call.run.stats.words.map((w) => w.target))];
    expect(typed.length).toBeGreaterThan(0);
    expect(typed.every((word) => word.startsWith("D") && pool.includes(word.toLowerCase()))).toBe(true);
    const counts = call.missedWords;
    expect(typed.every((word) => typeof counts === "function" && counts(word))).toBe(true);
  });
});
