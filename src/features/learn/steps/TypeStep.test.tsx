// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TypeStep as TypeStepDef } from "@/content/curriculum/types";
import type { Token } from "@/engine/types";
import type { FinishedRun } from "@/features/typing";
import { RunSummary, TypeStep, TypingRun, type ShiftSlips } from "./TypeStep";
import { backspace, learner, litKeys, notices, openStage, stepTitled, typeKey, typingField, type Stage } from "./testing";

const LETTER = "Use the left Shift for this one: Shift is held by the hand that is not typing the letter.";
const KEY = "Use the left Shift for this one: Shift is held by the hand that is not pressing the key.";

function words(text: string): Token[] {
  const parts = text.split(" ");
  return parts.map((word, i) => ({ text: word, sep: i === parts.length - 1 ? "" : " " }));
}

/** A finished run with these keystroke counts; the summary reads nothing else. */
function finished(correct: number, incorrect: number): FinishedRun {
  const accuracy = (correct / (correct + incorrect)) * 100;
  return { stats: { keystrokes: { correct, incorrect }, accuracy, wpm: 20 }, failed: false } as unknown as FinishedRun;
}

let stage: Stage;
beforeEach(() => {
  stage = openStage();
});
afterEach(() => stage.close());

describe("the keyboard picture under the text", () => {
  it("lights the key the text wants again after Backspace", () => {
    const { ctx } = learner("home-dk");
    stage.show(<TypingRun ctx={ctx} id="press-d" tokens={words("d d d")} onError="stopLetter" lines={3} mode="full" onFinish={() => {}} />);
    const field = typingField(stage);
    expect(litKeys(stage)).toEqual(["KeyD"]);

    typeKey(field, "d", "KeyD");
    expect(litKeys(stage)).toEqual(["Space"]);

    // The d is taken away again, so d is the key to press, not Space.
    backspace(field);
    expect(litKeys(stage)).toEqual(["KeyD"]);
  });
});

describe("what a press says about the key's hint level", () => {
  it("leaves the level alone in a run that sets its own hints", () => {
    const { ctx, events } = learner("home-dk");
    stage.show(<TypingRun ctx={ctx} id="reach" tokens={words("dd")} onError="stopLetter" lines={3} mode="full" onFinish={() => {}} />);
    typeKey(typingField(stage), "d", "KeyD");
    expect(events).toEqual([{ kind: "press", key: "d", correct: true, hinted: true, fade: false }]);
  });

  it("moves the level in a run whose hints follow the learner", () => {
    const { ctx, events } = learner("home-dk");
    stage.show(<TypingRun ctx={ctx} id="auto" tokens={words("dd")} onError="stopLetter" lines={3} mode="full" fade onFinish={() => {}} />);
    typeKey(typingField(stage), "d", "KeyD");
    expect(events).toEqual([{ kind: "press", key: "d", correct: true, hinted: true, fade: true }]);
  });

  it("is decided by the step: fixed hints do not fade, `auto` hints do", () => {
    const fixed = learner("home-fj");
    const reach = stepTitled<TypeStepDef>(fixed.ctx, "Press F");
    expect(reach.hint).toBe("full");
    stage.show(<TypeStep step={reach} ctx={fixed.ctx} onDone={() => {}} />);
    typeKey(typingField(stage), "f", "KeyF");
    expect(fixed.events.map((e) => e.kind === "press" && e.fade)).toEqual([false]);
    stage.close();

    stage = openStage();
    const auto = learner("home-fj");
    const mixed = auto.ctx.unit.steps.find((s): s is TypeStepDef => s.kind === "type" && s.hint === "auto");
    if (!mixed) throw new Error("home-fj has no step with hints that follow the learner");
    stage.show(<TypeStep step={mixed} ctx={auto.ctx} onDone={() => {}} />);
    const first = mixed.tokens[0].text[0];
    typeKey(typingField(stage), first, first === "f" ? "KeyF" : "KeyJ");
    expect(auto.events.map((e) => e.kind === "press" && e.fade)).toEqual([true]);
  });
});

describe("the Shift check while typing", () => {
  it("reminds about a capital letter in the words the Shift lessons use", () => {
    const { ctx } = learner("caps-left-shift");
    stage.show(<TypingRun ctx={ctx} id="caps" tokens={words("Jam")} onError="continue" lines={3} mode="hidden" shiftCheck onFinish={() => {}} />);
    typeKey(typingField(stage), "J", "KeyJ", "right");
    expect(notices(stage)).toEqual([LETTER]);
  });

  it("reminds about a symbol without calling it a letter", () => {
    const { ctx } = learner("caps-question-colon");
    stage.show(<TypingRun ctx={ctx} id="marks" tokens={words("a?")} onError="continue" lines={3} mode="hidden" shiftCheck onFinish={() => {}} />);
    const field = typingField(stage);
    typeKey(field, "a", "KeyA");
    expect(notices(stage)).toEqual([]);
    // ? is on the right hand, so the left Shift is the one to hold. Here the right one is held.
    typeKey(field, "?", "Slash", "right");
    expect(notices(stage)).toEqual([KEY]);
  });

  it("says nothing when the other hand holds Shift, and counts the slips by kind", () => {
    const { ctx } = learner("caps-question-colon");
    const onFinish = vi.fn();
    stage.show(<TypingRun ctx={ctx} id="mix" tokens={words("J?J?")} onError="continue" lines={3} mode="hidden" shiftCheck onFinish={onFinish} />);
    const field = typingField(stage);
    typeKey(field, "J", "KeyJ", "left");
    expect(notices(stage)).toEqual([]);
    typeKey(field, "?", "Slash", "right");
    typeKey(field, "J", "KeyJ", "right");
    typeKey(field, "?", "Slash", "left");
    expect(notices(stage)).toEqual([]);

    // Two slips, one of them a capital letter.
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0][1]).toEqual({ wrongShift: 2, wrongCapitals: 1 });
  });

  it("never asks for Shift on the number pad, whose + and * need none", () => {
    const { ctx } = learner("numpad-789-operators");
    const onFinish = vi.fn();
    stage.show(<TypingRun ctx={ctx} id="pad" tokens={words("7+8*9")} onError="continue" lines={3} mode="hidden" shiftCheck onFinish={onFinish} />);
    const field = typingField(stage);
    typeKey(field, "7", "Numpad7");
    typeKey(field, "+", "NumpadAdd");
    typeKey(field, "8", "Numpad8");
    typeKey(field, "*", "NumpadMultiply");
    typeKey(field, "9", "Numpad9");
    expect(notices(stage)).toEqual([]);
    expect(onFinish.mock.calls[0][1]).toEqual({ wrongShift: 0, wrongCapitals: 0 });
  });
});

