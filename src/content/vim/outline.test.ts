import { describe, expect, it } from "vitest";
import { UNIT_LIST } from "@/content/curriculum/meta";
import { VIM_SKILLS, lightsOf, vimSkill } from "./skills";
import { VIM_STAGES, VIM_UNITS, skillsUpTo, unitOfSkill, vimUnitsOfStage } from "./units";

describe("the outline of the Vim course", () => {
  it("has stages with units, and one check at the end of each", () => {
    for (const stage of VIM_STAGES) {
      const units = vimUnitsOfStage(stage.id);
      expect(units.length, stage.id).toBeGreaterThanOrEqual(4);
      expect(units.filter((u) => u.kind === "checkpoint" || u.kind === "exam").map((u) => u.id)).toEqual([units.at(-1)!.id]);
      expect(stage.after).toMatch(/^You can /);
    }
  });

  it("gives units ids of their own that no typing unit has", () => {
    const ids = VIM_UNITS.map((u) => u.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^vim-[a-z]+(-[a-z]+)*$/);
    for (const unit of UNIT_LIST) expect(unit.id.startsWith("vim-")).toBe(false);
  });

  it("teaches every skill once, and in the order of the list", () => {
    expect(VIM_UNITS.flatMap((u) => u.teaches)).toHaveLength(VIM_SKILLS.length);
    expect(new Set(VIM_UNITS.flatMap((u) => u.teaches))).toEqual(new Set(VIM_SKILLS.map((s) => s.id)));
    for (const skill of VIM_SKILLS) expect(unitOfSkill(skill.id), skill.id).toBeDefined();
    const stageOf = VIM_SKILLS.map((s) => VIM_STAGES.findIndex((x) => x.id === unitOfSkill(s.id)!.stage));
    expect(stageOf).toEqual([...stageOf].sort((a, b) => a - b));
  });

  it("can tell which commands the practice box must know", () => {
    for (const skill of VIM_SKILLS) expect(Boolean(skill.match) !== Boolean(skill.cards), skill.id).toBe(true);
  });

  it("knows what a unit may ask for", () => {
    expect(skillsUpTo("vim-hjkl")).toEqual(["insert", "esc", "hjkl"]);
    expect(skillsUpTo("vim-visual-lines")).toContain("indent-line");
    expect(skillsUpTo("nothing")).toEqual([]);
  });

  it("lets a learner add, delete and move a line before the first stage ends", () => {
    const start = vimUnitsOfStage("start").map((u) => u.id);
    expect(start.slice(start.indexOf("vim-rescue"))).toEqual(["vim-rescue", "vim-lines", "vim-save-quit", "vim-start-check"]);
    expect(VIM_UNITS.find((u) => u.id === "vim-lines")!.teaches).toEqual(["open-below", "delete-line", "paste"]);
    // The older units go on from there.
    expect(VIM_UNITS.find((u) => u.id === "vim-open-lines")!.teaches).toEqual(["open-above"]);
    expect(VIM_UNITS.find((u) => u.id === "vim-delete-lines")!.teaches).toEqual(["count-operator", "delete-lines-move"]);
    expect(VIM_UNITS.find((u) => u.id === "vim-copy")!.teaches).toEqual(["copy-line", "copy-move", "paste-before"]);
  });

  it("has lights that a learner can reach", () => {
    expect(lightsOf(vimSkill("dot")!)).toEqual(["know", "do", "choose"]);
    expect(lightsOf(vimSkill("undo")!)).toEqual(["know", "do"]);
    expect(lightsOf(vimSkill("help")!)).toEqual(["know"]);
    expect(lightsOf(vimSkill("insert-delete-word")!)).toEqual(["know"]);
  });

  // Each line of a ":" or "/" command, and which of these skills it uses.
  const LINES: Record<string, { yes: string[]; no: string[] }> = {
    "substitute-flag-g": {
      yes: ["s/cat/dog/g", "%s/a/b/g", "3,8s#a/b#c#g", "s/a/b/gi", ".,$s/a\\/b/c/g", "'<,'>s/a//g"],
      no: ["s/cat/dog", "s/a/bag", "s/a/b/", "%s/big/bag/", "s/a/b/i"],
    },
    "substitute-groups": {
      yes: ["s/a/&&/", "s/\\(a\\)b/\\1/", "%s/, /,\\r/g", "s/x/[&]/"],
      no: ["s/&/and/", "s/a/\\&/", "s/a/b/&", "s/\\(a\\)/b/"],
    },
    ranges: { yes: ["3,8d", ".,$s/a/b/", "'a,.d", "-2,.d", "3,8y", "3,8norm Ax", "5;+2d"], no: ["%s/a/b/", "'<,'>s/a/b/", "s/a,b/c/", "3d", "g/a,b/d"] },
    "substitute-all": { yes: ["%s/a/b/"], no: ["s/%/x/", "3,8s/a/b/"] },
    "range-selection": { yes: ["'<,'>s/a/b/", "'<,'>sort"], no: ["3,8s/a/b/"] },
    "search-patterns": { yes: ["^the", "end$", "\\<cat\\>", "\\vcat+", "a.*b", "[0-9]", "\\cthe"], no: ["index.html", "3.50", "$5", "the", "a*b"] },
    "macro-lines": { yes: ["%norm @a", "g/x/norm 3@a", "'<,'>normal @q"], no: ["%norm A@school.org", "g/@param/d", "%norm Ax"] },
  };
  it.each(Object.entries(LINES))("knows a use of %s from the line alone", (id, { yes, no }) => {
    const fits = (line: string) => vimSkill(id)!.match!.some((m) => m.line!.test(line));
    expect(yes.filter((l) => !fits(l))).toEqual([]);
    expect(no.filter(fits)).toEqual([]);
  });

  it("sees :norm behind :g only where it is the command", () => {
    const line = vimSkill("normal")!.match![1].line!;
    expect(["g/x/norm Ax", "v/a\\/b/normal dd", "%g/x/ norm x"].every((l) => line.test(l))).toBe(true);
    expect(["g/normal/d", "g/x/d", "v/norm/s/a/b/"].some((l) => line.test(l))).toBe(false);
  });
});
