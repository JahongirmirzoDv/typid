import { describe, expect, it } from "vitest";
import { compareTexts } from "./compare";

/** Every line of the goal, with what differs in brackets; "+" for a line that is new, "-n" for lines that must go before it. */
function show(goal: string, now: string): string[] {
  const { lines, goneAtEnd } = compareTexts(goal.split("\n"), now.split("\n"));
  const out = lines.map(({ text, isNew, gone, ranges }) => {
    const chars = [...text];
    let line = "";
    let at = 0;
    for (const [from, to] of ranges) {
      line += `${chars.slice(at, from).join("")}[${chars.slice(from, to).join("")}]`;
      at = to;
    }
    return `${gone ? `-${gone} ` : ""}${isNew ? "+" : ""}${line}${chars.slice(at).join("")}`;
  });
  return goneAtEnd ? [...out, `-${goneAtEnd}`] : out;
}

describe("compareTexts", () => {
  it("marks nothing where the lines are the same", () => {
    expect(show("one\ntwo", "one\ntwo")).toEqual(["one", "two"]);
    expect(compareTexts(["one"], ["one"]).same).toBe(true);
    expect(compareTexts(["one"], ["two"]).same).toBe(false);
  });

  it("marks whole words, because people change words", () => {
    expect(show("The meeting is on Friday.", "The meeting is on Monday.")).toEqual(["The meeting is on [Friday]."]);
    expect(show("a big cat, a big dog", "a red cat, a red dog")).toEqual(["a [big] cat, a [big] dog"]);
    expect(show("let total = 5;", "let total = 5")).toEqual(["let total = 5[;]"]);
  });

  it("puts an empty mark where something must go away", () => {
    expect(show("one three", "one two three")).toEqual(["one []three"]);
    expect(show("done", "done;")).toEqual(["done[]"]);
    expect(show("", "x")).toEqual(["[]"]);
  });

  it("shows a changed indent", () => {
    expect(show("    x = 1", "  x = 1")).toEqual(["[    ]x = 1"]);
  });

  it("finds lines that are new and lines that must go", () => {
    expect(show("one\nnew\ntwo", "one\ntwo")).toEqual(["one", "+new", "two"]);
    expect(show("one\nthree", "one\ntwo\nthree")).toEqual(["one", "-1 three"]);
    expect(show("one", "one\ntwo\nthree")).toEqual(["one", "-2"]);
  });

  it("puts a line that is half typed beside its goal", () => {
    expect(show("one\nnew line\ntwo", "one\nnew\ntwo")).toEqual(["one", "new[ line]", "two"]);
    expect(show("one\nnew\ntwo", "one\n\ntwo")).toEqual(["one", "[new]", "two"]);
  });

  it("pairs the lines that are most alike", () => {
    expect(show("milk and tea\nbread", "eggs\nmilk and jam\nbread")).toEqual(["-1 milk and [tea]", "bread"]);
  });

  it("counts characters, not UTF-16 units", () => {
    expect(compareTexts(["🙂 yes"], ["🙂 no"]).lines[0].ranges).toEqual([[2, 5]]);
  });
});
