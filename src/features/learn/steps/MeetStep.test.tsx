// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MeetStep as MeetStepDef } from "@/content/curriculum/types";
import { qwerty, qwertyUk } from "@/content/layouts";
import { MeetStep } from "./MeetStep";
import { instructionOf, type StepOutcome } from "./shared";
import { keyDown, keyUp, learner, litKeys, notices, openStage, press, type Stage } from "./testing";

const REMINDER = "Use the left Shift for this one: Shift is held by the hand that is not pressing the key.";
const SLASH = { code: "Slash", key: "?" };

/** The card that introduces one key of a unit. */
function meet(unitId: string, key: string, layout = qwerty) {
  const who = learner(unitId, {}, layout);
  const step = who.ctx.unit.steps.find((s): s is MeetStepDef => s.kind === "meet" && s.key === key);
  if (!step) throw new Error(`${unitId} has no card for ${key}`);
  const onDone = vi.fn<(outcome: StepOutcome) => void>();
  return { ...who, step, onDone };
}

let stage: Stage;
beforeEach(() => {
  stage = openStage();
});
afterEach(() => stage.close());

/** How many presses the card has counted, read from its row of dots. */
function counted(): string {
  return stage.host.querySelector("[role='img'][aria-label$='presses done']")?.getAttribute("aria-label") ?? "";
}

