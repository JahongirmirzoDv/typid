import { describe, expect, it } from "vitest";
import { buildUnit } from "@/content/curriculum/build";
import type { MeetStep, Step, TypeStep } from "@/content/curriculum/types";
import { neighbour } from "@/content/keyboard";
import { HOME_CODE_BY_FINGER, SIX_KEY_ALTERNATE_FINGER } from "@/content/keys";
import { getLayout, qwerty, qwertyUk } from "@/content/layouts";
import {
  boardOf,
  codesOf,
  fingersFor,
  instructionOf,
  isCapital,
  isOtherShift,
  pressedName,
  shiftReminder,
  shiftRule,
  shiftSideOfPress,
  shiftSideOfTarget,
  shiftSlipWords,
  storedAs,
  targetOf,
  trackShift,
  typedWithShift,
  type StepContext,
} from "./shared";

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

describe("the sentence of a Meet card on another keyboard layout", () => {
  it("says where the key is on the learner's own layout", () => {
    const meet = stepTitled<MeetStep>(home, "Meet F");
    // The course is written for QWERTY, where F is a home key. On Dvorak it is on the right hand, above H.
    expect(meet.instruction).toBe("F — left index finger. This is a home key: your finger rests here.");
    expect(instructionOf(meet, { ...ctx(home), layout: getLayout("dvorak") })).toBe(
      "F — right index finger. Reach up and left from H, then come back to H.",
    );
    expect(instructionOf(meet, ctx(home))).toBe(meet.instruction);
  });
});

describe("the keys of a UK keyboard", () => {
  const uk = (unit: Ctx["unit"]): Ctx => ({ layout: qwertyUk, sixFinger: "right", unit });

  it("has the extra key on the main block, so its picture is the keyboard", () => {
    expect(boardOf("IntlBackslash")).toBe("main");
    const slash = targetOf(uk(home), "\\");
    expect([slash?.code, slash?.board, slash?.shiftCode, slash?.finger]).toEqual(["IntlBackslash", "main", null, "left-pinky"]);
    // The left pinky presses the key, so the right hand holds Shift.
    expect(targetOf(uk(home), "|")?.shiftCode).toBe("ShiftRight");
  });

  it("resolves the marks that moved to their own keys", () => {
    const where = (key: string) => codesOf(targetOf(uk(home), key));
    expect(where('"')).toEqual(["Digit2", "ShiftRight"]);
    expect(where("@")).toEqual(["Quote", "ShiftLeft"]);
    expect(where("#")).toEqual(["Backslash"]);
    expect(where("~")).toEqual(["Backslash", "ShiftLeft"]);
  });

  it("resolves a key named by its code, the extra one too, where the keyboard has it", () => {
    expect(targetOf(uk(home), "IntlBackslash")?.name).toBe("\\");
    expect(targetOf(uk(home), "Backslash")?.name).toBe("#");
    expect(targetOf(ctx(home), "IntlBackslash")).toBeNull();
  });
});

describe("the Shift key for the key that was pressed", () => {
  it("is the other hand's where the keyboard has the character on another key, and none on the number pad", () => {
    const uk = { layout: qwertyUk, sixFinger: "right" as const, unit: home };
    const at = targetOf(uk, "@");
    expect(shiftSideOfPress(uk, at, "Quote")).toBe("left");
    // A US keyboard has @ on the 2, for the left hand.
    expect(shiftSideOfPress(uk, at, "Digit2")).toBe("right");
    expect(shiftSideOfPress(ctx(numpad), targetOf(ctx(buildUnit("numpad-789-operators")), "+"), "NumpadAdd")).toBeNull();
  });
});

