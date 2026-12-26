// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { qwerty } from "@/content/layouts";
import type { Token } from "@/engine/types";
import { openStage, typeKey, typingField, type Stage } from "@/features/learn/steps/testing";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { Runner, type Plan, type Run, type RunExtras } from "./Runner";

const LETTER = "Shift is held by the hand that is not typing the letter.";
const KEY = "Shift is held by the hand that is not pressing the key.";

function words(text: string): Token[] {
  const parts = text.split(" ");
  return parts.map((word, i) => ({ text: word, sep: i === parts.length - 1 ? "" : " " }));
}

/** One run of a mode that checks which Shift key is held, with this text to type. */
function shiftRun(text: string): Plan {
  return { built: { session: {} }, parts: [words(text)], stream: null, play: { shiftCheck: true } };
}

let stage: Stage;
let onDone: ReturnType<typeof vi.fn<(run: Run, extras: RunExtras) => void>>;

beforeEach(() => {
  useSettings.setState({ ...DEFAULT_SETTINGS });
  stage = openStage();
  onDone = vi.fn<(run: Run, extras: RunExtras) => void>();
});
afterEach(() => stage.close());

function show(text: string) {
  stage.show(
    <Runner
      plan={shiftRun(text)}
      modeId="punctuation"
      title="Punctuation"
      layout={qwerty}
      autoFocus
      focusTick={0}
      showWpm={false}
      showAccuracy={false}
      lookSeconds={5}
      onDone={onDone}
      onNew={() => {}}
    />,
  );
  return typingField(stage);
}

/** The reminder under the text; empty when there is none. */
function reminder(): string {
  return stage.host.querySelector("p[role='status']")?.textContent ?? "";
}

/** What the runner handed back about Shift when the run ended. */
function extras(): RunExtras {
  expect(onDone).toHaveBeenCalledTimes(1);
  return onDone.mock.calls[0][1];
}

describe("the Shift reminder in a practice run", () => {
  it("speaks of the letter for a capital typed with the Shift of the same hand", () => {
    const field = show("Jo");
    // J is on the right hand, so the left Shift is the one to hold.
    typeKey(field, "J", "KeyJ", "right");
    expect(reminder()).toBe(`Use the left Shift for this one: ${LETTER}`);
    typeKey(field, "o", "KeyO");
    expect(extras()).toMatchObject({ wrongShift: 1, wrongCapitals: 1 });
  });

  it("speaks of the key, not of a letter, for a symbol", () => {
    const field = show("a?");
    typeKey(field, "a", "KeyA");
    expect(reminder()).toBe("");
    // ? is on the right hand too. Here the right Shift is held.
    typeKey(field, "?", "Slash", "right");
    expect(reminder()).toBe(`Use the left Shift for this one: ${KEY}`);
    expect(reminder()).not.toContain("letter");
    expect(extras()).toMatchObject({ wrongShift: 1, wrongCapitals: 0 });
  });

  it("takes the reminder away at the next character typed with the other hand's Shift", () => {
    const field = show("J?J");
    typeKey(field, "J", "KeyJ", "right");
    expect(reminder()).toContain("Use the left Shift");
    typeKey(field, "?", "Slash", "left");
    expect(reminder()).toBe("");
    typeKey(field, "J", "KeyJ", "left");
    // One slip in three shifted characters, and it was a capital.
    expect(extras()).toMatchObject({ wrongShift: 1, wrongCapitals: 1 });
  });
});

describe("the Shift check for ^ follows the finger for 6", () => {
  it("wants the left Shift when the right index finger presses 6", () => {
    const field = show("^^");
    typeKey(field, "^", "Digit6", "left");
    expect(reminder()).toBe("");
    typeKey(field, "^", "Digit6", "right");
    expect(reminder()).toBe(`Use the left Shift for this one: ${KEY}`);
    expect(extras()).toMatchObject({ wrongShift: 1, wrongCapitals: 0 });
  });

  it("wants the right Shift when the left index finger presses 6", () => {
    useSettings.setState({ sixFinger: "left" });
    const field = show("^^");
    // The left hand is on 6, so the right hand holds Shift: this press is right.
    typeKey(field, "^", "Digit6", "right");
    expect(reminder()).toBe("");
    typeKey(field, "^", "Digit6", "left");
    expect(reminder()).toBe(`Use the right Shift for this one: ${KEY}`);
    expect(extras()).toMatchObject({ wrongShift: 1, wrongCapitals: 0 });
  });

  it("leaves every other key alone for that learner", () => {
    useSettings.setState({ sixFinger: "left" });
    const field = show("&J");
    // & is above 7 and J is a letter, both on the right hand: the left Shift, as for everyone.
    typeKey(field, "&", "Digit7", "left");
    typeKey(field, "J", "KeyJ", "left");
    expect(reminder()).toBe("");
    expect(extras()).toMatchObject({ wrongShift: 0, wrongCapitals: 0 });
  });
});