describe("the Shift check for ^ follows the finger for 6", () => {
  const UNIT = "symbols-percent-caret-ampersand-star";
  const RIGHT_SHIFT = "Use the right Shift for this one: Shift is held by the hand that is not pressing the key.";

  function typeCarets(sixFinger: "left" | "right") {
    const { ctx } = learner(UNIT);
    const onFinish = vi.fn();
    stage.show(
      <TypingRun
        ctx={{ ...ctx, sixFinger }}
        id={`caret-${sixFinger}`}
        tokens={words("^^")}
        onError="continue"
        lines={3}
        mode="full"
        shiftCheck
        onFinish={onFinish}
      />,
    );
    return { field: typingField(stage), onFinish };
  }

  it("wants the left Shift when the right index finger presses 6", () => {
    const { field, onFinish } = typeCarets("right");
    expect(litKeys(stage).sort()).toEqual(["Digit6", "ShiftLeft"]);
    typeKey(field, "^", "Digit6", "left");
    expect(notices(stage)).toEqual([]);
    typeKey(field, "^", "Digit6", "right");
    expect(notices(stage)).toEqual([KEY]);
    expect(onFinish.mock.calls[0][1]).toEqual({ wrongShift: 1, wrongCapitals: 0 });
  });

  it("wants the right Shift when the left index finger presses 6", () => {
    const { field, onFinish } = typeCarets("left");
    // The picture lights the 6 key and the Shift key of the other hand.
    expect(litKeys(stage).sort()).toEqual(["Digit6", "ShiftRight"]);
    typeKey(field, "^", "Digit6", "right");
    expect(notices(stage)).toEqual([]);
    typeKey(field, "^", "Digit6", "left");
    expect(notices(stage)).toEqual([RIGHT_SHIFT]);
    // One slip: the ^ made with the left Shift, by the hand that also pressed 6.
    expect(onFinish.mock.calls[0][1]).toEqual({ wrongShift: 1, wrongCapitals: 0 });
  });
});

describe("the summary of a finished run", () => {
  const show = (slips: ShiftSlips) => {
    stage.show(<RunSummary run={finished(20, 0)} speed={false} wrongShift={slips.wrongShift} wrongCapitals={slips.wrongCapitals} />);
    return stage.text();
  };

  it("keeps the words the Shift lessons use when every slip was a capital letter", () => {
    expect(show({ wrongShift: 1, wrongCapitals: 1 })).toContain(
      "One capital was typed with the wrong Shift key. It counts as a slip: Shift is held by the hand that is not typing the letter.",
    );
    expect(show({ wrongShift: 3, wrongCapitals: 3 })).toContain(
      "3 capitals were typed with the wrong Shift key. Each one counts as a slip: Shift is held by the hand that is not typing the letter.",
    );
  });

  it("treats a summary that does not say what the slips were as capitals, as before", () => {
    stage.show(<RunSummary run={finished(20, 0)} speed={false} wrongShift={1} />);
    expect(stage.text()).toContain("One capital was typed with the wrong Shift key. It counts as a slip");
  });

  it("does not call a symbol a capital or a letter", () => {
    const one = show({ wrongShift: 1, wrongCapitals: 0 });
    expect(one).toContain("The wrong Shift key was held once. It counts as a slip: Shift is held by the hand that is not pressing the key.");
    expect(one).not.toMatch(/capital|letter/);

    // Two symbols and a capital: still not all capitals.
    const mixed = show({ wrongShift: 3, wrongCapitals: 1 });
    expect(mixed).toContain(
      "The wrong Shift key was held 3 times. Each one counts as a slip: Shift is held by the hand that is not pressing the key.",
    );
    expect(mixed).not.toMatch(/capital|letter/);
  });

  it("counts each slip against the accuracy, whatever was typed", () => {
    // 20 keys, all the right characters, 2 with the wrong Shift: 18 of 20 = 90%.
    expect(show({ wrongShift: 2, wrongCapitals: 0 })).toContain("90%");
  });

  it("rounds the accuracy down, as History does with the same step", () => {
    // 57 right of 59 keys is 96.61%.
    stage.show(<RunSummary run={finished(57, 2)} speed={false} />);
    expect(stage.text()).toContain("96%");
  });

  it("says nothing about Shift when there was no slip", () => {
    expect(show({ wrongShift: 0, wrongCapitals: 0 })).not.toContain("Shift");
  });
});