describe("what a wrong key is called", () => {
  const press = (code: string, key: string, shiftKey = false) => ({ code, key, shiftKey }) as KeyboardEvent;
  const us = { layout: qwerty, emulate: false };
  const uk = { layout: qwertyUk, emulate: false };

  it("is the name on the key where the keyboard is the one of the settings", () => {
    expect(pressedName(us, press("KeyG", "g"))).toBe("G");
    expect(pressedName(us, press("Digit2", "@", true))).toBe("2");
    expect(pressedName(us, press("Numpad4", "4"))).toBe("4 on the number pad");
    expect(pressedName(us, press("ArrowUp", "ArrowUp"))).toBe("Up arrow");
    expect(pressedName(uk, press("Backslash", "#"))).toBe("#");
  });

  it("is what the key typed where the keyboard is another one, so that it is true there too", () => {
    // UK keys in the settings, a US keyboard on the desk.
    expect(pressedName(uk, press("Backslash", "\\"))).toBe("\\");
    // The other way round.
    expect(pressedName(us, press("Digit2", '"', true))).toBe('"');
    expect(pressedName(us, press("Digit3", "£", true))).toBe("£");
  });

  it("goes by the layout for a learner who types it on a QWERTY computer, and by the key with Caps Lock on", () => {
    expect(pressedName({ layout: getLayout("dvorak"), emulate: true }, press("KeyS", "s"))).toBe("O");
    expect(pressedName(us, press("KeyG", "G"))).toBe("G");
  });
});

