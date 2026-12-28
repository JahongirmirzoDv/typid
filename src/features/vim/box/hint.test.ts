import { describe, expect, it } from "vitest";
import { dvorak, qwerty } from "@/content/layouts";
import { fingerHint, isElsewhere } from "./hint";

const hint = (key: string, layout = qwerty) => fingerHint(layout, key);

describe("fingerHint", () => {
  it("lights the key and names its finger", () => {
    expect(hint("j")).toEqual({ codes: ["KeyJ"], say: "Press j with your right index finger." });
    expect(hint(" ")).toEqual({ codes: ["Space"], say: "Press Space with your thumb." });
  });
  it("adds the Shift of the other hand", () => {
    expect(hint("D")).toEqual({ codes: ["KeyD", "ShiftRight"], say: "Hold the right Shift, then press D with your left middle finger." });
    expect(hint("$")).toEqual({ codes: ["Digit4", "ShiftRight"], say: "Hold the right Shift, then press 4 with your left index finger." });
    // The finger for 6 is the learner's choice, and the Shift follows it.
    expect(fingerHint(qwerty, "^", "left")?.codes).toEqual(["Digit6", "ShiftRight"]);
  });
  it("knows chords and named keys", () => {
    expect(hint("<C-r>")).toEqual({ codes: ["ControlLeft", "KeyR"], say: "Hold Ctrl, then press r with your left index finger." });
    expect(hint("<Esc>")).toEqual({ codes: ["Escape"], say: "Press Esc with your left pinky." });
    expect(hint("<CR>")).toEqual({ codes: ["Enter"], say: "Press Enter with your right pinky." });
  });
  it("follows the learner's layout", () => {
    expect(hint("d", dvorak)?.codes).toEqual(["KeyH"]);
  });
  it("shows nothing for a key that is not in the picture", () => {
    expect(hint("é")).toBeNull();
    expect(hint("<Down>")).toBeNull();
  });
});

describe("isElsewhere", () => {
  it("goes by what the learner's own keyboard has shown", () => {
    // A German keyboard: z was found on the Y key, and " on the 2.
    const seen = new Set(["z", '"']);
    expect(isElsewhere("z", seen)).toBe(true);
    expect(isElsewhere("Z", seen)).toBe(true);
    expect(isElsewhere("j", seen)).toBe(false);
    // One sign in another place means that the others are not to be trusted.
    expect(isElsewhere("$", seen)).toBe(true);
    expect(isElsewhere("<Esc>", seen)).toBe(false);
    expect(isElsewhere("$", new Set(["z"]))).toBe(false);
  });
});
