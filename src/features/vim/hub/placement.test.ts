import { describe, expect, it } from "vitest";
import { VIM_SKILLS, vimSkill } from "@/content/vim/skills";
import type { VimTask } from "@/content/vim/types";
import { VIM_STAGES, VIM_UNITS, skillsUpTo, vimUnit, vimUnitsOfStage } from "@/content/vim/units";
import { parseKeys } from "@/engine/vim/keys";
import { isReached, startTask } from "@/engine/vim/task";
import { press } from "@/engine/vim/index";
import type { VimEvent, VimKey } from "@/engine/vim/types";
import type { VimTry } from "../types";
import { answerOf, isOver, placementOf, stagesShown, type PlacementAnswer } from "./placement";
import { PLACEMENT } from "./placementTasks";

/** What the box hands over when these keys are pressed on a task. */
function tried(task: VimTask, keys: string, over: Partial<VimTry> = {}): VimTry {
  let state = startTask(task);
  const events: VimEvent[] = [];
  const pressed: VimKey[] = parseKeys(keys);
  for (const key of pressed) {
    const next = press(state, key);
    state = next.state;
    events.push(...next.events);
  }
  return { task, hint: "unaided", reached: isReached(task, state, events), proved: true, keys: pressed, events, helped: false, restarts: 0, waitMs: 0, ms: 0, ...over };
}

const yes: PlacementAnswer = { shown: true, used: [] };
const no: PlacementAnswer = { shown: false, used: [] };

describe("the twelve tasks", () => {
  it("are twelve, in course order, and between them ask for every stage but the last", () => {
    expect(PLACEMENT).toHaveLength(12);
    expect(PLACEMENT.flatMap((p) => p.stages)).toEqual(VIM_STAGES.map((s) => s.id).filter((id) => id !== "master"));
  });

  it.each(PLACEMENT.map((p) => [p.stages.join(" and "), p] as const))("%s: every answer we give reaches the goal and counts", (_name, { task, stages }) => {
    for (const keys of [task.best, ...(task.also ?? [])]) {
      const t = tried(task, keys);
      expect(t.reached, keys).toBe(true);
      expect(t.events.some((e) => e.type === "command" && e.unknown), keys).toBe(false);
      expect(answerOf(t).shown, keys).toBe(true);
    }
    // It is about its own stage, and asks for nothing that is taught later.
    const last = vimUnitsOfStage(stages[stages.length - 1]).at(-1)!;
    for (const id of task.skills) expect(skillsUpTo(last.id), id).toContain(id);
    expect(vimUnitsOfStage(stages[0]).flatMap((u) => u.teaches)).toContain(task.skills[0]);
  });

  it("ask at the start for a word and for a whole line, so that nobody who knows one of them skips the other", () => {
    expect(answerOf(tried(PLACEMENT[0].task, PLACEMENT[0].task.best)).used).toEqual(expect.arrayContaining(["change-word", "delete-line"]));
  });

  it("say the goal and never a key", () => {
    for (const { task } of PLACEMENT) {
      expect(task.say).toMatch(/[.!]$/);
      expect(task.say).not.toMatch(/`|Esc|Ctrl|press/i);
      for (const line of task.start.split("\n")) expect([...line].length).toBeLessThanOrEqual(61);
    }
  });

  // The long ways that somebody would take who has not met the stage yet.
  it.each([
    ["start", "hhhhxxxxxxxxilovely<Esc>jdd"],
    ["move", "jjjjjjjjjlllllllllllllllllllllx"],
    ["type", "0iMy <Esc>$a.<Esc>0iPets<CR><Esc>"],
    ["grammar", "xxxxxxxjddddxxxxxxx"],
    ["aim", "xxxxxxxxxxxxxxxxxxxxxxxxxxxx"],
    ["objects", 'f"lct"hello<Esc>'],
    ["visual", "I# <Esc>j.j.j.j.j."],
  ])("%s: the long way round does not count", (stage, keys) => {
    const { task } = PLACEMENT.find((p) => p.stages.includes(stage as never))!;
    expect(answerOf(tried(task, keys)).shown).toBe(false);
  });
});

describe("answerOf", () => {
  const { task } = PLACEMENT[0];

  it("names the commands that were used, and only those of a try that counts", () => {
    expect(answerOf(tried(task, task.best)).used).toEqual(expect.arrayContaining(["change-word", "esc"]));
    expect(answerOf(tried(task, task.best, { helped: true }))).toEqual(no);
    expect(answerOf(tried(task, "", { reached: false }))).toEqual(no);
  });

  it("does not mind that somebody began again: it asks what they can do", () => {
    expect(answerOf(tried(task, task.best, { restarts: 2 })).shown).toBe(true);
  });
});

describe("isOver", () => {
  it("ends after two misses in a row, so that nobody sits through what they have not learned", () => {
    expect(isOver([])).toBe(false);
    expect(isOver([no])).toBe(false);
    expect(isOver([no, yes, no])).toBe(false);
    expect(isOver([yes, yes, no, no])).toBe(true);
  });

  it("ends after the twelfth task", () => {
    expect(isOver(Array.from({ length: 11 }, () => yes))).toBe(false);
    expect(isOver(Array.from({ length: 12 }, () => yes))).toBe(true);
  });
});

describe("placementOf", () => {
  it("opens at the first unit when nothing was shown, and marks nothing", () => {
    expect(placementOf([no, no])).toEqual({ stages: [], met: [], unit: vimUnit("vim-modes") });
    expect(placementOf([])).toEqual({ stages: [], met: [], unit: vimUnit("vim-modes") });
  });

  it("opens at the first stage that was not shown, and marks all commands before it", () => {
    // start, move and type were shown, grammar was not: 8 + 8 + 5 = 21 units come before it.
    const place = placementOf([yes, yes, yes, no, no]);
    expect(place.stages).toEqual(["start", "move", "type"]);
    expect(place.unit.id).toBe("vim-delete-move");
    expect(place.unit.number).toBe(22);
    expect(place.met).toEqual(["start", "move", "type"].flatMap((id) => vimUnitsOfStage(id as never).flatMap((u) => u.teaches)));
  });

  it("goes back for a stage that was missed, and still marks what was used after it", () => {
    const place = placementOf([yes, no, { shown: true, used: ["append-line", "insert"] }, no, no]);
    expect(place.unit.id).toBe("vim-words");
    expect(place.stages).toEqual(["start", "type"]);
    expect(place.met).toEqual([...vimUnitsOfStage("start").flatMap((u) => u.teaches), "append-line"]);
  });

  it("sends somebody who can do all of it to the last stage", () => {
    const place = placementOf(Array.from({ length: 12 }, () => yes));
    expect(place.unit.id).toBe(vimUnitsOfStage("master")[0].id);
    expect(place.stages).toHaveLength(13);
    expect(place.met).toEqual(skillsUpTo(VIM_UNITS[place.unit.number - 2].id));
    for (const id of place.met) expect(vimSkill(id), id).toBeDefined();
    expect(new Set(place.met).size).toBe(place.met.length);
    expect(place.met.length).toBeLessThan(VIM_SKILLS.length);
  });

  it("counts both stages of a task that stands for two", () => {
    expect(stagesShown(Array.from({ length: 10 }, () => yes)).slice(-2)).toEqual(["travel", "shape"]);
  });
});
