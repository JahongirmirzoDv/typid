import { describe, expect, it } from "vitest";
import { VIM_SKILLS } from "@/content/vim/skills";
import { MORE_WORDS } from "./moreWords";
import { searchCommands } from "./search";

const find = (query: string) => searchCommands(VIM_SKILLS, query).map((s) => s.id);
const first = (query: string) => find(query)[0];

describe("searchCommands", () => {
  it("gives them all, in course order, while nothing is typed", () => {
    expect(find("")).toEqual(VIM_SKILLS.map((s) => s.id));
    expect(find("   ")).toHaveLength(VIM_SKILLS.length);
  });

  it("finds a command by its keys, small and capital letters apart", () => {
    expect(first("ciw")).toBe("change-word");
    expect(first("D")).toBe("delete-to-end");
    expect(first("dd")).toBe("delete-line");
    expect(first("A")).toBe("append-line");
    expect(first("a")).toBe("append");
    expect(first(".")).toBe("dot");
    expect(first(":wq")).toBe("save-quit");
    expect(first("*")).toBe("star");
    expect(first("gg")).toBe("file-ends");
    expect(first('ci"')).toBe("inner-quotes");
    expect(first(":%s/old/new/g")).toBe("substitute-all");
  });

  it("finds a chord however it is written", () => {
    for (const query of ["ctrl-r", "Ctrl r", "ctrl+r", "<C-r>", "^r", "control r"]) expect(first(query), query).toBe("redo");
    expect(first("escape")).toBe("esc");
  });

  it.each([
    ["delete to the end", "delete-to-end"],
    ["delete to the end of the line", "delete-to-end"],
    ["how do I delete a line", "delete-line"],
    ["remove a word", "delete-move"],
    ["undo", "undo"],
    ["exit vim", "save-quit"],
    ["how to quit", "save-quit"],
    ["copy a line", "copy-line"],
    ["yank", "copy-line"],
    ["duplicate line", "copy-line"],
    ["go to the top", "file-ends"],
    ["find and replace", "substitute"],
    ["replace all", "substitute-all"],
    ["change inside quotes", "inner-quotes"],
    ["uppercase", "case-operator"],
    ["indent", "indent-line"],
    ["repeat", "dot"],
    ["comment out lines", "block-insert"],
    ["multiple cursors", "block-insert"],
    ["page down", "half-page"],
    ["next word", "word-forward"],
    ["record a macro", "record"],
    ["increment a number", "count-up"],
    ["bookmark", "marks"],
    ["brackets", "inner-parens"],
  ])("“%s” finds %s first", (query, id) => {
    expect(first(query)).toBe(id);
  });

  it("finds something while a word is half typed", () => {
    expect(find("delet")).toContain("delete-line");
    expect(find("sear")).toContain("search");
  });

  it("finds nothing for what the course does not have", () => {
    expect(find("xylophone")).toEqual([]);
    expect(find("delete xylophone")).toEqual([]);
  });

  it("finds every command by its own name first or nearly first", () => {
    for (const skill of VIM_SKILLS) expect(find(skill.name).slice(0, 3), skill.name).toContain(skill.id);
  });

  it("has more words only for commands that there are", () => {
    const ids = new Set(VIM_SKILLS.map((s) => s.id));
    for (const id of Object.keys(MORE_WORDS)) expect(ids.has(id), id).toBe(true);
  });
});
