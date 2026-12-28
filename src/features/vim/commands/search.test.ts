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
    ["go to line 12", "go-to-line"],
    ["swap two lines", "paste"],
    ["swap 2 lines", "paste"],
    ["replace a line", "change-line"],
    ["swap two words", "visual-paste"],
    ["delete two words", "count-operator"],
    ["exit insert mode", "esc"],
    ["uppercase word", "case-operator"],
    ["how do I get out of vim", "save-quit"],
    ["I am stuck", "cancel"],
  ])("“%s” finds %s first", (query, id) => {
    expect(first(query)).toBe(id);
  });

  it("finds something while a word is half typed", () => {
    expect(find("delet")).toContain("delete-line");
    expect(find("sear")).toContain("search");
  });

  it("takes any number for the one in the list", () => {
    for (const query of ["3dd", "5dd", "d3w", "d12w"]) expect(first(query), query).toBe("count-operator");
    expect(first("12G")).toBe("go-to-line");
    for (const query of ["delete 3 lines", "delete seven lines"]) expect(first(query), query).toBe("count-operator");
    // A number alone is no request, and the number of a slot is a name.
    expect(find("0")).not.toContain("paste");
    expect(find("5@a")).toEqual(["play-count"]);
    expect(find('"1p')).not.toContain("yank-register");
  });

  it("takes a closing bracket like the opening one", () => {
    for (const [closing, opening] of [["ci)", "ci("], ["di]", "di["], ["ya}", "ya{"], ["ci>", "ci<"]]) {
      expect(find(closing).length, closing).toBeGreaterThan(0);
      expect(find(closing), closing).toEqual(find(opening));
    }
    for (const query of ["i(", "i)", "a)", 'i"']) expect(find(query).length, query).toBeGreaterThan(0);
    // Alone it is a key of its own.
    expect(first("}")).toBe("paragraph-move");
  });

  it("knows the other ways to save and leave", () => {
    for (const query of [":x", "ZZ", "ZQ"]) expect(first(query), query).toBe("save-quit");
  });

  it("does not take a mark for a way out", () => {
    expect(find("how to quit")).not.toContain("marks");
    expect(first("leave")).toBe("save-quit");
  });

  it("leaves out a word that no command has, and finds nothing when none is left", () => {
    expect(find("delete xylophone")).toEqual(find("delete"));
    expect(find("xylophone")).toEqual([]);
  });

  it("finds every command by its own name first or nearly first", () => {
    for (const skill of VIM_SKILLS) expect(find(skill.name).slice(0, 3), skill.name).toContain(skill.id);
  });

  it("has more words only for commands that there are", () => {
    const ids = new Set(VIM_SKILLS.map((s) => s.id));
    for (const id of Object.keys(MORE_WORDS)) expect(ids.has(id), id).toBe(true);
  });
});
