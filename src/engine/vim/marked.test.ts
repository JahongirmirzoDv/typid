import { describe, expect, it } from "vitest";
import { formatMarked, parseMarked } from "./marked";

describe("text with a marked cursor", () => {
  it("finds the cursor in characters, on any line", () => {
    expect(parseMarked("one ▮two")).toEqual({ lines: ["one two"], cursor: { line: 0, col: 4 }, marked: true, anchor: null });
    expect(parseMarked("a\n😀b▮c")).toEqual({ lines: ["a", "😀bc"], cursor: { line: 1, col: 2 }, marked: true, anchor: null });
    expect(parseMarked("a\n▮")).toEqual({ lines: ["a", ""], cursor: { line: 1, col: 0 }, marked: true, anchor: null });
  });

  it("starts at the first character when nothing is marked", () => {
    expect(parseMarked("one\n\n")).toEqual({ lines: ["one", "", ""], cursor: { line: 0, col: 0 }, marked: false, anchor: null });
  });

  it("finds the other end of a selection, before or behind the cursor", () => {
    expect(parseMarked("one ▯two thre▮e")).toEqual({ lines: ["one two three"], cursor: { line: 0, col: 12 }, marked: true, anchor: { line: 0, col: 4 } });
    expect(parseMarked("▮a\nb▯c")).toEqual({ lines: ["a", "bc"], cursor: { line: 0, col: 0 }, marked: true, anchor: { line: 1, col: 1 } });
    expect(parseMarked("a▯▮b").anchor).toEqual({ line: 0, col: 1 });
  });

  it("writes it back", () => {
    for (const text of ["one ▮two", "a\n😀b▮c", "a\n▮", "▮x\ny"]) {
      const { lines, cursor } = parseMarked(text);
      expect(formatMarked(lines, cursor)).toBe(text);
    }
  });
});