describe("meeting a key that needs Shift", () => {
  it("counts a press made with the Shift of the other hand", () => {
    const { ctx, step, onDone } = meet("caps-question-colon", "?");
    stage.show(<MeetStep step={step} ctx={ctx} onDone={onDone} />);
    expect(counted()).toBe(`0 of ${step.presses} presses done`);

    // ? is on the right hand, so the left Shift holds it.
    press(window, SLASH, "left");
    expect(counted()).toBe(`1 of ${step.presses} presses done`);
    expect(notices(stage)).toEqual([]);
  });

  it("does not count a press made with the Shift of the same hand, and says which Shift to use", () => {
    const { ctx, step, onDone } = meet("caps-question-colon", "?");
    stage.show(<MeetStep step={step} ctx={ctx} onDone={onDone} />);

    press(window, SLASH, "right");
    expect(counted()).toBe(`0 of ${step.presses} presses done`);
    expect(notices(stage)).toEqual([REMINDER]);
    // The Shift key that was held is the one marked wrong on the picture.
    expect(stage.host.querySelector("[data-code='ShiftRight'] [data-flash='wrong']")).not.toBeNull();

    // The next press, with the left Shift, counts and takes the reminder away.
    press(window, SLASH, "left");
    expect(counted()).toBe(`1 of ${step.presses} presses done`);
    expect(notices(stage)).toEqual([]);
  });

  it("is not finished by presses with the wrong Shift, however many", () => {
    const { ctx, step, onDone } = meet("caps-question-colon", "?");
    stage.show(<MeetStep step={step} ctx={ctx} onDone={onDone} />);

    for (let i = 0; i < step.presses + 2; i++) press(window, SLASH, "right");
    expect(onDone).not.toHaveBeenCalled();

    for (let i = 0; i < step.presses; i++) press(window, SLASH, "left");
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("goes by the Shift key still held when both were down", () => {
    const { ctx, step, onDone } = meet("caps-question-colon", "?");
    stage.show(<MeetStep step={step} ctx={ctx} onDone={onDone} />);

    // Right Shift down, left Shift down, right Shift up: only the left one is held for the press.
    keyDown(window, { code: "ShiftRight", key: "Shift", shiftKey: true });
    keyDown(window, { code: "ShiftLeft", key: "Shift", shiftKey: true });
    keyUp(window, { code: "ShiftRight", key: "Shift", shiftKey: true });
    keyDown(window, { ...SLASH, shiftKey: true });
    expect(counted()).toBe(`1 of ${step.presses} presses done`);
    keyUp(window, { ...SLASH, shiftKey: true });

    // Right Shift down again, left Shift up: now only the right one is held, and the press does not count.
    keyDown(window, { code: "ShiftRight", key: "Shift", shiftKey: true });
    keyUp(window, { code: "ShiftLeft", key: "Shift", shiftKey: true });
    keyDown(window, { ...SLASH, shiftKey: true });
    expect(counted()).toBe(`1 of ${step.presses} presses done`);
    expect(notices(stage)).toEqual([REMINDER]);
  });

  it("does not count a key that is only being held down, with either Shift", () => {
    const { ctx, step, onDone } = meet("caps-question-colon", "?");
    stage.show(<MeetStep step={step} ctx={ctx} onDone={onDone} />);

    keyDown(window, { code: "ShiftLeft", key: "Shift", shiftKey: true });
    keyDown(window, { ...SLASH, shiftKey: true });
    for (let i = 0; i < 4; i++) keyDown(window, { ...SLASH, shiftKey: true, repeat: true });
    expect(counted()).toBe(`1 of ${step.presses} presses done`);
  });

  it("counts the character when the page cannot tell which Shift made it", () => {
    const { ctx, step, onDone } = meet("caps-question-colon", "?");
    stage.show(<MeetStep step={step} ctx={ctx} onDone={onDone} />);

    // An on-screen keyboard sends the character with no key code and no Shift.
    keyDown(window, { code: "", key: "?" });
    expect(counted()).toBe(`1 of ${step.presses} presses done`);
    expect(notices(stage)).toEqual([]);
  });
});

describe("meeting a key that needs no Shift", () => {
  it("counts every press, as before", () => {
    const { ctx, step, onDone } = meet("home-fj", "f");
    stage.show(<MeetStep step={step} ctx={ctx} onDone={onDone} />);

    press(window, { code: "KeyF", key: "f" });
    expect(counted()).toBe(`1 of ${step.presses} presses done`);
    expect(notices(stage)).toEqual([]);
  });

  it("leaves how to reach the key to the step's instruction, which already stands above the card", () => {
    const { ctx, step, onDone } = meet("top-ei", "e");
    stage.show(<MeetStep step={step} ctx={ctx} onDone={onDone} />);
    expect(instructionOf(step, ctx)).toBe("E — left middle finger. Reach up from D, then come back to D.");
    expect(stage.text()).not.toContain("left middle finger");
  });
});

describe("a keyboard that is not the one of the settings", () => {
  it("is told what the right key typed, and not that it was another key", () => {
    // UK keys in the settings, a US keyboard on the desk: Shift with ' types ".
    const { ctx, step, onDone } = meet("symbols-at-hash-dollar", "@", qwertyUk);
    stage.show(<MeetStep step={step} ctx={ctx} onDone={onDone} />);
    expect(litKeys(stage).sort()).toEqual(["Quote", "ShiftLeft"]);

    press(window, { code: "Quote", key: '"' }, "left");
    expect(notices(stage)).toEqual(['That key typed " on your computer. Look for @.']);
    expect(counted()).toBe(`0 of ${step.presses} presses done`);
    // Without Shift it is the right key all the same, and only Shift is missing.
    press(window, { code: "Quote", key: "'" });
    expect(notices(stage)).toEqual(["That was '. Look for @."]);

    press(window, { code: "Digit2", key: "@" }, "right");
    expect(counted()).toBe(`1 of ${step.presses} presses done`);
  });
});

describe("meeting ^ when the left index finger presses 6", () => {
  const CARET = { code: "Digit6", key: "^" };
  const UNIT = "symbols-percent-caret-ampersand-star";

  /** The card for ^, for a learner with "Finger for 6" set to `sixFinger`. */
  function meetCaret(sixFinger: "left" | "right") {
    const { ctx, step, onDone } = meet(UNIT, "^");
    return { ctx: { ...ctx, sixFinger }, step, onDone };
  }

  it("asks for the left Shift by default", () => {
    const { ctx, step, onDone } = meetCaret("right");
    stage.show(<MeetStep step={step} ctx={ctx} onDone={onDone} />);
    expect(litKeys(stage).sort()).toEqual(["Digit6", "ShiftLeft"]);
    expect(instructionOf(step, ctx)).toContain("hold the left Shift key with your left pinky");

    press(window, CARET, "left");
    expect(counted()).toBe(`1 of ${step.presses} presses done`);
  });

  it("lights the right Shift, names the left index finger, and counts the press made that way", () => {
    const { ctx, step, onDone } = meetCaret("left");
    stage.show(<MeetStep step={step} ctx={ctx} onDone={onDone} />);
    // One key for each hand: 6 for the left index finger, Shift for the right pinky.
    expect(litKeys(stage).sort()).toEqual(["Digit6", "ShiftRight"]);
    expect(instructionOf(step, ctx)).toBe(
      "^ — hold the right Shift key with your right pinky, then press the 6 key with your left index finger (two rows up and two keys right from F).",
    );
    expect(stage.text()).not.toContain("left Shift");

    press(window, CARET, "right");
    expect(counted()).toBe(`1 of ${step.presses} presses done`);
    expect(notices(stage)).toEqual([]);
  });

  it("does not count ^ made with the left Shift for that learner, and says to use the right one", () => {
    const { ctx, step, onDone } = meetCaret("left");
    stage.show(<MeetStep step={step} ctx={ctx} onDone={onDone} />);

    press(window, CARET, "left");
    expect(counted()).toBe(`0 of ${step.presses} presses done`);
    expect(notices(stage)).toEqual(["Use the right Shift for this one: Shift is held by the hand that is not pressing the key."]);
  });
});
