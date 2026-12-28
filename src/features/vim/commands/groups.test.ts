import { describe, expect, it } from "vitest";
import { VIM_SKILLS } from "@/content/vim/skills";
import { VIM_STAGES } from "@/content/vim/units";
import { groupCommands } from "./groups";

describe("groupCommands", () => {
  it("puts them under the stage that teaches them, in course order", () => {
    const groups = groupCommands(VIM_SKILLS, "stage");
    expect(groups.map((g) => g.title)).toEqual(VIM_STAGES.map((s) => s.title));
    expect(groups.flatMap((g) => g.skills)).toEqual(VIM_SKILLS);
  });

  it("puts each under its kind, with every kind named", () => {
    const groups = groupCommands(VIM_SKILLS, "kind");
    expect(groups.flatMap((g) => g.skills)).toHaveLength(VIM_SKILLS.length);
    for (const g of groups) expect(g.title, g.id).toMatch(/^[A-Z]/);
    expect(new Set(groups.map((g) => g.id)).size).toBe(groups.length);
    // The first thing one needs comes first.
    expect(groups[0].id).toBe("kind-move");
  });

  it("leaves out what is empty", () => {
    const some = VIM_SKILLS.filter((s) => s.id === "undo" || s.id === "search");
    expect(groupCommands(some, "stage").map((g) => g.skills.map((s) => s.id))).toEqual([["undo"], ["search"]]);
    expect(groupCommands([], "kind")).toEqual([]);
  });
});
