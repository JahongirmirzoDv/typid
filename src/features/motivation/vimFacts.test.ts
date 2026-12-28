import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { VIM_SKILLS, lightsOf } from "@/content/vim/skills";
import { VIM_UNITS } from "@/content/vim/units";
import { newVimKnowledge, type VimKnowledge } from "@/engine/vimSkill";
import { setValue, wipeData } from "@/store/db";
import { mergeUnit, type Progress } from "@/store/progress";
import { NO_VIM } from "./totals";
import { loadVim } from "./vimData";
import { vimFacts } from "./vimFacts";

const NOON = Date.UTC(2026, 11, 28, 12);
const passed = (ids: readonly string[], checkPassed = true): Progress["units"] =>
  Object.fromEntries(ids.map((id) => [id, mergeUnit(undefined, { stars: 1, checkPassed, accuracy: 90, wpm: 0, at: NOON })]));
const on = { streak: 3, lastDay: "2026-12-28", lit: true };
/** A note with all the lights the command can earn, but for those left out. */
function learned(id: string, over: Partial<VimKnowledge> = {}): VimKnowledge {
  const lights = lightsOf(VIM_SKILLS.find((s) => s.id === id)!);
  const lit = Object.fromEntries(lights.map((light) => [light, on]));
  return { ...newVimKnowledge(id, NOON), ...lit, ...over };
}

const CHECKS = VIM_UNITS.filter((u) => u.kind === "checkpoint").map((u) => u.id);

describe("vimFacts", () => {
  it("finds nothing for somebody who has only typed", () => {
    expect(vimFacts(passed(["home-fj", "mastery-final-exam"]), [])).toEqual(NO_VIM);
  });

  it("counts the units and the checks that were passed", () => {
    expect(vimFacts(passed(["vim-modes", "vim-hjkl", "vim-start-check", "home-fj"]), [])).toEqual({ ...NO_VIM, units: 3, checks: 1 });
  });

  it("does not count one that was tried and not passed, or that is no longer there", () => {
    expect(vimFacts({ ...passed(["vim-modes"], false), ...passed(["vim-gone"]) }, [])).toEqual(NO_VIM);
  });

  it("knows when every check is passed, and the exam apart from them", () => {
    expect(vimFacts(passed(CHECKS), [])).toEqual({ ...NO_VIM, units: 13, checks: 13, allChecks: true });
    expect(vimFacts(passed(CHECKS.slice(1)), []).allChecks).toBe(false);
    expect(vimFacts(passed(["vim-exam"]), [])).toEqual({ ...NO_VIM, units: 1, exam: true });
  });

  it("counts the commands that have every light they can earn", () => {
    const cards = VIM_SKILLS.find((s) => s.cards)!.id;
    const notes = [
      learned("hjkl"),
      // Only asked about: Know is all there is.
      learned(cards),
      learned("find", { choose: newVimKnowledge("find", NOON).choose }),
      newVimKnowledge("undo", NOON),
      { ...learned("hjkl"), id: "no-such-command" },
    ];
    expect(vimFacts({}, notes).commands).toBe(2);
  });
});

describe("loadVim", () => {
  beforeEach(wipeData);

  it("reads the notes, and passes over one that is damaged", async () => {
    await setValue("vim.skill.hjkl", learned("hjkl"), NOON);
    await setValue("vim.skill.undo", { id: "undo", know: "yes" }, NOON);
    await setValue("vim.daily", {}, NOON);
    expect(await loadVim(passed(["vim-modes"]))).toEqual({ ...NO_VIM, units: 1, commands: 1 });
  });

  it("finds nothing where nothing is stored", async () => {
    expect(await loadVim(passed(["home-fj"]))).toEqual(NO_VIM);
  });
});
