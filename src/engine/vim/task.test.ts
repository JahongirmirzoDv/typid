import { describe, expect, it } from "vitest";
import type { VimTask } from "@/content/vim/types";
import { press } from "./index";
import { parseKeys } from "./keys";
import { isReached, isSlipLeftOut, keyCost, parOf, proves, rate, startTask, whatIsMissing, withinCheck } from "./task";
import type { VimEvent } from "./types";

const task = (more: Partial<VimTask> & Pick<VimTask, "start" | "goal" | "best">): VimTask => ({ say: "", skills: [], ...more });

function play(t: VimTask, keys: string) {
  let state = startTask(t);
  const events: VimEvent[] = [];
  for (const key of parseKeys(keys)) {
    const pressed = press(state, key);
    state = pressed.state;
    events.push(...pressed.events);
  }
  return { state, events };
}
const missing = (t: VimTask, keys: string) => {
  const { state, events } = play(t, keys);
  return whatIsMissing(t, state, events);
};
const cost = (t: VimTask, keys: string) => keyCost(t, parseKeys(keys));

const red = task({ start: "a re▮d car", goal: "a blue car", best: "ciwblue<Esc>" });

describe("whatIsMissing", () => {
  it("goes by the text and the mode, not by the keys", () => {
    expect(missing(red, "")).toBe("text");
    expect(missing(red, "ciwblue")).toBe("mode");
    expect(missing(red, "ciwblue<Esc>")).toBeNull();
    expect(missing(red, "bxxxiblue<Esc>")).toBeNull();
    const { state, events } = play(red, "ciwblue<Esc>");
    expect(isReached(red, state, events)).toBe(true);
  });

  it("waits for a command that is half typed", () => {
    expect(missing(red, "ciwblue<Esc>2d")).toBe("pending");
    expect(missing(red, "ciwblue<Esc>:s")).toBe("pending");
  });

  it("asks for the cursor only where the goal marks it", () => {
    const move = task({ start: "▮one two", goal: "one ▮two", best: "w" });
    expect(missing(move, "")).toBe("cursor");
    expect(missing(move, "w")).toBeNull();
    expect(missing(move, "$bh")).toBe("cursor");
  });

  it("wants both ends of a selection", () => {
    const select = task({ start: "one t▮wo three", goal: "one ▯tw▮o three", best: "viw", mode: "visual" });
    expect(missing(select, "viw")).toBeNull();
    expect(missing(select, "ve")).toBe("selection");
    expect(missing(select, "viwo")).toBe("cursor");
    expect(missing(select, "viw<Esc>")).toBe("mode");
  });

  it("looks into slots", () => {
    const copy = task({ start: "▮one two", goal: "one two", best: "\"ayw", registers: { a: "one " } });
    expect(missing(copy, "yw")).toBe("registers");
    expect(missing(copy, "\"ayw")).toBeNull();
  });

  it("asks for no end of a recording from a Vim that is closed", () => {
    const leave = task({ start: "▮act", goal: "cat", best: "xp:wq<CR>", quit: "saved" });
    expect(missing(leave, "qqxp:wq<CR>")).toBeNull();
    expect(missing(leave, "qqxp")).toBe("quit");
  });

  it("notices a recording that is still running", () => {
    const stop = task({ start: "▮one", goal: "one", before: "qa", best: "q" });
    expect(missing(stop, "")).toBe("recording");
    expect(missing(stop, "q")).toBeNull();
  });

  it("knows saving and leaving", () => {
    const save = task({ start: "▮act", goal: "cat", best: "xp:w<CR>", saved: true });
    expect(missing(save, "xp")).toBe("saved");
    expect(missing(save, "xp:w<CR>")).toBeNull();
    // Saved, but not the text as it is now.
    expect(missing(task({ ...save, goal: "at" }), "xp:w<CR>xx")).toBe("text");
    const leave = task({ start: "▮act", goal: "cat", best: "xp:wq<CR>", quit: "saved" });
    expect(missing(leave, "xp")).toBe("quit");
    expect(missing(leave, "xp:wq<CR>")).toBeNull();
    expect(missing(leave, "xp:q!<CR>")).toBe("quit");
    const drop = task({ start: "▮keep", goal: "keep", before: "dw", best: ":q!<CR>", quit: "unsaved" });
    expect(missing(drop, ":q!<CR>")).toBeNull();
    expect(missing(drop, "ZQ")).toBeNull();
    // Taken back by hand first: there is nothing left to throw away, and nothing was saved.
    expect(missing(drop, "u:q!<CR>")).toBeNull();
    expect(missing(red, ":q<CR>")).toBe("quit");
  });

  it("does not take a text that was saved for one that was thrown away", () => {
    const drop = task({ start: "▮keep", goal: "keep", before: "dw", best: ":q!<CR>", quit: "unsaved" });
    for (const keys of [":wq<CR>", ":x<CR>", "ZZ", ":w<CR>:q<CR>", ":w<CR>:q!<CR>", ":w<CR>p:q!<CR>"]) expect(missing(drop, keys), keys).toBe("quit");
  });
});

describe("proves", () => {
  const rec = task({
    start: "▮a cat\na cat",
    goal: "a dog\na dog",
    best: ":%s/cat/dog/<CR>",
    proof: { start: "▮a cat\nno\na cat", goal: "a dog\nno\na dog", say: "" },
  });
  it("plays the same keys on the second text", () => {
    expect(proves(rec, parseKeys(":%s/cat/dog/<CR>"))).toBe(true);
    expect(proves(rec, parseKeys("wciwdog<Esc>j."))).toBe(false);
    expect(proves(red, [])).toBe(true);
  });
});

