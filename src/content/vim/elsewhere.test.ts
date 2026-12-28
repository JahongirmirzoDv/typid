import { describe, expect, it } from "vitest";
import { ELSEWHERE, ELSEWHERE_AS_OF, elsewhereOf } from "./elsewhere";
import { vimUnitSteps } from "./index";
import { vimSkill } from "./skills";
import { VIM_UNITS } from "./units";

describe("what is different in other editors", () => {
  it("is said of commands the course has, in one or two short sentences", () => {
    for (const note of ELSEWHERE) {
      for (const id of note.skills) expect(vimSkill(id), id).toBeDefined();
      expect(note.says, note.skills[0]).toMatch(/^[A-Z`].*\.$/);
      expect(note.says.length, note.says).toBeLessThanOrEqual(190);
      // The heading says when it was checked.
      expect(note.says).not.toMatch(/\b20\d\d\b/);
    }
    expect(ELSEWHERE_AS_OF).toBe("as of December 2026");
  });

  it("names every command that the Vim extension of VS Code does not have", () => {
    const missing = ELSEWHERE.filter((n) => n.editor === "VS Code" && n.missing).flatMap((n) => n.skills);
    expect(missing.toSorted()).toEqual(["global", "global-not", "help", "many-files"]);
    expect(elsewhereOf("many-files").map((n) => n.editor)).toEqual(["VS Code", "JetBrains editors"]);
    expect(elsewhereOf("delete-line")).toEqual([]);
  });

  it("stands in the lesson of each of these commands too", () => {
    const cards = VIM_UNITS.flatMap((u) => (vimUnitSteps(u.id)?.steps ?? []).flatMap((s) => (s.kind === "read" ? s.blocks.map((b) => ({ unit: u, b })) : [])));
    const said = cards.flatMap(({ unit, b }) => (b.type === "elsewhere" ? [{ unit: unit.id, skill: b.skill }] : []));
    for (const { skill } of said) expect(elsewhereOf(skill), skill).not.toEqual([]);
    expect(said).toEqual(
      expect.arrayContaining([
        { unit: "vim-global", skill: "global" },
        { unit: "vim-normal-lines", skill: "normal" },
        { unit: "vim-help", skill: "help" },
        { unit: "vim-files", skill: "many-files" },
        { unit: "vim-swap-some", skill: "substitute-flags" },
      ]),
    );
    // One note is said once, however many commands it is about.
    for (const note of ELSEWHERE) expect(said.filter(({ skill }) => note.skills.includes(skill)).length, note.skills[0]).toBe(1);
  });
});
