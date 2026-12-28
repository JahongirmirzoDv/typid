import { describe, expect, it } from "vitest";
import { vimUnitSteps } from "@/content/vim/index";
import type { VimQuestion, VimStep, VimTask } from "@/content/vim/types";
import { VIM_UNITS, vimUnit } from "@/content/vim/units";
import type { VimDone } from "../scoring";
import { allDone, checkRow, entriesOf, ownSkills, restSkipped } from "./steps";

const tasks = Array.from({ length: 10 }, (_, i) => ({ say: `task ${i}` }) as VimTask);
const questions = Array.from({ length: 4 }, (_, i) => ({ ask: `question ${i}` }) as VimQuestion);
const shape = (t: number, q: number) =>
  checkRow({ tasks: tasks.slice(0, t), questions: questions.slice(0, q) })
    .map((item) => (item.kind === "task" ? "t" : "q"))
    .join("");

describe("checkRow", () => {
  it("spreads the questions between the tasks, and keeps the order of both", () => {
    // 5 tasks and 2 questions: after 5/3 = 1.7 and 10/3 = 3.3 tasks, so after the 2nd and the 3rd.
    expect(shape(5, 2)).toBe("ttqtqtt");
    // 6 and 2: after 6/3 = 2 and 12/3 = 4 tasks.
    expect(shape(6, 2)).toBe("ttqttqtt");
    // 10 and 4: after 2, 4, 6 and 8 tasks.
    expect(shape(10, 4)).toBe("ttqttqttqttqtt");
    const row = checkRow({ tasks: tasks.slice(0, 5), questions: questions.slice(0, 2) });
    expect(row.flatMap((i) => (i.kind === "task" ? [i.task.say] : []))).toEqual(["task 0", "task 1", "task 2", "task 3", "task 4"]);
    expect(row.flatMap((i) => (i.kind === "question" ? [i.question.ask] : []))).toEqual(["question 0", "question 1"]);
  });

  it("takes a check with tasks only, or with questions only", () => {
    expect(shape(3, 0)).toBe("ttt");
    expect(shape(0, 3)).toBe("qqq");
  });
});

const base = { id: "vim-x.1", title: "", instruction: "" };
const done = (kind: VimDone["kind"], ms = 0): VimDone => ({ kind, finished: true, right: true, ms });

describe("what is kept of a step", () => {
  const work = { ...base, kind: "do", hint: "prompted", tasks: tasks.slice(0, 3) } as VimStep;

  it("is one entry for each task, question and note, and one for a step with nothing to get right", () => {
    expect(entriesOf(work)).toBe(3);
    expect(entriesOf({ ...base, kind: "check", tasks: tasks.slice(0, 5), questions: questions.slice(0, 2) })).toBe(7);
    expect(entriesOf({ ...base, kind: "read", blocks: [] })).toBe(1);
  });

  it("counts what was left out as not finished", () => {
    expect(restSkipped(work, [done("task", 9)])).toEqual([
      done("task", 9),
      { kind: "task", finished: false, right: false, ms: 0 },
      { kind: "task", finished: false, right: false, ms: 0 },
    ]);
    const check = { ...base, kind: "check", tasks: tasks.slice(0, 1), questions: questions.slice(0, 1) } as VimStep;
    expect(restSkipped(check, []).map((d) => d.kind)).toEqual(["task", "question"]);
    // Nobody has to read or watch.
    expect(restSkipped({ ...base, kind: "watch", start: "", beats: [] }, [])).toEqual([]);
  });

  it("is put together in the order of the steps", () => {
    const steps = [work, { ...work, id: "vim-x.2" }];
    expect(allDone(steps, { "vim-x.2": [done("task", 2)], "vim-x.1": [done("task", 1)], gone: [done("task", 3)] }).map((d) => d.ms)).toEqual([1, 2]);
  });
});

describe("the commands of a unit", () => {
  it("are those it teaches, and for the check of a stage those of the whole stage", () => {
    expect(ownSkills(vimUnit("vim-first-win")!)).toEqual(["change-word", "dot"]);
    expect(ownSkills(vimUnit("vim-start-check")!)).toEqual(["insert", "esc", "hjkl", "delete-char", "append", "undo", "change-word", "dot", "cancel", "redo", "save-quit"]);
    expect(ownSkills(vimUnit("vim-exam")!)).toEqual([]);
  });
});

describe("the course", () => {
  it("has a check as the last step of every unit, and only there", () => {
    for (const { id } of VIM_UNITS) {
      const kinds = vimUnitSteps(id)!.steps.map((s) => s.kind);
      expect(kinds.indexOf("check"), id).toBe(kinds.length - 1);
    }
  });
});
