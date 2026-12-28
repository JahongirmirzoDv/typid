import { describe, expect, it } from "vitest";
import { loadPool } from "@/content/vim/pool";
import { VIM_STAGES, unitOfSkill } from "@/content/vim/units";
import type { VimPool, VimStageId } from "@/content/vim/types";
import { VIM_MODES } from "./catalog";
import { FIRST_STAGES, GOLF_HOLES, HUB_GROUPS, MODE_WANTS, isOpen, stagesFor, unitThatOpens, wantedTasks } from "./wants";

const pools = Object.fromEntries(await Promise.all(VIM_STAGES.map(async ({ id }) => [id, await loadPool(id)] as const))) as Record<VimStageId, VimPool>;
const everything = VIM_STAGES.flatMap(({ id }) => pools[id].tasks);
const poolOf = (mode: keyof typeof MODE_WANTS) => wantedTasks(mode, (MODE_WANTS[mode].stages ?? VIM_STAGES.map((s) => s.id)).flatMap((id) => pools[id].tasks));

describe("what a mode takes from the pools", () => {
  it("finds at least one round of tasks for every mode that lives on them", () => {
    for (const mode of ["review", "edit", "dot", "rescue", "macro", "lines"] as const) expect(poolOf(mode).length, mode).toBeGreaterThanOrEqual(20);
  });

  it("gives Make the edit only texts that change, and ends in Normal mode", () => {
    for (const task of poolOf("edit")) {
      expect(task.start.replace("▮", ""), task.id).not.toBe(task.goal.replace("▮", ""));
      expect([task.mode, task.quit, task.before], task.id).toEqual([undefined, undefined, undefined]);
    }
  });

  it("gives Get unstuck only tasks that start in trouble", () => {
    for (const task of poolOf("rescue")) expect(task.before, task.id).toBeTruthy();
  });

  it("gives the Dot drill only tasks for the dot", () => {
    for (const task of poolOf("dot")) expect(task.skills, task.id).toContain("dot");
  });

  it("has twelve golf holes that exist, and keeps them out of every other mode", () => {
    expect(new Set(GOLF_HOLES).size).toBe(12);
    const ids = new Set(everything.map((t) => t.id));
    for (const id of GOLF_HOLES) expect(ids.has(id), id).toBe(true);
    for (const mode of ["review", "edit", "dot", "lines", "macro"] as const) for (const task of poolOf(mode)) expect(GOLF_HOLES, mode).not.toContain(task.id);
    expect(poolOf("golf").map((t) => t.id)).toEqual(GOLF_HOLES);
  });
});

describe("which pools to load", () => {
  it("takes the first two stages for somebody new", () => {
    expect(FIRST_STAGES).toEqual(["start", "move"]);
    expect(stagesFor("edit", new Set())).toEqual(["start", "move"]);
    expect(stagesFor("dot", new Set())).toEqual(["start", "move"]);
  });

  it("takes the stages with a command that was met, in course order", () => {
    expect(stagesFor("edit", new Set(["star", "insert", "dot"]))).toEqual(["start", "search"]);
  });

  it("takes the one stage of a mode that is about one thing", () => {
    expect(stagesFor("macro", new Set())).toEqual(["macros"]);
    expect(stagesFor("lines", new Set(["insert"]))).toEqual(["ex"]);
    expect(stagesFor("rescue", new Set(["star"]))).toEqual(["start"]);
    expect(stagesFor("golf", new Set())).toEqual(["master"]);
  });

  it("needs none for the modes that have no tasks from a pool", () => {
    expect(stagesFor("free", new Set(["insert"]))).toEqual([]);
    expect(stagesFor("job", new Set(["insert"]))).toEqual([]);
  });
});

describe("the unit that opens a mode", () => {
  it("is the one that teaches its first command", () => {
    expect(unitThatOpens("dot")?.id).toBe("vim-first-win");
    expect(unitThatOpens("macro")?.id).toBe("vim-record");
    expect(unitThatOpens("lines")?.id).toBe("vim-swap-text");
    expect(unitThatOpens("rescue")?.id).toBe("vim-rescue");
    expect(unitThatOpens("hop")?.id).toBe("vim-words");
    // The first job asks for more than one line at a time.
    expect(unitThatOpens("job")?.id).toBe(unitOfSkill("count-operator")!.id);
  });

  it("is none for the box and the daily edit, which are open to all", () => {
    expect(isOpen("free", new Set())).toBe(true);
    expect(isOpen("daily", new Set())).toBe(true);
    expect(isOpen("macro", new Set(["insert"]))).toBe(false);
    expect(isOpen("macro", new Set(["record"]))).toBe(true);
  });
});

it("the hub shows every mode once, in three groups", () => {
  expect(HUB_GROUPS).toHaveLength(3);
  expect(HUB_GROUPS.flatMap((g) => g.modes).toSorted()).toEqual(VIM_MODES.map((m) => m.id).toSorted());
});
