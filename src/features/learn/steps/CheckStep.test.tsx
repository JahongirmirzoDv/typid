// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CheckStep as CheckStepDef } from "@/content/curriculum/types";
import type { Token } from "@/engine/types";
import { CheckStep } from "./CheckStep";
import type { StepOutcome } from "./shared";
import { learner, notices, openStage, typeKey, typingField, type Stage } from "./testing";

const SYMBOL_REMINDER = "Use the left Shift for this one: Shift is held by the hand that is not pressing the key.";

function words(text: string): Token[] {
  const parts = text.split(" ");
  return parts.map((word, i) => ({ text: word, sep: i === parts.length - 1 ? "" : " " }));
}

/** The key check of a unit, with only its typing part and this text to type. */
function typingCheck(unitId: string, text: string) {
  const who = learner(unitId);
  const real = who.ctx.unit.steps.find((s): s is CheckStepDef => s.kind === "check");
  if (!real) throw new Error(`${unitId} has no key check`);
  const step: CheckStepDef = { ...real, keys: [], tokens: words(text) };
  const onDone = vi.fn<(outcome: StepOutcome) => void>();
  return { ...who, step, onDone };
}

const CODES: Record<string, string> = { f: "KeyF", j: "KeyJ", " ": "Space", "?": "Slash", ":": "Semicolon" };

let stage: Stage;
beforeEach(() => {
  stage = openStage();
});
afterEach(() => stage.close());