describe("^ when the left index finger presses 6", () => {
  const symbols = buildUnit("symbols-percent-caret-ampersand-star");
  const CARET_RIGHT =
    "^ — hold the left Shift key with your left pinky, then press the 6 key with your right index finger (two rows up and left from J).";
  const CARET_LEFT =
    "^ — hold the right Shift key with your right pinky, then press the 6 key with your left index finger (two rows up and two keys right from F).";

  it("is the right index finger with the left Shift by default", () => {
    const caret = targetOf(ctx(symbols), "^");
    expect(caret?.finger).toBe("right-index");
    expect(caret?.shiftCode).toBe("ShiftLeft");
    expect(caret?.instruction).toBe(CARET_RIGHT);
    expect(caret?.reach).toBe("two rows up and left from J");
  });

  it("is the left index finger with the right Shift for that learner, in the picture and in the sentence", () => {
    const caret = targetOf(ctx(symbols, "left"), "^");
    expect(caret?.code).toBe("Digit6");
    expect(caret?.finger).toBe("left-index");
    expect(caret?.fingers).toEqual(["left-index"]);
    // The left hand presses the key, so the right hand holds Shift.
    expect(caret?.shiftCode).toBe("ShiftRight");
    expect(shiftSideOfTarget(caret ?? null)).toBe("right");
    expect(caret?.instruction).toBe(CARET_LEFT);
    expect(caret?.reach).toBe("two rows up and two keys right from F");
    // One key and one finger of each hand are lit, never two of the same hand.
    expect(codesOf(caret ?? null)).toEqual(["Digit6", "ShiftRight"]);
    expect(fingersFor(caret ?? null)).toEqual(["left-index", "right-pinky"]);
  });

  it("leaves the other keys of the unit as they were", () => {
    for (const key of "%&*57") {
      expect(targetOf(ctx(symbols, "left"), key), key).toEqual(targetOf(ctx(symbols), key));
    }
  });

  it("words the steps that teach ^ for the finger in use", () => {
    const meet = stepTitled<MeetStep>(symbols, "Meet ^");
    const reach = stepTitled<TypeStep>(symbols, "Reach for ^");
    expect(meet.instruction).toBe(CARET_RIGHT);
    expect(reach.instruction).toBe("Type j^j again and again, holding the left Shift for ^ and letting go of it for J.");
    expect(instructionOf(meet, ctx(symbols))).toBe(CARET_RIGHT);
    expect(instructionOf(reach, ctx(symbols))).toBe(reach.instruction);

    expect(instructionOf(meet, ctx(symbols, "left"))).toBe(CARET_LEFT);
    expect(instructionOf(reach, ctx(symbols, "left"))).toBe(
      "Type j^j again and again, holding the right Shift for ^ and letting go of it for J.",
    );
  });

  it("changes no other step of the unit", () => {
    for (const step of symbols.steps) {
      if (step.title === "Meet ^" || step.title === "Reach for ^") continue;
      expect(instructionOf(step, ctx(symbols, "left")), step.title).toBe(step.instruction);
    }
  });

  it("checks Shift for ^ in the unit's typing either way", () => {
    const text = [{ text: "2^3", sep: " " as const }];
    expect(typedWithShift(ctx(symbols), text)).toBe(true);
    expect(typedWithShift(ctx(symbols, "left"), text)).toBe(true);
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

describe("which Shift a key needs", () => {
  const marks = buildUnit("caps-question-colon");
  const operators = buildUnit("numpad-789-operators");

  it("is the Shift of the other hand", () => {
    // ? and : are on the right hand; a capital F is on the left.
    expect(shiftSideOfTarget(targetOf(ctx(marks), "?"))).toBe("left");
    expect(shiftSideOfTarget(targetOf(ctx(marks), ":"))).toBe("left");
    expect(shiftSideOfTarget(targetOf(ctx(marks), "F"))).toBe("right");
  });

  it("is none for a plain key, a key named by its code, or a key the layout lacks", () => {
    expect(shiftSideOfTarget(targetOf(ctx(marks), "f"))).toBeNull();
    expect(shiftSideOfTarget(targetOf(ctx(marks), "ShiftLeft"))).toBeNull();
    expect(shiftSideOfTarget(targetOf(ctx(marks), "é"))).toBeNull();
  });

  it("is none on the number pad, where + and * are keys of their own", () => {
    expect(shiftSideOfTarget(targetOf(ctx(operators), "+"))).toBeNull();
    expect(shiftSideOfTarget(targetOf(ctx(operators), "*"))).toBeNull();
    // The same characters on the main keyboard do need it.
    expect(shiftSideOfTarget(targetOf(ctx(marks), "+"))).toBe("left");
    expect(shiftSideOfTarget(targetOf(ctx(marks), "*"))).toBe("left");
  });
});

describe("typedWithShift", () => {
  const marks = buildUnit("caps-question-colon");
  const operators = buildUnit("numpad-789-operators");
  const text = (words: string) => words.split(" ").map((word) => ({ text: word, sep: " " as const }));

  it("is true for a text with a capital or a symbol that needs Shift", () => {
    expect(typedWithShift(ctx(marks), text("who? me"))).toBe(true);
    expect(typedWithShift(ctx(marks), text("ask Jo"))).toBe(true);
  });

  it("is false for a text of plain keys", () => {
    expect(typedWithShift(ctx(home), text("fj jf fjf"))).toBe(false);
    expect(typedWithShift(ctx(marks), text("a/b; c,d"))).toBe(false);
    expect(typedWithShift(ctx(home), [])).toBe(false);
  });

  it("is false for sums on the number pad", () => {
    expect(typedWithShift(ctx(operators), text("7+8 9*7 8-9"))).toBe(false);
  });

  it("holds for the key checks of the course: every one with a Shift character, none on the number pad", () => {
    const checkOf = (id: string) => {
      const unit = buildUnit(id);
      const check = unit.steps.find((s) => s.kind === "check");
      if (!check || check.kind !== "check") throw new Error(`${id} has no key check`);
      return typedWithShift(ctx(unit), check.tokens);
    };
    expect(checkOf("caps-question-colon")).toBe(true);
    expect(checkOf("symbols-at-hash-dollar")).toBe(true);
    expect(checkOf("home-fj")).toBe(false);
    expect(checkOf("numpad-789-operators")).toBe(false);
    expect(checkOf("numpad-456-enter")).toBe(false);
  });
});

describe("the words for the wrong Shift", () => {
  it("knows a capital letter from a symbol", () => {
    expect(isCapital("J")).toBe(true);
    expect(isCapital("j")).toBe(false);
    for (const ch of '?:!"@#{}|~<>_+') expect(isCapital(ch), ch).toBe(false);
  });

  it("states the rule for a letter and for any other key", () => {
    expect(shiftRule(true)).toBe("Shift is held by the hand that is not typing the letter.");
    expect(shiftRule(false)).toBe("Shift is held by the hand that is not pressing the key.");
    // Every sentence about the wrong Shift ends with one of the two.
    expect(shiftReminder("left", "J").endsWith(shiftRule(true))).toBe(true);
    expect(shiftReminder("left", "?").endsWith(shiftRule(false))).toBe(true);
    expect(shiftSlipWords({ wrongShift: 2, wrongCapitals: 2 }).endsWith(shiftRule(true))).toBe(true);
    expect(shiftSlipWords({ wrongShift: 2, wrongCapitals: 1 }).endsWith(shiftRule(false))).toBe(true);
  });

  it("keeps the reminder the Shift lessons show for a capital", () => {
    expect(shiftReminder("left", "J")).toBe(
      "Use the left Shift for this one: Shift is held by the hand that is not typing the letter.",
    );
    expect(shiftReminder("right", "F")).toBe(
      "Use the right Shift for this one: Shift is held by the hand that is not typing the letter.",
    );
    // With no character named, a capital is meant.
    expect(shiftReminder("left")).toBe(shiftReminder("left", "J"));
  });

  it("speaks of the key, not of a letter, for a symbol", () => {
    expect(shiftReminder("left", "?")).toBe(
      "Use the left Shift for this one: Shift is held by the hand that is not pressing the key.",
    );
    expect(shiftReminder("right", "!")).toBe(
      "Use the right Shift for this one: Shift is held by the hand that is not pressing the key.",
    );
  });

  it("keeps the summary the Shift lessons show when every slip was a capital", () => {
    expect(shiftSlipWords({ wrongShift: 1, wrongCapitals: 1 })).toBe(
      "One capital was typed with the wrong Shift key. It counts as a slip: Shift is held by the hand that is not typing the letter.",
    );
    expect(shiftSlipWords({ wrongShift: 4, wrongCapitals: 4 })).toBe(
      "4 capitals were typed with the wrong Shift key. Each one counts as a slip: Shift is held by the hand that is not typing the letter.",
    );
  });

  it("speaks of the Shift key itself when a symbol was among the slips", () => {
    expect(shiftSlipWords({ wrongShift: 1, wrongCapitals: 0 })).toBe(
      "The wrong Shift key was held once. It counts as a slip: Shift is held by the hand that is not pressing the key.",
    );
    expect(shiftSlipWords({ wrongShift: 5, wrongCapitals: 2 })).toBe(
      "The wrong Shift key was held 5 times. Each one counts as a slip: Shift is held by the hand that is not pressing the key.",
    );
  });

  it("says nothing when there was no slip", () => {
    expect(shiftSlipWords({ wrongShift: 0, wrongCapitals: 0 })).toBe("");
  });
});

describe("trackShift", () => {
  const down = (code: string) => ({ type: "keydown", code });
  const up = (code: string) => ({ type: "keyup", code });
  const withShift = { shiftKey: true };

  it("knows which Shift is held for a press", () => {
    const shift = trackShift();
    shift.see(down("ShiftRight"));
    expect(shift.held(withShift)).toBe("right");
    shift.see(up("ShiftRight"));
    shift.see(down("ShiftLeft"));
    expect(shift.held(withShift)).toBe("left");
  });

  it("goes by the one pressed last when both are down, then by the one still held", () => {
    const shift = trackShift();
    shift.see(down("ShiftLeft"));
    shift.see(down("ShiftRight"));
    expect(shift.held(withShift)).toBe("right");
    shift.see(up("ShiftRight"));
    expect(shift.held(withShift)).toBe("left");
    shift.see(up("ShiftLeft"));
    expect(shift.held(withShift)).toBeNull();
  });

  it("is not moved by other keys", () => {
    const shift = trackShift();
    shift.see(down("ShiftLeft"));
    shift.see(down("Slash"));
    shift.see(up("Slash"));
    expect(shift.held(withShift)).toBe("left");
  });

  it("says nothing for a press without Shift, or with a Shift it did not hear go down", () => {
    const shift = trackShift();
    expect(shift.held(withShift)).toBeNull();
    shift.see(down("ShiftLeft"));
    expect(shift.held({ shiftKey: false })).toBeNull();
  });

  it("forgets what was held when told to", () => {
    const shift = trackShift();
    shift.see(down("ShiftLeft"));
    shift.reset();
    expect(shift.held(withShift)).toBeNull();
  });
});