describe("keyCost", () => {
  it("counts typed text apart from commands", () => {
    // c i w Esc are 4 commands, blue is 4 letters.
    expect(cost(red, "ciwblue<Esc>")).toEqual({ command: 4, typed: 4 });
    // Every key of a : line is a command key.
    expect(cost(red, ":s/red/blue/<CR>")).toEqual({ command: 13, typed: 0 });
    expect(cost(red, "")).toEqual({ command: 0, typed: 0 });
  });

  it("does not count a letter that was typed wrong and mended", () => {
    expect(cost(red, "ciwblie<BS><BS>ue<Esc>")).toEqual({ command: 4, typed: 4 });
    expect(cost(red, "ciwxxx<C-w>blue<Esc>")).toEqual({ command: 5, typed: 4 });
  });

  it("counts Backspace on what stood there before", () => {
    // e a, three Backspaces over "red", blue, Esc.
    expect(cost(red, "ea<BS><BS><BS>blue<Esc>")).toEqual({ command: 3, typed: 7 });
  });

  it("leaves out one change that was taken back, and its u", () => {
    expect(cost(red, "dwuciwblue<Esc>")).toEqual({ command: 4, typed: 4 });
    // The second one counts: d w u.
    expect(cost(red, "dwudwuciwblue<Esc>")).toEqual({ command: 7, typed: 4 });
    // Moves in between count.
    expect(cost(red, "dwhuciwblue<Esc>")).toEqual({ command: 5, typed: 4 });
  });

  it("counts the u that is the task itself", () => {
    const back = task({ start: "▮one two", before: "dw", goal: "one two", best: "u" });
    expect(cost(back, "u")).toEqual({ command: 1, typed: 0 });
  });

  it("counts from the first key when the task begins in the middle of something", () => {
    // The mess was made for the learner, so taking it back is the task and no slip.
    const typing = task({ start: "The lift is ▮broken.", before: "ijjjjjjj", goal: "The lift is broken.", best: "<Esc>u" });
    expect(cost(typing, "<Esc>u")).toEqual({ command: 2, typed: 0 });
    // Seven Backspaces on letters that stood there before, and Esc: 8 keys.
    expect(cost(typing, "<BS><BS><BS><BS><BS><BS><BS><Esc>")).toEqual({ command: 1, typed: 7 });
    // A slip of their own after that is still left out: x u.
    expect(cost(typing, "<Esc>uxu")).toEqual({ command: 2, typed: 0 });
    // The w ends the c that was waiting, the d takes what was selected.
    expect(cost(task({ start: "one ▮two six", before: "2c", goal: "one two six", best: "<Esc>" }), "w<Esc>u")).toEqual({ command: 3, typed: 0 });
    expect(cost(task({ start: "one ▮two", before: "vl", goal: "one two", best: "<Esc>" }), "du")).toEqual({ command: 2, typed: 0 });
  });

  it("never leaves out everything: then the change and its u were the way", () => {
    // In Vim the cursor stands at the start of the word after diw and u.
    const move = task({ start: "one tw▮o", goal: "one ▮two", best: "b" });
    expect(missing(move, "diwu")).toBeNull();
    expect(cost(move, "diwu")).toEqual({ command: 4, typed: 0 });
  });

  it("knows whether a change was left out", () => {
    expect(isSlipLeftOut(red, parseKeys("dwuciwblue<Esc>"))).toBe(true);
    expect(isSlipLeftOut(red, parseKeys("ciwblue<Esc>"))).toBe(false);
    expect(isSlipLeftOut(task({ start: "▮one two", before: "dw", goal: "one two", best: "u" }), ["u"])).toBe(false);
  });
});

describe("par", () => {
  it("is the longest of the good answers", () => {
    expect(parOf(red)).toEqual({ command: 4, typed: 4 });
    expect(parOf(task({ ...red, also: ["bcwblue<Esc>"] }))).toEqual({ command: 4, typed: 4 });
    expect(parOf(task({ ...red, also: [":s/red/blue/<CR>"] }))).toEqual({ command: 13, typed: 0 });
  });

  it("rates a try against it", () => {
    const par = { command: 4, typed: 4 };
    expect(rate({ command: 3, typed: 4 }, par)).toBe("par");
    expect(rate({ command: 4, typed: 4 }, par)).toBe("par");
    // 8 keys: up to 2 more are near.
    expect(rate({ command: 6, typed: 4 }, par)).toBe("near");
    expect(rate({ command: 7, typed: 4 }, par)).toBe("long");
    // 20 keys: up to 4 more.
    expect(rate({ command: 24, typed: 0 }, { command: 20, typed: 0 })).toBe("near");
    expect(rate({ command: 25, typed: 0 }, { command: 20, typed: 0 })).toBe("long");
  });

  it("sets the limit of a check for commands and for typed text", () => {
    // 1.5 x 4 + 2 = 8 command keys, 1.5 x 4 + 5 = 11 letters.
    expect(withinCheck(red, { command: 8, typed: 11 })).toBe(true);
    expect(withinCheck(red, { command: 9, typed: 4 })).toBe(false);
    expect(withinCheck(red, { command: 4, typed: 12 })).toBe(false);
  });
});
