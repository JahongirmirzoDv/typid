import { describe, expect, it } from "vitest";
import { getLayout } from "@/content/layouts";
import { nextKeyCodes } from "./nextKeys";

const qwerty = getLayout("qwerty");
const dvorak = getLayout("dvorak");

describe("nextKeyCodes", () => {
  it("lights the key of a plain character", () => {
    expect(nextKeyCodes(qwerty, "a")).toEqual(["KeyA"]);
    expect(nextKeyCodes(qwerty, "7")).toEqual(["Digit7"]);
  });

  it("adds the Shift key of the other hand for a shifted character", () => {
    // A is typed by the left hand, so the right Shift holds.
    expect(nextKeyCodes(qwerty, "A")).toEqual(["KeyA", "ShiftRight"]);
    // ? is on the right hand, so the left Shift holds.
    expect(nextKeyCodes(qwerty, "?")).toEqual(["Slash", "ShiftLeft"]);
  });

  it("lights Space and Enter", () => {
    expect(nextKeyCodes(qwerty, " ")).toEqual(["Space"]);
    expect(nextKeyCodes(qwerty, "\n")).toEqual(["Enter"]);
  });

  it("follows the layout", () => {
    // On Dvorak the letter a is still on the A key, and s is on the semicolon key.
    expect(nextKeyCodes(dvorak, "s")).toEqual(["Semicolon"]);
  });

  it("lights nothing when the run is over or the character is not on the keyboard", () => {
    expect(nextKeyCodes(qwerty, null)).toEqual([]);
    expect(nextKeyCodes(qwerty, "\u00e9")).toEqual([]);
  });
});
