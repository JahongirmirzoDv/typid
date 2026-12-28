import { describe, expect, it } from "vitest";
import { vimUnitSteps } from "@/content/vim/index";
import { loadPool } from "@/content/vim/pool/index";
import type { VimPool, VimQuestion, VimStep, VimTask } from "@/content/vim/types";
import { VIM_UNITS, skillsUpTo, vimUnitsOfStage } from "@/content/vim/units";
import { createRng } from "@/engine/rng";
import { checkAfter, itemKey, nextCheck, stagesOf } from "./secondCheck";

type Check = Extract<VimStep, { kind: "check" }>;
const checkOf = (id: string) => vimUnitSteps(id)!.steps.at(-1) as Check;

const task = (say: string, ...skills: string[]): VimTask & { id: string } => ({ id: say, say, start: "", goal: "", best: "", skills });
const question = (ask: string, ...skills: string[]): VimQuestion => ({ ask, choices: [], answer: 0, why: "", skills });

const first = {
  tasks: [task("w1", "word-forward"), task("w2", "word-forward", "delete-char"), task("b1", "word-back")],
  questions: [question("q1", "word-end")],
};
const pool: VimPool = {
  tasks: [
    task("p-w1", "word-forward"),
    task("p-w2", "word-forward", "delete-char"),
    task("p-w-later", "word-forward", "delete-move"),
    task("p-b1", "word-back"),
    task("p-e1", "word-end"),
  ],
  questions: [question("pq-b", "word-back"), question("pq-e", "word-end"), question("pq-later", "word-end", "delete-move")],
};
const allowed = new Set(skillsUpTo("vim-words"));
const pick = (seed: string, used: ReadonlySet<string> = new Set(), from: VimPool[] = [pool]) => nextCheck(first, { pools: from, allowed, used, rng: createRng(seed) });

describe("the check after one that was not passed", () => {
  it("asks for the same commands with other tasks, and for nothing that comes later", () => {
    for (const seed of ["a", "b", "c", "d"]) {
      const next = pick(seed);
      expect(next.tasks.map((t) => t.say).toSorted()).toEqual(["p-b1", "p-w1", "p-w2"]);
      expect(next.questions.map((q) => q.ask)).toEqual(["pq-e"]);
    }
  });

  it("comes in a new order, the same for the same seed", () => {
    const orders = new Set(["a", "b", "c", "d", "e", "f"].map((seed) => pick(seed).tasks.map((t) => t.say).join()));
    expect(orders.size).toBeGreaterThan(1);
    expect(pick("a")).toEqual(pick("a"));
  });

  it("takes what was not seen yet first, then something near, then the old task", () => {
    // Both tasks for w were seen in the second check: one for another command of the unit stands in for one of them.
    const says = pick("a", new Set(["p-w1", "p-w2"])).tasks.map((t) => t.say);
    expect(says).toContain("p-b1");
    expect(says).toContain("p-e1");
    expect(new Set(says).size).toBe(3);
    // Nothing could be loaded: the same tasks again, so that nobody is locked out.
    const old = pick("a", new Set(), []);
    expect(old.tasks.map((t) => t.say).toSorted()).toEqual(["b1", "w1", "w2"]);
    expect(old.questions.map((q) => q.ask)).toEqual(["q1"]);
  });
});

describe("questions that only make sense in one unit", () => {
  const about = (ask: string, unit: string, ...skills: string[]): VimQuestion => ({ ...question(ask, ...skills), about: unit });
  const own = { tasks: [], questions: [about("ssh1", "vim-at-work", "save-quit"), about("ssh2", "vim-at-work", "clipboard")] };
  const from: VimPool = { tasks: [], questions: [question("plain", "save-quit"), about("ssh3", "vim-at-work", "help"), about("ssh4", "vim-at-work", "save-quit"), about("other", "vim-files", "save-quit")] };
  const next = (check: typeof own, used: readonly string[] = []) =>
    nextCheck(check, { pools: [from], allowed: new Set(["save-quit", "clipboard", "help"]), used: new Set(used), rng: createRng("a") }).questions.map((q) => q.ask).toSorted();

  it("come back for that unit alone", () => {
    expect(next(own)).toEqual(["ssh3", "ssh4"]);
    expect(next({ tasks: [], questions: [question("q", "save-quit")] })).toEqual(["plain"]);
    // All were asked: the same ones once more, and not a plain one about :q.
    expect(next(own, ["ssh1\n", "ssh2\n", "ssh3\n", "ssh4\n"])).toEqual(["ssh3", "ssh4"]);
  });

  it("are found with the unit's own stage", () => {
    expect(stagesOf(own, "master")).toEqual(["master"]);
  });
});

describe("the check after some that were done", () => {
  const after = (done: number) => checkAfter(first, done, { pools: [pool], allowed, seed: "vim-words" });

  it("is the one of the unit the first time, and another one each time after that", () => {
    expect(after(0)).toBe(first);
    expect(after(1).tasks.map(itemKey).toSorted()).toEqual(["p-b1", "p-w1", "p-w2"]);
    // Everything about w was used up: what is left of the unit comes first.
    expect(after(2).tasks.map(itemKey)).toContain("p-e1");
  });

  it("is the same again after a reload", () => {
    expect(after(2)).toEqual(after(2));
  });
});

describe("in the course", () => {
  it("knows the stages whose pools an exam or a review needs", () => {
    expect(stagesOf(checkOf("vim-quotes"), "objects")).toEqual(["objects"]);
    expect(stagesOf(checkOf("vim-exam"), "master").length).toBeGreaterThan(4);
  });

  it("gives every unit a second check of the same size, nearly all of it new, and only commands that were taught", async () => {
    for (const unit of VIM_UNITS) {
      const check = checkOf(unit.id);
      const pools = await Promise.all(stagesOf(check, unit.stage).map(loadPool));
      const own = new Set([...skillsUpTo(unit.id), ...check.tasks.flatMap((t) => t.skills), ...(unit.kind === "checkpoint" ? vimUnitsOfStage(unit.stage).flatMap((u) => u.teaches) : [])]);
      const next = nextCheck(check, { pools, allowed: own, used: new Set(), rng: createRng(unit.id) });
      expect(next.tasks.length, unit.id).toBe(check.tasks.length);
      expect(next.questions.length, unit.id).toBe(check.questions?.length ?? 0);
      expect(new Set(next.tasks).size, unit.id).toBe(next.tasks.length);
      expect(new Set(next.questions).size, unit.id).toBe(next.questions.length);
      for (const t of next.tasks) for (const s of t.skills) expect(own.has(s), `${unit.id}: ${t.say} needs ${s}`).toBe(true);
      const repeated = next.tasks.filter((t) => check.tasks.includes(t)).length + next.questions.filter((q) => check.questions?.includes(q)).length;
      expect(repeated, unit.id).toBeLessThanOrEqual(2);
    }
  });
});
