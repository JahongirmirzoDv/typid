// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useUi } from "@/store/ui";
import { KeyQuiz, QuizSummary, type FirstTry, type Question } from "./KeyQuiz";
import { keyDown, learner, notices, openStage, type Stage } from "./testing";

const SLOW_F = "Yes, that is F. It took over 3 seconds, so it does not count towards the Place light.";

let stage: Stage;
beforeEach(() => {
  // The quiz reads the clock and waits on timers; both are driven by hand here.
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  stage = openStage();
});
afterEach(() => {
  stage.close();
  vi.useRealTimers();
});

function quiz(questions: Question[]) {
  const who = learner("home-fj");
  const onFinish = vi.fn<(first: FirstTry[]) => void>();
  stage.show(<KeyQuiz ctx={who.ctx} questions={questions} repeatMisses={false} onFinish={onFinish} />);
  return { ...who, onFinish };
}

/** Lets `ms` milliseconds go by. */
function wait(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

/** The learner moves the mouse. */
function moveMouse() {
  act(() => {
    window.dispatchEvent(new Event("pointermove", { bubbles: true }));
  });
}

function clickKey(code: string) {
  const key = stage.host.querySelector<HTMLButtonElement>(`button[data-code="${code}"]`);
  if (!key) throw new Error(`The blank keyboard has no ${code} to click.`);
  act(() => key.click());
}

function clickFinger(name: string) {
  const finger = stage.host.querySelector<HTMLButtonElement>(`[role='group'][aria-label='Hands'] button[aria-label='${name}']`);
  if (!finger) throw new Error(`The hands have no ${name} to click.`);
  act(() => finger.click());
}

const PLACE_F: Question = { kind: "place", key: "f" };
const PLACE_J: Question = { kind: "place", key: "j" };

describe("the clock of the first question", () => {
  it("starts at the learner's first move, not while the instruction is being read", () => {
    const { events } = quiz([PLACE_F]);
    // Five seconds reading the step, hands still. Then the mouse moves, and F is clicked 1.2 seconds later.
    wait(5000);
    moveMouse();
    wait(1200);
    clickKey("KeyF");

    expect(events).toEqual([{ kind: "place", key: "f", correct: true, ms: 1200 }]);
    expect(notices(stage)).toEqual(["Yes, that is F."]);
  });

  it("starts at the first key press for a learner without a mouse", () => {
    const { events } = quiz([PLACE_F]);
    wait(4000);
    // An arrow key steps onto the keyboard picture.
    keyDown(window, { code: "ArrowRight", key: "ArrowRight" });
    wait(900);
    clickKey("KeyF");
    expect(events).toEqual([{ kind: "place", key: "f", correct: true, ms: 900 }]);
  });

  it("is not started by a key that is only being held down", () => {
    const { events } = quiz([PLACE_F]);
    // Enter, still held from the step before, repeats. That is not a move towards the answer.
    keyDown(window, { code: "Enter", key: "Enter", repeat: true });
    wait(4000);
    moveMouse();
    wait(500);
    clickKey("KeyF");
    expect(events).toEqual([{ kind: "place", key: "f", correct: true, ms: 500 }]);
  });

  it("still runs once it has started, so a slow find is a slow find", () => {
    const { events } = quiz([PLACE_F]);
    moveMouse();
    wait(1000);
    moveMouse();
    wait(2300);
    clickKey("KeyF");
    // From the first move: 1000 + 2300.
    expect(events).toEqual([{ kind: "place", key: "f", correct: true, ms: 3300 }]);
  });
});

describe("the clock of every later question", () => {
  it("starts when the question appears", () => {
    const { events } = quiz([PLACE_F, PLACE_J]);
    moveMouse();
    wait(400);
    clickKey("KeyF");
    // The answer stays up for 550 ms, then J is asked.
    wait(550);
    expect(notices(stage)).toEqual([]);

    // No mouse move is needed to start this one: the learner is already answering.
    wait(3500);
    clickKey("KeyJ");
    expect(events[1]).toEqual({ kind: "place", key: "j", correct: true, ms: 3500 });
  });
});

describe("a right answer that was too slow to count", () => {
  it("says that it does not count towards the Place light", () => {
    quiz([PLACE_F]);
    moveMouse();
    wait(3300);
    clickKey("KeyF");
    expect(notices(stage)).toEqual([SLOW_F]);
  });

  it("is slow from exactly 3 seconds, the engine's own limit", () => {
    quiz([PLACE_F]);
    moveMouse();
    wait(3000);
    clickKey("KeyF");
    expect(notices(stage)).toEqual([SLOW_F]);
  });

  it("says only yes just under 3 seconds", () => {
    quiz([PLACE_F]);
    moveMouse();
    wait(2999);
    clickKey("KeyF");
    expect(notices(stage)).toEqual(["Yes, that is F."]);
  });

  it("stays on screen long enough to read", () => {
    const { onFinish } = quiz([PLACE_F, PLACE_J]);
    moveMouse();
    wait(3300);
    clickKey("KeyF");
    // A quick right answer is gone after 550 ms; this one is still there after 2.5 seconds.
    wait(2500);
    expect(notices(stage)).toEqual([SLOW_F]);
    wait(600);
    expect(notices(stage)).toEqual([]);
    expect(onFinish).not.toHaveBeenCalled();
  });

  it("is still a right first answer", () => {
    const { onFinish } = quiz([PLACE_F]);
    moveMouse();
    wait(3300);
    clickKey("KeyF");
    wait(4000);
    expect(onFinish).toHaveBeenCalledWith([{ kind: "place", key: "f", correct: true, ms: 3300 }]);
  });

  it("is not said of a wrong answer, however slow", () => {
    quiz([PLACE_F]);
    moveMouse();
    wait(5000);
    clickKey("KeyG");
    expect(notices(stage)).toEqual(["Not quite. F is here."]);
  });

  it("is not said of a finger question, which has no time limit", () => {
    const { events } = quiz([{ kind: "finger", key: "f" }]);
    moveMouse();
    wait(5000);
    clickFinger("left index finger");
    expect(events).toEqual([{ kind: "finger", key: "f", correct: true }]);
    expect(notices(stage)).toEqual(["Yes, that finger."]);
  });
});

describe("the summary of a round of keys", () => {
  const found = (key: string, ms: number, correct = true): FirstTry => ({ kind: "place", key, correct, ms });

  it("says nothing more when every key was found quickly", () => {
    stage.show(<QuizSummary first={[found("f", 900), found("j", 2999)]} what="keys" />);
    expect(stage.text()).toBe("2/2Every key found first time.");
  });

  it("says which share of the right answers were too slow for the Place light, and what to do", () => {
    stage.show(<QuizSummary first={[found("f", 3300), found("j", 900), found("d", 4100), found("k", 800)]} what="keys" />);
    expect(stage.text()).toContain("4/4");
    expect(stage.text()).toContain("Every key found first time.");
    expect(stage.text()).toContain(
      "2 keys took over 3 seconds, so they do not count towards the Place light. Find each key in under 3 seconds.",
    );
  });

  it("speaks of one key as one key", () => {
    stage.show(<QuizSummary first={[found("f", 3000), found("j", 900)]} what="keys" />);
    expect(stage.text()).toContain("One key took over 3 seconds, so it does not count towards the Place light. Find each key in under 3 seconds.");
  });

  it("does not count a missed key as a slow one, or a finger answer at all", () => {
    stage.show(<QuizSummary first={[found("f", 5000, false), found("j", 900)]} what="keys" />);
    expect(stage.text()).not.toContain("3 seconds");
    const fingers: FirstTry[] = [{ kind: "finger", key: "f", correct: true, ms: 9000 }];
    stage.show(<QuizSummary first={fingers} what="fingers" />);
    expect(stage.text()).not.toContain("3 seconds");
  });
});

describe("while the quiz is on", () => {
  it("says that hands are busy, because answers are timed, and that they are free again when it is left", () => {
    expect(useUi.getState().handsOn).toBe(false);
    quiz([PLACE_F]);
    expect(useUi.getState().handsOn).toBe(true);
    stage.show(null);
    expect(useUi.getState().handsOn).toBe(false);
  });
});
