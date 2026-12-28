import { describe, expect, it } from "vitest";
import type { VimTask } from "@/content/vim/types";
import { parseKeys } from "@/engine/vim/keys";
import { Guide } from "./guide";
import { Trial } from "./trial";

const task = (more: Partial<VimTask>): VimTask => ({ say: "", start: "a re▮d car", goal: "a blue car", best: "ciwblue<Esc>", skills: [], ...more });

/** The place in the answer after each key: a number, or the way back for a step aside. */
function walk(t: VimTask, keys: string) {
  const guide = new Guide(t);
  const trial = new Trial(t, 0);
  return parseKeys(keys).map((key) => {
    trial.press(key, 0);
    guide.press(key);
    const { at, aside } = guide.find(trial.state, trial.events);
    return aside ? `back: ${aside.back?.join("") ?? "-"}` : at;
  });
}

describe("Guide", () => {
  it("moves on with every key of the answer", () => {
    expect(walk(task({}), "ciwblu")).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("keeps its place when the rest still works", () => {
    // From every letter of the word ciw does the same.
    expect(walk(task({}), "hciw")).toEqual([0, 1, 2, 3]);
  });

  it("moves on when another key did the same", () => {
    expect(walk(task({ start: "▮one\ntwo", goal: "one\nt▮wo", best: "jl" }), "<Down>")).toEqual([1]);
  });

  it("tells the way back", () => {
    expect(walk(task({}), "x")).toEqual(["back: u"]);
    expect(walk(task({}), "xu")).toEqual(["back: u", 0]);
    expect(walk(task({}), "v")).toEqual(["back: <Esc>"]);
    expect(walk(task({}), "ciwbla")).toEqual([1, 2, 3, 4, 5, "back: <BS>"]);
    expect(walk(task({}), "ciwblac").at(-1)).toBe("back: <BS><BS>");
    expect(walk(task({}), "d")).toEqual(["back: <Esc>"]);
    const move = task({ start: "one\nt▮wo\nsix", goal: "o▮ne\ntwo\nsix", best: "k" });
    expect(walk(move, "j")).toEqual(["back: k"]);
    expect(walk(move, "jk")).toEqual(["back: k", 0]);
  });

  it("does not take a good change back because of a wrong move after it", () => {
    const list = task({ start: "▮red\nred\nred", goal: "old\nold\nred", best: "ciwold<Esc>j." });
    // One line too far: u would lead back too, but it would throw away the word that was typed.
    expect(walk(list, "ciwold<Esc>jj").at(-1)).toBe("back: k");
    expect(walk(list, "ciwold<Esc>jjk").at(-1)).toBe(8);
  });

  it("sees that a dot would now do something else", () => {
    // After x and u the last change is the x: j and . alone no longer reach the goal.
    const list = task({ start: "▮red\nred", goal: "old\nold", best: "ciwold<Esc>j." });
    expect(walk(list, "ciwold<Esc>jxu").slice(-2)).not.toContain(8);
  });

  it("knows a copy from a key pressed for nothing", () => {
    const copy = task({ start: "▮one two", goal: "one one two", best: "ywP" });
    expect(walk(copy, "yw")).toEqual([1, 2]);
    // The text looks as it did, but nothing was copied.
    expect(walk(copy, "y<Esc>")).toEqual([1, 0]);
  });

  it("finds the place of somebody who asks in the middle", () => {
    const t = task({});
    const trial = new Trial(t, 0);
    for (const key of parseKeys("ciwbl")) trial.press(key, 0);
    const guide = new Guide(t);
    expect(guide.locate(trial.state, trial.events)).toEqual({ at: 5, aside: null });
    guide.reset();
    expect(guide.find(trial.state, trial.events)).toEqual({ at: 0, aside: null });
  });

  it("catches up with keys that came faster than it was asked", () => {
    const t = task({});
    const trial = new Trial(t, 0);
    const guide = new Guide(t);
    for (const key of parseKeys("hhlciwb")) {
      trial.press(key, 0);
      guide.press(key);
    }
    expect(guide.find(trial.state, trial.events)).toEqual({ at: 4, aside: null });
  });
});
