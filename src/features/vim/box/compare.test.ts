import { describe, expect, it } from "vitest";
import { compareTexts, lineMoved, spacesApart } from "./compare";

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

describe("lineMoved", () => {
  const start = { lines: ["bags", "shoes", "socks"], cursor: { line: 1, col: 0 } };

  it("is the line under the cursor when lines only change places", () => {
    // ddp on shoes puts it below socks, and ddkP above bags.
    expect(lineMoved(["bags", "socks", "shoes"], start)).toBe(2);
    expect(lineMoved(["shoes", "bags", "socks"], start)).toBe(0);
  });

  it("is nothing when lines come, go or change", () => {
    expect(lineMoved(["bags", "socks"], start)).toBeUndefined();
    expect(lineMoved(["bags", "shoes", "shoes", "socks"], start)).toBeUndefined();
    expect(lineMoved(["bags", "socks", "boots"], start)).toBeUndefined();
    expect(lineMoved(start.lines, start)).toBeUndefined();
  });
});

describe("compareTexts", () => {
  it("marks the line that moves, not the one it passes", () => {
    const marked = (goal: string[], now: string[], at: number) => compareTexts(goal, now, at).lines.flatMap((l, i) => (l.isNew ? [goal[i]] : []));
    const now = ["bags", "shoes", "socks", "hats"];
    // ddp and ddkP: the cursor ends on the line that was moved.
    expect(marked(["bags", "socks", "shoes", "hats"], now, 2)).toEqual(["shoes"]);
    expect(marked(["bags", "socks", "shoes", "hats"], now, 1)).toEqual(["socks"]);
    expect(marked(["shoes", "bags"], ["bags", "shoes"], 0)).toEqual(["shoes"]);
    expect(marked(["shoes", "bags"], ["bags", "shoes"], 1)).toEqual(["bags"]);
  });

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

describe("spacesApart", () => {
  it("finds each place with spaces too many or too few, when nothing else differs", () => {
    expect(spacesApart(["one two"], ["one two"])).toEqual([]);
    // Of the three spaces the last two are too many: columns 4 and 5.
    expect(spacesApart(["one two"], ["one   two"])).toEqual([{ line: 0, col: 4, n: 2, at: "middle" }]);
    expect(spacesApart(["a", "one two"], ["a ", "onetwo"])).toEqual([
      { line: 0, col: 1, n: 1, at: "end" },
      { line: 1, col: 3, n: -1, at: "middle" },
    ]);
    expect(spacesApart(["  a b"], ["a b "])).toEqual([
      { line: 0, col: 0, n: -2, at: "start" },
      { line: 0, col: 3, n: 1, at: "end" },
    ]);
    // Columns are characters: the picture is one.
    expect(spacesApart(["🙂 a"], ["🙂  a"])).toEqual([{ line: 0, col: 2, n: 1, at: "middle" }]);
    expect(spacesApart(["", "x"], ["  ", "x"])).toEqual([{ line: 0, col: 0, n: 2, at: "end" }]);
  });
  it("gives nothing when more than spaces differ", () => {
    expect(spacesApart(["one two"], ["one  too"])).toBeNull();
    expect(spacesApart(["one", ""], ["one "])).toBeNull();
  });
});
