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
    // As long as the old word, so that j comes down on a letter of the next one.
    expect(after("ciwpurple<Esc>j.j.")).toMatchObject({ step: 3, lines: ["Paint the door purple.", "Paint the gate purple.", "Paint the wall purple."] });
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
    expect(after("ciwblue<Esc>u")).toMatchObject({ step: 0, at: 0, lost: false });
  });

  it("say when the keys no longer do what they should", () => {
    // Enter in the middle of the word, a word typed in front of the old one, a letter taken out.
    for (const keys of ["ciw<CR>", "ciw<CR>blue<Esc>", "i", "iblue", "iblue<Esc>", "x", "ciw<Esc>"]) expect(after(keys), keys).toMatchObject({ step: 0, lost: true });
    // On another line or beside the word, ciw would change the wrong one.
    for (const keys of ["j", "<CR>", "h"]) expect(after(keys), keys).toMatchObject({ step: 0, lost: true });
    // Another mode.
    for (const keys of ["v", ":", "/", "R"]) expect(after(keys), keys).toMatchObject({ lost: true });
    for (const keys of ["ciwblue<Esc>jj", "ciwblue<Esc>jx"]) expect(after(keys), keys).toMatchObject({ lost: true });
  });

  it("find the learner again who went back by themselves", () => {
    for (const keys of ["xu", "jk", "v<Esc>", "hl"]) expect(after(keys), keys).toMatchObject({ step: 0, at: 0, lost: false });
    expect(after("ciwblue<Esc>jjk")).toMatchObject({ step: 1, at: 1, lost: false });
    expect(after("ciwblue<Esc><Down>")).toMatchObject({ step: 1, at: 1, lost: false });
  });

  it("never say so on the way, nor after a key that did nothing", () => {
    const keys = parseKeys("cx<Esc>ciwblx<BS>ue<Esc>.j.j.");
    for (let n = 0; n <= keys.length; n++) expect(after(keys.slice(0, n).join("")), keys.slice(0, n).join("")).toMatchObject({ lost: false });
  });
});
