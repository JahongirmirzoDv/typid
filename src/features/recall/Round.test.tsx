// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { qwerty } from "@/content/layouts";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { useUi } from "@/store/ui";
import { getExercise, type Exercise } from "./exercises";
import { Round, type RoundResult } from "./Round";
import type { Look } from "./useLook";
import type { ViewProps } from "./useQuestions";

// One question, answered and ended by one press.
vi.mock("./views/FindKey", () => ({
  FindKey: ({ report, finish }: ViewProps) => (
    <button
      onClick={() => {
        report({ key: "f", correct: true, ms: 700, scored: true }, []);
        finish();
      }}
    >
      answer
    </button>
  ),
}));
vi.mock("@/features/progress/complete", () => ({ completeRun: vi.fn(() => Promise.resolve()) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LOOK: Look = { layout: qwerty, shape: "ansi", legends: "pc", six: "left" };
const busy = () => useUi.getState().handsOn;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  useUi.setState({ handsOn: false, typing: false });
  // Recall does not dim the page, and this does not depend on whether typing does.
  useSettings.setState({ ...DEFAULT_SETTINGS, focusMode: false });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function start(onDone: (result: RoundResult) => void = () => {}) {
  act(() =>
    root.render(
      <Round
        exercise={getExercise("find") as Exercise}
        look={LOOK}
        keys={["f", "j"]}
        asked={["f"]}
        knowledge={[]}
        seed={1}
        startedAt={performance.now()}
        onDone={onDone}
        onSaved={() => {}}
      />,
    ),
  );
}

// The answers are timed, and work such as syncing waits for `handsOn`.
describe("Round: busy hands", () => {
  it("are reported from the start of a round to its end", async () => {
    const atTheEnd: boolean[] = [];
    start(() => atTheEnd.push(busy()));
    expect(busy()).toBe(true);
    expect(useUi.getState().typing).toBe(false);
    await act(async () => host.querySelector("button")!.click());
    expect(atTheEnd).toEqual([false]);
    expect(busy()).toBe(false);
  });

  it("are free when a round is left half way", () => {
    start();
    expect(busy()).toBe(true);
    act(() => root.render(null));
    expect(busy()).toBe(false);
  });
});