describe("the typing part of the key check", () => {
  /** Types the text with a touch typist's keys; `shift` says which Shift is held for ? and :. */
  function typeAll(text: string, shift: "left" | "right") {
    const field = typingField(stage);
    for (const ch of text) typeKey(field, ch, CODES[ch], ch === "?" || ch === ":" ? shift : undefined);
  }

  it("reminds about a symbol typed with the Shift of the same hand", () => {
    const { ctx, step, onDone } = typingCheck("caps-question-colon", "ff? ffff ffff ffff");
    stage.show(<CheckStep step={step} ctx={ctx} onDone={onDone} />);
    const field = typingField(stage);
    typeKey(field, "f", "KeyF");
    typeKey(field, "f", "KeyF");
    expect(notices(stage)).toEqual([]);
    // ? is on the right hand: the left Shift is the one to hold.
    typeKey(field, "?", "Slash", "right");
    expect(notices(stage)).toEqual([SYMBOL_REMINDER]);
  });

  it("counts the wrong Shift as a slip in the check's score", () => {
    const { ctx, step, onDone } = typingCheck("caps-question-colon", "ff? ffff ffff ffff");
    stage.show(<CheckStep step={step} ctx={ctx} onDone={onDone} />);
    typeAll("ff? ffff ffff ffff", "right");

    // 15 characters and 3 spaces are 18 keys; every one printed right, one with the wrong Shift: 17 of 18.
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone.mock.calls[0][0].result).toMatchObject({ kind: "check", correct: 17, total: 18, passed: true });
    // 17 / 18 = 94.4%, shown as 94%.
    expect(stage.text()).toContain("Key check passed");
    expect(stage.text()).toContain("Typing with no hints: 94% accurate.");
    expect(stage.text()).toContain("The wrong Shift key was held once. It counts as a slip");
  });

  it("does not pass typing that only reaches 90% with the wrong Shift", () => {
    const { ctx, step, onDone } = typingCheck("caps-question-colon", "f? f: f?");
    stage.show(<CheckStep step={step} ctx={ctx} onDone={onDone} />);
    typeAll("f? f: f?", "right");

    // 6 characters and 2 spaces are 8 keys, 3 of them with the wrong Shift: 5 of 8 = 62.5%.
    // Typing that did not pass is rounded down, so it is shown as 62%.
    expect(onDone).not.toHaveBeenCalled();
    expect(stage.text()).toContain("Typing accuracy: 62%. The check needs 90%.");
    expect(stage.text()).toContain("The wrong Shift key was held 3 times. Each one counts as a slip");
    expect(stage.text()).toContain("Type it again");
  });

  it("never shows typing that did not pass as the figure it needed", () => {
    const text = "f? f: f? fffff fffff fffff ff";
    const { ctx, step, onDone } = typingCheck("caps-question-colon", text);
    stage.show(<CheckStep step={step} ctx={ctx} onDone={onDone} />);
    typeAll(text, "right");

    // 23 characters and 6 spaces are 29 keys, 3 of them with the wrong Shift: 26 of 29 = 89.66%.
    // 26 * 100 = 2600 is less than 90 * 29 = 2610, so it does not pass. It is shown as 89%, not rounded up to 90%.
    expect(onDone).not.toHaveBeenCalled();
    expect(stage.text()).toContain("Typing accuracy: 89%. The check needs 90%.");
    expect(stage.text()).not.toContain("Typing accuracy: 90%");

    // Carrying on shows the same figure on the result.
    const carryOn = [...stage.host.querySelectorAll("button")].find((b) => b.textContent === "Carry on");
    act(() => carryOn?.click());
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone.mock.calls[0][0].result).toMatchObject({ correct: 26, total: 29, passed: false });
    expect(stage.text()).toContain("Not passed yet");
    expect(stage.text()).toContain("Typing with no hints: 89% accurate (needs 90%).");
    expect(stage.text()).not.toContain("90% accurate");
  });

  /**
   * Types the text, pressing J where the first `wrong` letters of its first word want F.
   * The space that sends a word with a mistake in it counts as wrong too: `wrong` + 1 keys in all.
   */
  function typeWithWrongKeys(text: string, wrong: number) {
    const field = typingField(stage);
    [...text].forEach((ch, i) => (i < wrong ? typeKey(field, "j", "KeyJ") : typeKey(field, ch, CODES[ch])));
  }

  it("rounds down for plain wrong keys too", () => {
    const text = "fffff fffff fffff fffff fffff";
    const { ctx, step, onDone } = typingCheck("home-fj", text);
    stage.show(<CheckStep step={step} ctx={ctx} onDone={onDone} />);
    // 25 characters and 4 spaces are 29 keys. Two wrong letters and their word's space: 26 of 29 = 89.66%, shown as 89%.
    typeWithWrongKeys(text, 2);
    expect(onDone).not.toHaveBeenCalled();
    expect(stage.text()).toContain("Typing accuracy: 89%. The check needs 90%.");
  });

  it("still rounds typing that passed to the nearest whole number", () => {
    const text = "ffff ffff ffff ffff ffff ffff fff";
    const { ctx, step, onDone } = typingCheck("home-fj", text);
    stage.show(<CheckStep step={step} ctx={ctx} onDone={onDone} />);
    // 27 characters and 6 spaces are 33 keys. One wrong letter and its word's space: 31 of 33 = 93.94%, shown as 94%.
    typeWithWrongKeys(text, 1);
    expect(onDone.mock.calls[0][0].result).toMatchObject({ correct: 31, total: 33, passed: true });
    expect(stage.text()).toContain("Typing with no hints: 94% accurate.");
  });

  it("passes at exactly 90% and says so", () => {
    const text = "ffff ffff ffff ffff ffff fffff";
    const { ctx, step, onDone } = typingCheck("home-fj", text);
    stage.show(<CheckStep step={step} ctx={ctx} onDone={onDone} />);
    // 25 characters and 5 spaces are 30 keys. Two wrong letters and their word's space: 27 of 30 is exactly 90%.
    typeWithWrongKeys(text, 2);
    expect(onDone.mock.calls[0][0].result).toMatchObject({ correct: 27, total: 30, passed: true });
    expect(stage.text()).toContain("Key check passed");
    expect(stage.text()).toContain("Typing with no hints: 90% accurate.");
  });

  it("passes cleanly with the Shift of the other hand", () => {
    const { ctx, step, onDone } = typingCheck("caps-question-colon", "f? f: f?");
    stage.show(<CheckStep step={step} ctx={ctx} onDone={onDone} />);
    typeAll("f? f: f?", "left");

    expect(notices(stage)).toEqual([]);
    expect(onDone.mock.calls[0][0].result).toMatchObject({ correct: 8, total: 8, passed: true });
    expect(stage.text()).toContain("Typing with no hints: 100% accurate.");
    expect(stage.text()).not.toContain("Shift");
  });

  it("never asks for Shift on the number pad, whose + and * need none", () => {
    const { ctx, step, onDone } = typingCheck("numpad-789-operators", "7+8*9");
    stage.show(<CheckStep step={step} ctx={ctx} onDone={onDone} />);
    const field = typingField(stage);
    typeKey(field, "7", "Numpad7");
    typeKey(field, "+", "NumpadAdd");
    typeKey(field, "8", "Numpad8");
    typeKey(field, "*", "NumpadMultiply");
    typeKey(field, "9", "Numpad9");

    expect(notices(stage)).toEqual([]);
    expect(onDone.mock.calls[0][0].result).toMatchObject({ correct: 5, total: 5, passed: true });
    expect(stage.text()).toContain("Typing with no hints: 100% accurate.");
    expect(stage.text()).not.toContain("Shift");
  });
});
