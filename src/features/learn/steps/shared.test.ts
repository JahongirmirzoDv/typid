import { describe, expect, it } from "vitest";
import { buildUnit } from "@/content/curriculum/build";
import type { MeetStep, Step, TypeStep } from "@/content/curriculum/types";
import { neighbour } from "@/content/keyboard";
import { HOME_CODE_BY_FINGER, SIX_KEY_ALTERNATE_FINGER } from "@/content/keys";
import { qwerty } from "@/content/layouts";
import { instructionOf, isOtherShift, storedAs, targetOf, type StepContext } from "./shared";

type Ctx = Pick<StepContext, "layout" | "sixFinger" | "unit">;

const numbers = buildUnit("numbers-56");
const numpad = buildUnit("numpad-456-enter");
const home = buildUnit("home-fj");

function ctx(unit: Ctx["unit"], sixFinger: Ctx["sixFinger"] = "right"): Ctx {
  return { layout: qwerty, sixFinger, unit };
}

function stepTitled<S extends Step>(unit: Ctx["unit"], title: string): S {
  return unit.steps.find((s) => s.title === title) as S;
}

describe("where a key's knowledge is saved", () => {
  it("saves a character under itself", () => {
    expect(targetOf(ctx(home), "f")?.stored).toBe("f");
    expect(targetOf(ctx(numbers), "4")?.stored).toBe("4");
    expect(storedAs(ctx(numbers), "4")).toBe("4");
  });

  it("saves a special key under its code", () => {
    expect(targetOf(ctx(home), "ShiftLeft")?.stored).toBe("ShiftLeft");
  });

  it("saves a number-pad key under its own code, apart from the number row's key", () => {
    const four = targetOf(ctx(numpad), "4");
    expect(four?.board).toBe("numpad");
    expect(four?.stored).toBe("Numpad4");
    // The right index finger rests on the pad's 4; the number row's 4 belongs to the left index finger.
    expect(four?.finger).toBe("right-index");
    expect(targetOf(ctx(numbers), "4")?.finger).toBe("left-index");

    expect(storedAs(ctx(numpad), "5")).toBe("Numpad5");
    expect(storedAs(ctx(numpad), "\n")).toBe("NumpadEnter");
    // Space is not on the pad: it stays the space bar.
    expect(storedAs(ctx(numpad), " ")).toBe(" ");
  });

  it("keeps the name it was given for a key the layout does not have", () => {
    expect(storedAs(ctx(home), "é")).toBe("é");
  });
});

describe("6 with the left index finger", () => {
  const SIX_RIGHT = "6 — right index finger. Reach two rows up and left from J, then come back to J.";
  const SIX_LEFT = "6 — left index finger. Reach two rows up and two keys right from F, then come back to F.";

  it("is two rows up and two keys right from that finger's home key", () => {
    // From F: up to R, up to 4, right to 5, right to 6.
    const homeCode = HOME_CODE_BY_FINGER[SIX_KEY_ALTERNATE_FINGER] as string;
    expect(homeCode).toBe("KeyF");
    const up2 = neighbour(neighbour(homeCode, "up") as string, "up") as string;
    expect(neighbour(neighbour(up2, "right") as string, "right")).toBe("Digit6");
  });

  it("teaches the reach from J by default", () => {
    const six = targetOf(ctx(numbers), "6");
    expect(six?.finger).toBe("right-index");
    expect(six?.instruction).toBe(SIX_RIGHT);
    expect(six?.reach).toBe("two rows up and left from J");
  });

  it("teaches the reach from F when the learner presses 6 with the left index finger", () => {
    const six = targetOf(ctx(numbers, "left"), "6");
    expect(six?.finger).toBe("left-index");
    expect(six?.instruction).toBe(SIX_LEFT);
    expect(six?.reach).toBe("two rows up and two keys right from F");
    // The key named by its code reads the same.
    expect(targetOf(ctx(numbers, "left"), "Digit6")?.instruction).toBe(SIX_LEFT);
    expect(targetOf(ctx(numbers, "left"), "Digit6")?.finger).toBe("left-index");
    // Other keys are as they were.
    expect(targetOf(ctx(numbers, "left"), "5")?.instruction).toBe(
      "5 — left index finger. Reach two rows up and right from F, then come back to F.",
    );
  });

  it("leaves the 6 of the number pad alone", () => {
    expect(targetOf(ctx(numpad, "left"), "6")?.instruction).toBe(targetOf(ctx(numpad), "6")?.instruction);
    expect(targetOf(ctx(numpad, "left"), "6")?.finger).toBe("right-ring");
  });

  it("words the steps that teach 6 for the finger in use", () => {
    const meet = stepTitled<MeetStep>(numbers, "Meet 6");
    const reach = stepTitled<TypeStep>(numbers, "Reach for 6");
    expect(meet.instruction).toBe(SIX_RIGHT);
    expect(instructionOf(meet, ctx(numbers))).toBe(SIX_RIGHT);
    expect(instructionOf(reach, ctx(numbers))).toBe(reach.instruction);

    expect(instructionOf(meet, ctx(numbers, "left"))).toBe(SIX_LEFT);
    expect(instructionOf(reach, ctx(numbers, "left"))).toBe(
      "Type j6j again and again. For 6, your left index finger reaches two rows up and two keys right from F, then comes straight back to F.",
    );
  });

  it("changes no other step", () => {
    for (const step of numbers.steps) {
      if (step.title === "Meet 6" || step.title === "Reach for 6") continue;
      expect(instructionOf(step, ctx(numbers, "left")), step.title).toBe(step.instruction);
    }
    for (const step of numpad.steps) expect(instructionOf(step, ctx(numpad, "left")), step.title).toBe(step.instruction);
  });
});

describe("isOtherShift", () => {
  it("is true when one Shift key is wanted and the other one is pressed", () => {
    expect(isOtherShift("ShiftLeft", "ShiftRight")).toBe(true);
    expect(isOtherShift("ShiftRight", "ShiftLeft")).toBe(true);
  });

  it("is false for the wanted Shift, and when no Shift is wanted", () => {
    expect(isOtherShift("ShiftLeft", "ShiftLeft")).toBe(false);
    expect(isOtherShift("KeyA", "ShiftRight")).toBe(false);
    expect(isOtherShift("ShiftLeft", "KeyG")).toBe(false);
  });
});
