// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { qwerty } from "@/content/layouts";
import { getExercise } from "../exercises";
import { Result } from "../Result";
import type { RoundResult } from "../Round";
import type { ViewProps } from "../useQuestions";
import { Dictation } from "./Dictation";
import { FindKey } from "./FindKey";
import { PlaceLetter } from "./PlaceLetter";

/**
 * A learner who presses 6 with the left index finger reaches it from F. Every
 * recall screen that says where 6 is must say so, and agree with the sentence
 * about its finger that is shown beside it.
 */
const FROM_F = "6 is two rows up and two keys right from F.";
const FROM_J = "6 is two rows up and left from J.";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
let say: ReturnType<typeof vi.fn<ViewProps["say"]>>;

beforeEach(() => {
  // jsdom has no media queries; the keyboard picture asks whether motion is reduced.
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  say = vi.fn<ViewProps["say"]>();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function show(node: ReactNode): void {
  act(() => root.render(node));
}

/** A round that asks about the 6 key only. */
function round(six: "left" | "right"): ViewProps {
  return {
    layout: qwerty,
    keys: ["5", "6", "7"],
    asked: ["6"],
    knowledge: [],
    seed: 1,
    shape: "ansi",
    legends: "pc",
    six,
    startedAt: 0,
    report: () => {},
    finish: () => {},
    say,
  };
}

/** Types one character into the exercise's hidden field, the way a browser reports it. */
function type(ch: string): void {
  const field = host.querySelector("input");
  if (!field) throw new Error("There is no field to type into.");
  act(() => {
    field.dispatchEvent(new InputEvent("beforeinput", { inputType: "insertText", data: ch, bubbles: true, cancelable: true }));
  });
}

/** What the exercise said about the last answer. */
function said(): string {
  const calls = say.mock.calls.filter(([, tone]) => tone === "wrong");
  return calls[calls.length - 1]?.[0] ?? "";
}

describe("Find the key", () => {
  it("says 6 is reached from J when the right index finger presses it", () => {
    show(<FindKey {...round("right")} />);
    type("5");
    expect(said()).toBe(`Not quite. You pressed 5. ${FROM_J} The right index finger presses 6.`);
  });

  it("says 6 is reached from F when the left index finger presses it", () => {
    show(<FindKey {...round("left")} />);
    type("5");
    expect(said()).toBe(`Not quite. You pressed 5. ${FROM_F} The left index finger presses 6.`);
  });
});

describe("Letter dictation", () => {
  it("says 6 is reached from J when the right index finger presses it", () => {
    show(<Dictation {...round("right")} />);
    type("5");
    expect(said()).toBe(`Not quite. You typed 5. The letter was 6. ${FROM_J}`);
  });

  it("says 6 is reached from F when the left index finger presses it", () => {
    show(<Dictation {...round("left")} />);
    type("5");
    expect(said()).toBe(`Not quite. You typed 5. The letter was 6. ${FROM_F}`);
  });
});

describe("Place the letter", () => {
  /** Clicks the key of the blank keyboard with this code. */
  function click(code: string): void {
    const key = host.querySelector<HTMLElement>(`[data-code='${code}']`);
    if (!key) throw new Error(`The picture has no ${code} key.`);
    act(() => key.click());
  }

  it("says 6 is reached from J when the right index finger presses it", () => {
    show(<PlaceLetter {...round("right")} />);
    click("Digit5");
    expect(said()).toBe(`Not quite. That is the 5 key. 6 is the lit key. ${FROM_J}`);
  });

  it("says 6 is reached from F when the left index finger presses it", () => {
    show(<PlaceLetter {...round("left")} />);
    click("Digit5");
    expect(said()).toBe(`Not quite. That is the 5 key. 6 is the lit key. ${FROM_F}`);
  });
});

describe("the result of a round", () => {
  const exercise = getExercise("find");
  if (!exercise) throw new Error("There is no Find the key exercise.");
  // One question, about 6, answered wrong.
  const result: RoundResult = {
    score: { total: 1, correct: 0, percent: 0, avgMs: null, missed: ["6"], slowest: [] },
    unreached: [],
    durationMs: 4000,
    at: 1,
  };

  function showResult(six: "left" | "right"): string {
    show(
      <Result
        exercise={exercise!}
        look={{ layout: qwerty, shape: "ansi", legends: "pc", six }}
        result={result}
        previousBest={undefined}
        isBest={false}
        onAgain={() => {}}
        onPractise={() => {}}
      />,
    );
    return host.textContent ?? "";
  }

  it("explains a missed 6 from J for the right index finger", () => {
    expect(showResult("right")).toContain(`${FROM_J} The right index finger presses 6.`);
  });

  it("explains a missed 6 from F for the left index finger, in both sentences", () => {
    const text = showResult("left");
    expect(text).toContain(`${FROM_F} The left index finger presses 6.`);
    expect(text).not.toContain("from J");
  });
});
