import { describe, expect, it } from "vitest";
import { VIM_SKILLS } from "@/content/vim/skills";
import { namesOf } from "./names";

describe("namesOf", () => {
  it("takes the ways of saying a command apart", () => {
    expect(namesOf(":w  :q  :wq  :q!")).toEqual({ names: [":w", ":q", ":wq", ":q!"], note: null });
    expect(namesOf("ciw")).toEqual({ names: ["ciw"], note: null });
    expect(namesOf("h j k l")).toEqual({ names: ["h", "j", "k", "l"], note: null });
    expect(namesOf("W B E")).toEqual({ names: ["W", "B", "E"], note: null });
  });

  it("sets the note in brackets apart, but not a command that ends in one", () => {
    expect(namesOf("Ctrl-r 0 (typing)")).toEqual({ names: ["Ctrl-r 0"], note: "typing" });
    expect(namesOf("P  p (selecting)")).toEqual({ names: ["P", "p"], note: "selecting" });
    expect(namesOf("dt,  cf)  ct\"")).toEqual({ names: ["dt,", "cf)", "ct\""], note: null });
    expect(namesOf("ci(")).toEqual({ names: ["ci("], note: null });
  });

  it("gives every command at least one name, with nothing lost", () => {
    for (const skill of VIM_SKILLS) {
      const { names, note } = namesOf(skill.keys);
      expect(names.length, skill.id).toBeGreaterThan(0);
      const all = names.join("") + (note ? `(${note})` : "");
      expect(all.replace(/\s/g, ""), skill.id).toBe(skill.keys.replace(/\s/g, ""));
    }
  });
});
