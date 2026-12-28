import { describe, expect, it } from "vitest";
import { VIM_SKILLS, lightsOf, vimSkill } from "@/content/vim/skills";
import { VIM_STAGES, VIM_UNITS, vimUnitsOfStage } from "@/content/vim/units";
import { newVimKnowledge, type VimKnowledge } from "@/engine/vimSkill";
import type { VimHabitNote } from "../notes";
import { habitToDrop, inHours, lightsByStage, litOf, minutesUpTo, moreIsDue } from "./view";

const lit = { streak: 3, lastDay: "2026-12-28", lit: true };
const note = (id: string, over: Partial<VimKnowledge> = {}): VimKnowledge => ({ ...newVimKnowledge(id, 0), ...over });
const seen = (id: string, n: number, fixed = 0, last = 1): VimHabitNote => ({ id, n, fixed, last });

describe("litOf", () => {
  it("counts the lights that are on among those the command can earn", () => {
    // ciw can earn all three; u never has a Choose light; a command from cards only Know.
    expect(litOf(vimSkill("change-word")!, note("change-word", { know: lit, do: lit }))).toEqual({ on: 2, of: 3 });
    expect(litOf(vimSkill("undo")!, note("undo", { know: lit, do: lit, choose: lit }))).toEqual({ on: 2, of: 2 });
    expect(litOf(vimSkill("help")!, note("help", { do: lit }))).toEqual({ on: 0, of: 1 });
    expect(litOf(vimSkill("dot")!, undefined)).toEqual({ on: 0, of: 3 });
  });
});

describe("lightsByStage", () => {
  it("has every command once, in course order, under the stage that teaches it", () => {
    const map = lightsByStage({});
    expect(map.map((s) => s.stage.id)).toEqual(VIM_STAGES.map((s) => s.id));
    expect(map.flatMap((s) => s.commands.map((c) => c.skill.id)).sort()).toEqual(VIM_SKILLS.map((s) => s.id).sort());
    expect(map.every((s) => s.learned === 0 && s.met === 0)).toBe(true);
  });

  it("says what is met and what is learned", () => {
    const skills = { undo: note("undo", { know: lit, do: lit }), "change-word": note("change-word", { do: lit }), search: note("search") };
    const [start, move] = lightsByStage(skills);
    // u has both of its lights; ciw has one of three.
    expect([start.met, start.learned]).toEqual([2, 1]);
    expect([move.met, move.learned]).toEqual([1, 0]);
    expect(start.commands.find((c) => c.skill.id === "change-word")).toMatchObject({ met: true, on: 1, of: 3 });
    expect(start.commands.find((c) => c.skill.id === "redo")).toMatchObject({ met: false, on: 0, of: lightsOf(vimSkill("redo")!).length });
  });
});

describe("moreIsDue", () => {
  /** Days as numbers, so that nothing hangs on the time zone. */
  const dayOf = (at: number) => `2026-12-${String(at).padStart(2, "0")}`;
  const due = (id: string, day: number) => ({ [id]: note(id, { review: { ...newVimKnowledge(id, 0).review, due: day } }) });

  it("is true while a command is due today or was due before", () => {
    expect(moreIsDue({ ...due("dot", 30), ...due("undo", 27) }, "2026-12-28", dayOf)).toBe(true);
    expect(moreIsDue(due("undo", 28), "2026-12-28", dayOf)).toBe(true);
    expect(moreIsDue(due("undo", 29), "2026-12-28", dayOf)).toBe(false);
    expect(moreIsDue({}, "2026-12-28", dayOf)).toBe(false);
  });

  it("does not count a command that this copy does not know", () => {
    expect(moreIsDue(due("gone", 20), "2026-12-28", dayOf)).toBe(false);
  });
});

describe("how long the course is", () => {
  it("is said in whole hours", () => {
    expect(inHours(20)).toBe("1 hour");
    // 74 minutes are 1.2 hours, 90 are 1.5, 838 are 13.97.
    expect(inHours(74)).toBe("1 hour");
    expect(inHours(90)).toBe("2 hours");
    expect(inHours(838)).toBe("14 hours");
  });

  it("is what its units take, up to one of them", () => {
    const start = vimUnitsOfStage("start");
    expect(minutesUpTo(start.at(-1)!.id)).toBe(start.reduce((sum, u) => sum + u.minutes, 0));
    expect(minutesUpTo("vim-exam")).toBe(VIM_UNITS.reduce((sum, u) => sum + u.minutes, 0));
  });
});

describe("habitToDrop", () => {
  const met = new Set(["word-forward", "count-move", "append-line"]);

  it("is the slow way seen most often and not dropped yet", () => {
    // 5 - 0 = 5 against 7 - 4 = 3.
    const habits = { "steps-sideways": seen("steps-sideways", 5), "steps-down": seen("steps-down", 7, 4) };
    expect(habitToDrop(habits, met)?.id).toBe("steps-sideways");
  });

  it("needs to have seen it twice: once is a slip", () => {
    expect(habitToDrop({ "steps-sideways": seen("steps-sideways", 1) }, met)).toBeNull();
    expect(habitToDrop({ "steps-sideways": seen("steps-sideways", 2) }, met)?.id).toBe("steps-sideways");
  });

  it("is gone when the short way was taken as often", () => {
    expect(habitToDrop({ "steps-sideways": seen("steps-sideways", 4, 4) }, met)).toBeNull();
    expect(habitToDrop({}, met)).toBeNull();
  });

  it("leaves out a habit whose better way was not met yet, and one that this copy does not know", () => {
    expect(habitToDrop({ "type-the-search": seen("type-the-search", 9), gone: seen("gone", 9) }, met)).toBeNull();
  });

  it("takes the latest of two that were seen as often", () => {
    const habits = { "steps-sideways": seen("steps-sideways", 3, 0, 10), "end-then-append": seen("end-then-append", 3, 0, 20) };
    expect(habitToDrop(habits, met)?.id).toBe("end-then-append");
  });
});
