import { describe, expect, it } from "vitest";
import { newVimKnowledge, type VimKnowledge } from "@/engine/vimSkill";
import { cleanRepeats, doneOf, movedOn, starsOf, summarize, type Outcome } from "./summary";
import { run } from "@/engine/vim/index";
import { startTask } from "@/engine/vim/task";
import type { VimTask } from "@/content/vim/types";

const NOON = new Date(2026, 11, 28, 12).getTime();
const outcome = (over: Partial<Outcome> = {}): Outcome => ({ kind: "task", finished: true, right: true, ms: 4000, skills: ["change-word"], keys: 5, par: 5, rating: "par", helped: false, ...over });
const long = (skill: string, over: Partial<Outcome> = {}) => outcome({ skills: [skill], keys: 14, par: 5, rating: "long", ...over });
const skipped = (skill: string) => outcome({ finished: false, right: false, skills: [skill], keys: null, par: null, rating: null });

describe("summarize", () => {
  it("counts what was right, and the keys of what was reached alone", () => {
    const sum = summarize([outcome(), long("find"), skipped("dot"), outcome({ helped: true, right: false, keys: 30 })]);
    expect(sum).toMatchObject({ total: 4, finished: 3, right: 2 });
    // Only the two that were reached without help: 5 + 14 against 5 + 5.
    expect(sum.keys).toBe(19);
    expect(sum.short).toBe(10);
  });

  it("names one command to train next: the one that cost the most", () => {
    expect(summarize([long("find"), skipped("dot"), outcome()]).next).toEqual({ skill: "dot", why: "skipped" });
    expect(summarize([long("find"), long("till"), long("till"), outcome()]).next).toEqual({ skill: "till", why: "long" });
    expect(summarize([outcome({ right: false, helped: true, skills: ["undo"] }), long("find")]).next).toEqual({ skill: "undo", why: "helped" });
    expect(summarize([outcome({ kind: "question", right: false, skills: ["star"], keys: null, par: null, rating: null })]).next).toEqual({ skill: "star", why: "wrong" });
  });

  it("names none when everything went well", () => {
    expect(summarize([outcome(), outcome({ rating: "near", keys: 6 })]).next).toBeNull();
    expect(summarize([]).next).toBeNull();
  });

  it("names a slow habit that came back before any command, and one that was seen once when nothing else is left", () => {
    const seen = (habit: string) => long("find", { habit });
    expect(summarize([seen("steps-down"), seen("many-words"), seen("steps-down"), skipped("dot")]).next).toEqual({ habit: "steps-down" });
    expect(summarize([seen("steps-down"), skipped("dot")]).next).toEqual({ skill: "dot", why: "skipped" });
    expect(summarize([outcome({ habit: "steps-down" })]).next).toEqual({ habit: "steps-down" });
  });

  it("says what went well, the best thing first, and always finds something", () => {
    expect(summarize([outcome(), outcome(), outcome()]).well).toBe("Every one at the first try, the short way.");
    expect(summarize([outcome(), long("find"), long("dot")]).well).toBe("Every one at the first try.");
    expect(summarize([outcome(), outcome({ right: false }), skipped("dot")]).well).toBe("2 of 3 the short way.");
    expect(summarize([long("find", { right: false }), skipped("dot")]).well).toBe("You reached 1 of 2.");
    expect(summarize([skipped("dot"), skipped("find")]).well).toBe("You looked at 2 new tasks. That is a start.");
    const question = (right: boolean) => outcome({ kind: "question", right, keys: null, par: null, rating: null });
    expect(summarize([question(true), question(true), question(false)]).well).toBe("2 of 3 right.");
    expect(summarize([question(true), question(true)]).well).toBe("All 2 right.");
    expect(summarize([question(false), question(false)]).well).toBe("Every wrong answer showed you something new.");
  });

  it("knows an answer that was shown from a wrong one and from a task that was skipped", () => {
    const shown = outcome({ kind: "question", finished: false, right: false, helped: true, keys: null, par: null, rating: null });
    expect(summarize([shown, shown])).toMatchObject({ finished: 0, right: 0, well: "You looked at 2 answers. That is a start.", next: { skill: "change-word", why: "helped" } });
    expect(summarize([{ ...skipped("dot"), helped: true }]).next).toEqual({ skill: "dot", why: "skipped" });
  });
});

