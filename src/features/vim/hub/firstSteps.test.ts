import { describe, expect, it } from "vitest";
import { createVim, press } from "@/engine/vim/index";
import { parseKeys } from "@/engine/vim/keys";
import { START, STEPS, begin, take, type FirstPlace } from "./firstSteps";

/** Where the learner is after these keys, as the box reports them. */
function after(keys: string): FirstPlace & { lines: readonly string[] } {
  let state = createVim(START);
  let place = begin();
  for (const key of parseKeys(keys)) {
    const before = state;
    state = press(state, key).state;
    place = take(place, key, before, state);
  }
  return { ...place, lines: state.lines };
}

describe("the first steps", () => {
  it("lead through ciw and the dot, one key lit after another", () => {
    expect(after("")).toMatchObject({ step: 0, at: 0 });
    expect(after("c")).toMatchObject({ step: 0, at: 1 });
    expect(after("ciw")).toMatchObject({ step: 0, at: 3 });
    expect(after("ciwblue")).toMatchObject({ step: 0, at: 7 });
    expect(after("ciwblue<Esc>")).toMatchObject({ step: 1, at: 0 });
    expect(after("ciwblue<Esc>j")).toMatchObject({ step: 1, at: 1 });
    expect(after("ciwblue<Esc>j.")).toMatchObject({ step: 2, at: 0 });
    expect(after("ciwblue<Esc>j.j.")).toMatchObject({ step: 3, lines: ["Paint the door blue.", "Paint the gate blue.", "Paint the wall blue."] });
  });

  it("have keys that do what they say", () => {
    expect(after(STEPS.map((s) => s.keys).join(""))).toMatchObject({ step: STEPS.length });
  });

  it("take any other word as well: it is about the change, not about blue", () => {
    expect(after("ciwpink<Esc>")).toMatchObject({ step: 1 });
    expect(after("ciwpink<Esc>j.j.")).toMatchObject({ step: 3 });
  });

  it("do not go on for a word that is empty or half typed", () => {
    expect(after("ciw<Esc>")).toMatchObject({ step: 0, at: 0 });
    expect(after("ciwblu")).toMatchObject({ step: 0 });
  });

  it("light the first key again after a wrong one", () => {
    expect(after("cx")).toMatchObject({ step: 0, at: 0 });
    expect(after("cxc")).toMatchObject({ step: 0, at: 1 });
  });

  it("find the learner who typed something else while the word was open", () => {
    // Backspace in the middle: they are still typing, and Esc is what comes after the word.
    expect(after("ciwblx<BS>ue<Esc>")).toMatchObject({ step: 1 });
  });

  it("go back when the change was undone", () => {
    expect(after("ciwblue<Esc>u")).toMatchObject({ step: 0, at: 0 });
  });
});
