import { describe, expect, it } from "vitest";
import type { VimState } from "@/engine/vim/types";
import { cursorShape, lookOf, rowsOf, selectionOn, type Look } from "./picture";

const base: Look = { lines: ["one two", "", "three"], top: 0, height: 20 };

/** Each row as text: the characters of a span with a class stand as {class:text}. */
const show = (look: Partial<Look>) =>
  rowsOf({ ...base, ...look }).map((row) => row.spans.map((s) => (s.cls ? `{${s.cls}:${s.text}}` : s.text)).join(""));

describe("rowsOf", () => {
  it("draws the lines of the window, with their numbers", () => {
    expect(show({})).toEqual(["one two", "", "three"]);
    const rows = rowsOf({ ...base, top: 1, height: 1 });
    expect(rows.map((r) => r.number)).toEqual([2]);
  });

  it("puts the cursor on a character", () => {
    expect(show({ cursor: { line: 0, col: 4, shape: "block" } })[0]).toBe("one {block:t}wo");
  });

  it("gives the cursor a cell of its own past the end and on an empty line", () => {
    expect(show({ cursor: { line: 0, col: 7, shape: "line" } })[0]).toBe("one two{line tail: }");
    expect(show({ cursor: { line: 1, col: 0, shape: "block" } })[1]).toBe("{block tail: }");
  });

  it("rings the target, also under the cursor", () => {
    expect(show({ target: { line: 2, col: 1 } })[2]).toBe("t{ring:h}ree");
    expect(show({ target: { line: 2, col: 1 }, cursor: { line: 2, col: 1, shape: "block" } })[2]).toBe("t{block ring:h}ree");
  });

  it("marks matches and changed places", () => {
    expect(show({ matches: (line) => (line === "three" ? [[1, 3]] : []) })[2]).toBe("t{match:hr}ee");
    const goal = { ...base, compared: [{ text: "one two", isNew: false, gone: 0, ranges: [[4, 7]] as const }] };
    expect(show(goal)[0]).toBe("one {change:two}");
  });

  it("draws a space that is too many as a dot", () => {
    expect(show({ lines: ["a  b ", "c"], spaces: [{ line: 0, col: 2, n: 1, at: "middle" }, { line: 0, col: 4, n: 1, at: "end" }] })).toEqual(["a {space:·}b{space:·}", "c"]);
    // Under the cursor too. A space that is missing has nothing to draw.
    expect(show({ lines: ["a "], cursor: { line: 0, col: 1, shape: "block" }, spaces: [{ line: 0, col: 1, n: 1, at: "end" }] })).toEqual(["a{block space:·}"]);
    expect(show({ lines: ["ab"], spaces: [{ line: 0, col: 1, n: -1, at: "middle" }] })).toEqual(["ab"]);
  });

  it("shows where something must go away between two characters", () => {
    const at = (col: number) => show({ compared: [{ text: "one two", isNew: false, gone: 0, ranges: [[col, col]] as const }] })[0];
    expect(at(4)).toBe("one {gap:t}wo");
    expect(at(7)).toBe("one two{gap tail: }");
  });

  it("names what is special about a whole line", () => {
    const line = (more: object) => ({ text: "", isNew: false, gone: 0, ranges: [], ...more });
    const rows = rowsOf({ ...base, compared: [line({}), line({ isNew: true, gone: 1 }), line({ ranges: [[0, 1]] })], goneAtEnd: 2, target: { line: 0, col: 0 } });
    expect(rows.map((r) => r.cls)).toEqual(["aim right", "new gone", "gone-after"]);
  });

  it("counts characters, not UTF-16 units", () => {
    expect(show({ lines: ["a🙂b"], cursor: { line: 0, col: 2, shape: "block" } })[0]).toBe("a🙂{block:b}");
  });

  it("draws a selection", () => {
    const selection = { kind: "char", from: { line: 0, col: 4 }, to: { line: 2, col: 1 }, toEnd: false } as const;
    expect(show({ selection })).toEqual(["one {select:two}{select tail: }", "{select tail: }", "{select:th}ree"]);
  });
});

describe("selectionOn", () => {
  const block = (a: [number, number], b: [number, number], toEnd = false) =>
    ({ kind: "block", from: { line: a[0], col: a[1] }, to: { line: b[0], col: b[1] }, toEnd }) as const;
  it("takes the same columns of every line of a block", () => {
    expect(selectionOn(block([0, 3], [2, 1]), 1, 10)).toEqual([1, 4]);
    expect(selectionOn(block([0, 3], [2, 1]), 3, 10)).toBeNull();
    // A line too short for the block.
    expect(selectionOn(block([0, 3], [2, 5]), 1, 2)).toBeNull();
    // Up to the end of each line.
    expect(selectionOn(block([0, 3], [2, 9], true), 1, 6)).toEqual([3, 6]);
  });
  it("takes whole lines", () => {
    expect(selectionOn({ kind: "line", from: { line: 2, col: 5 }, to: { line: 1, col: 0 }, toEnd: false }, 1, 4)).toEqual([0, 5]);
  });
});

describe("lookOf", () => {
  const state = (more: Partial<VimState>) =>
    ({ lines: ["one"], cursor: { line: 0, col: 1 }, mode: "normal", anchor: null, blockToEnd: false, top: 0, searchShown: null, options: { height: 20 }, ...more }) as VimState;
  it("goes by the mode", () => {
    expect(cursorShape("normal")).toBe("block");
    expect(cursorShape("insert")).toBe("line");
    expect(cursorShape("replace")).toBe("underline");
    expect(lookOf(state({})).selection).toBeNull();
    expect(lookOf(state({ mode: "visual-line", anchor: { line: 0, col: 0 } })).selection?.kind).toBe("line");
    // While a : line is open the cursor is there, not in the text.
    expect(lookOf(state({ mode: "command" })).cursor).toMatchObject({ shape: "waiting" });
  });
});