describe("doneOf", () => {
  it("is what the store takes", () => {
    expect(doneOf(long("find", { ms: 1234 }))).toEqual({ kind: "task", finished: true, right: true, ms: 1234 });
    expect(doneOf(skipped("find"))).toEqual({ kind: "task", finished: false, right: false, ms: 4000 });
  });
});

describe("starsOf", () => {
  it("gives three for the short way, two for near it and one for a longer way", () => {
    expect([outcome(), outcome({ rating: "near" }), long("find"), skipped("dot"), outcome({ helped: true })].map(starsOf)).toEqual([3, 2, 1, 0, 0]);
  });
});

describe("movedOn", () => {
  const dark = newVimKnowledge("find", NOON);
  const day = (streak: number, lit = false) => ({ streak, lastDay: "2026-12-28", lit });
  const notes = (...list: VimKnowledge[]) => Object.fromEntries(list.map((k) => [k.id, k]));

  it("lists the commands with a new day or a new light, the lights first", () => {
    const undo = newVimKnowledge("undo", NOON);
    const dot = { ...newVimKnowledge("dot", NOON), know: day(2, true), choose: day(2, true), do: day(2) };
    const after = notes({ ...dark, do: day(1) }, { ...undo, know: day(2, true) }, { ...dot, do: day(3, true) }, newVimKnowledge("star", NOON));
    expect(movedOn(notes(dark, undo, dot, newVimKnowledge("star", NOON)), after)).toEqual([
      { skill: "dot", light: "do", days: 3, of: 3, lit: true, learned: true },
      { skill: "undo", light: "know", days: 2, of: 2, lit: true, learned: false },
      { skill: "find", light: "do", days: 1, of: 3, lit: false, learned: false },
    ]);
  });

  it("counts a command that was used before its unit", () => {
    expect(movedOn({}, notes({ ...dark, do: day(1) }))).toEqual([{ skill: "find", light: "do", days: 1, of: 3, lit: false, learned: false }]);
  });

  it("says nothing about a light that went out or stayed", () => {
    const lit = { ...dark, know: day(4, true), do: day(4, true), choose: day(4, true) };
    expect(movedOn(notes(lit), notes({ ...lit, do: day(5, true) }))).toEqual([]);
    expect(movedOn(notes({ ...dark, do: day(2) }), notes({ ...dark, do: day(0) }))).toEqual([]);
    expect(movedOn(notes(dark), notes(dark))).toEqual([]);
  });
});

describe("cleanRepeats", () => {
  const task: VimTask = { say: "", start: "▮one\ntwo\nsix", goal: "one;\ntwo;\nsix;", best: "A;<Esc>j.j.", skills: ["dot"] };
  const made = (keys: string, of = task) => cleanRepeats(of, run(startTask(of), keys).events);

  it("counts a dot after one move, or after none", () => {
    expect(made("A;<Esc>j.j.")).toEqual({ clean: 2, of: 2 });
    const twice: VimTask = { ...task, start: "▮one two six", goal: "six", best: "dw." };
    expect(made("dw.", twice)).toEqual({ clean: 1, of: 1 });
  });

  it("does not count one that took more moves, or a change typed again", () => {
    expect(made("A;<Esc>hj.j.")).toEqual({ clean: 1, of: 2 });
    expect(made("A;<Esc>jA;<Esc>j.")).toEqual({ clean: 1, of: 2 });
  });

  it("asks for no more than the good answer does", () => {
    // j and 0 are two moves, and there is no way with one.
    const far: VimTask = { ...task, start: "▮red cat\nred dog", goal: "a cat\na dog", best: "cwa<Esc>j0." };
    expect(made("cwa<Esc>j0.", far)).toEqual({ clean: 0, of: 0 });
  });
});
