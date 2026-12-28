import { describe, expect, it } from "vitest";
import { VIM_UNITS, vimUnitsOfStage } from "@/content/vim/units";
import { nextUnitFor, unitAfter } from "./next";

const NONE: ReadonlySet<string> = new Set();
const placed = (...stages: string[]): ReadonlySet<string> => new Set(stages);
const ids = (stage: "start" | "master") => vimUnitsOfStage(stage).map((u) => u.id);

describe("nextUnitFor", () => {
  it("is the first unit for somebody new", () => {
    expect(nextUnitFor(NONE, NONE)?.id).toBe("vim-modes");
  });

  it("follows the course for a learner who goes through it", () => {
    for (let n = 1; n < VIM_UNITS.length; n++) {
      const done = new Set(VIM_UNITS.slice(0, n).map((u) => u.id));
      expect(nextUnitFor(done, NONE)?.id).toBe(VIM_UNITS[n].id);
    }
    expect(nextUnitFor(new Set(VIM_UNITS.map((u) => u.id)), NONE)).toBeNull();
  });

  it("passes over the stages that the placement found known, with their checks", () => {
    expect(nextUnitFor(NONE, placed("start", "move"))?.id).toBe("vim-append");
    // The next unit is finished: on from there, not back to the first.
    expect(nextUnitFor(new Set(["vim-append"]), placed("start", "move"))?.id).toBe("vim-open-lines");
  });

  it("does not mind a stage the course no longer has", () => {
    expect(nextUnitFor(NONE, placed("gone"))?.id).toBe("vim-modes");
  });

  it("offers the check of a stage once its units are done", () => {
    expect(nextUnitFor(new Set(ids("start").slice(0, -1)), NONE)?.id).toBe("vim-start-check");
  });

  it("passes over a stage whose check is passed", () => {
    expect(nextUnitFor(new Set(["vim-start-check"]), NONE)?.id).toBe("vim-words");
    expect(nextUnitFor(new Set(["vim-start-check", "vim-words"]), NONE)?.id).toBe("vim-line-ends");
  });
});

describe("a unit that came later", () => {
  const old = VIM_UNITS.filter((u) => !u.added).map((u) => u.id);

  it("does not call back somebody who is past it", () => {
    expect(nextUnitFor(new Set(old), NONE)).toBeNull();
    expect(nextUnitFor(new Set(old.filter((id) => id !== "vim-exam")), NONE)?.id).toBe("vim-exam");
    expect(unitAfter("vim-exam", new Set(old), NONE)).toBeNull();
    expect(unitAfter("vim-habits", new Set(["vim-habits"]), NONE)?.id).toBe("vim-real-text");
  });

  it("comes in its turn for everybody else", () => {
    const upToHelp = VIM_UNITS.slice(0, VIM_UNITS.findIndex((u) => u.id === "vim-help") + 1).map((u) => u.id);
    expect(nextUnitFor(new Set(upToHelp), NONE)?.id).toBe("vim-at-work");
    expect(unitAfter("vim-help", new Set(upToHelp), NONE)?.id).toBe("vim-at-work");
  });
});

describe("unitAfter: where a finished unit leads", () => {
  const after = (id: string, completed: Iterable<string>, known = NONE) => unitAfter(id, new Set(completed), known)?.id ?? null;

  it("is the next one that is not learned, also when earlier ones are left", () => {
    expect(after("vim-modes", ["vim-modes"])).toBe("vim-hjkl");
    expect(after("vim-quotes", ["vim-quotes", "vim-brackets"])).toBe("vim-blocks");
  });

  it("jumps over a stage whose check is passed, and over one that the placement found known", () => {
    expect(after("vim-modes", ["vim-modes", "vim-start-check"])).toBe("vim-words");
    expect(after("vim-start-check", ["vim-start-check"], placed("move"))).toBe("vim-append");
  });

  it("goes back to what is left after the end of the course", () => {
    const checks = VIM_UNITS.filter((u) => u.kind === "checkpoint" && u.stage !== "move").map((u) => u.id);
    expect(after("vim-exam", [...checks, ...ids("master")])).toBe("vim-words");
    expect(after("vim-exam", VIM_UNITS.map((u) => u.id))).toBeNull();
  });
});
