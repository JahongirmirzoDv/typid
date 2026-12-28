import { describe, expect, it } from "vitest";
import { createVim, run } from "@/engine/vim";
import { matches, skillsUsed } from "./match";
import { VIM_SKILLS } from "./skills";

/** Most samples work here: a word before and after, a comma, "the" and "a" more than once, lines above and below. */
const TEXT = "a the cat\n\none ▮two, the cat, a dog\nthree the a\n\nfour a\nthe five";
/** Samples that need something else under the cursor. */
const TEXTS: Readonly<Record<string, string>> = {
  "find-back": "one, two ▮three",
  "match-pair": "f▮(a, b)",
  "operate-pair": "f▮(a, b)",
  "inner-quotes": 'say "o▮ne two" now',
  "a-quotes": 'say "o▮ne two" now',
  "inner-parens": "f(a, ▮b)",
  "a-parens": "f(a, ▮b)",
  "square-angle": "f[a, ▮b]",
  "inner-braces": "if (x) {\n  o▮ne\n}",
  "a-braces": "if (x) {\n  o▮ne\n}",
  "outer-object": "f(a, g(▮b))",
  "tag-object": "<b>o▮ne</b>",
  "insert-delete-line": "▮",
  "half-page": Array.from({ length: 60 }, (_, i) => `line ${i + 1}`).join("\n"),
  "full-page": Array.from({ length: 60 }, (_, i) => `line ${i + 1}`).join("\n"),
  "count-up": "size ▮3",
  "count-list": "▮0\n0\n0",
  ranges: Array.from({ length: 12 }, (_, i) => `line ${i + 1}`).join("\n"),
  "go-to-line": Array.from({ length: 12 }, (_, i) => `line ${i + 1}`).join("\n"),
  "join": "▮one\ntwo",
  "search-patterns": "▮one\nthe two",
  "macro-lines": "▮one\ntwo\nsix",
};
/** Samples that only mean something after another command. */
const BEFORE: Readonly<Record<string, string>> = { dot: "x" };

const used = (text: string, keys: string) => [...skillsUsed(run(createVim(text), keys).events)];

describe("skillsUsed", () => {
  const known = VIM_SKILLS.filter((s) => s.match && !s.match.every((m) => m.proof));
  it.each(known.map((s) => [s.id, s.sample] as const))("recognises %s in %s", (id, sample) => {
    expect(used(TEXTS[id] ?? TEXT, (BEFORE[id] ?? "") + sample)).toContain(id);
  });

  it.each([
    ["open-below", "vo"],
    ["file-ends", "12G"],
    ["substitute-flag-g", ":s/cat/dog<CR>"],
    ["substitute-flag-g", ":s/a/g/<CR>"],
    ["count-move", "w"],
    ["cancel", "v<Esc>"],
    ["paste", "ywvp"],
    ["play-count", "qaxq@a"],
    ["ranges", "V:s/a/b/<CR>"],
    ["yank-register", "ywp"],
    ["append-register", "\"ayy"],
    ["named-register", "\"0p"],
    ["macro-recipe", "qa0xjq2@a"],
    ["last-jump", "ma`a"],
    ["marks", "G``"],
  ])("does not give %s for %s", (id, keys) => {
    expect(used(TEXT, keys)).not.toContain(id);
  });

  it("gives a recording to the q that starts it, not to the one that ends it", () => {
    const { events } = run(createVim(TEXT), "qaxq");
    const ends = events.filter((e) => e.type === "command" && e.name === "q");
    expect(ends).toHaveLength(2);
    expect([...skillsUsed(ends.slice(0, 1))]).toEqual(["record"]);
    expect([...skillsUsed(ends.slice(1))]).toEqual([]);
  });

  it("gives nothing for a command that failed", () => {
    expect(used("▮one", "k")).toEqual([]);
    expect(used("▮one", "di(")).toEqual([]);
    expect(used("▮one", "/zebra<CR>")).toEqual([]);
  });

  it("gives nothing for keys that a recording pressed", () => {
    const { state } = run(createVim("▮one two\none two\none two"), "qadwjq");
    expect([...skillsUsed(run(state, "@a").events)]).toEqual(["play"]);
  });

  it("asks for a line of text where a match has one", () => {
    const [event] = run(createVim("▮one"), "x").events.filter((e) => e.type === "command");
    expect(matches({ name: "x" }, event)).toBe(true);
    expect(matches({ name: "x", line: /./ }, event)).toBe(false);
    expect(matches({ name: "x", proof: true }, event)).toBe(false);
    expect(matches({ name: "x", counted: false, visual: false }, event)).toBe(true);
    expect(matches({ name: "x", counted: true }, event)).toBe(false);
  });
});
