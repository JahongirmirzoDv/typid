import { describe, expect, it } from "vitest";
import { describeMarked, matchesGoal, parseMarked, progressToGoal, splitMarked } from "./marked";

describe("parseMarked", () => {
  it("reads a cursor marker", () => {
    // "hello " is 6 characters, so the cursor sits at offset 6.
    expect(parseMarked("hello |world")).toEqual({ text: "hello world", selectionStart: 6, selectionEnd: 6 });
  });

  it("reads a cursor at the start and at the end", () => {
    expect(parseMarked("|abc")).toEqual({ text: "abc", selectionStart: 0, selectionEnd: 0 });
    expect(parseMarked("abc|")).toEqual({ text: "abc", selectionStart: 3, selectionEnd: 3 });
  });

  it("reads a selection", () => {
    // "hello " = 6, "world" = 5, so the selection runs from 6 to 11.
    expect(parseMarked("hello [world]")).toEqual({ text: "hello world", selectionStart: 6, selectionEnd: 11 });
  });

  it("reads a selection of the whole text", () => {
    expect(parseMarked("[knock ]")).toEqual({ text: "knock ", selectionStart: 0, selectionEnd: 6 });
  });

  it("treats an empty selection as a cursor", () => {
    expect(parseMarked("ab[]cd")).toEqual({ text: "abcd", selectionStart: 2, selectionEnd: 2 });
  });

  it("puts the cursor at the end when nothing is marked", () => {
    expect(parseMarked("abc")).toEqual({ text: "abc", selectionStart: 3, selectionEnd: 3 });
    expect(parseMarked("")).toEqual({ text: "", selectionStart: 0, selectionEnd: 0 });
  });

  it("counts new lines and tabs as one character each", () => {
    // "one" = 3, "\n" = 1, so the cursor sits at offset 4.
    expect(parseMarked("one\n|two")).toEqual({ text: "one\ntwo", selectionStart: 4, selectionEnd: 4 });
    expect(parseMarked("\t|x")).toEqual({ text: "\tx", selectionStart: 1, selectionEnd: 1 });
  });

  it("turns Windows line endings into plain new lines", () => {
    expect(parseMarked("one\r\n|two")).toEqual({ text: "one\ntwo", selectionStart: 4, selectionEnd: 4 });
  });

  it("keeps a marker character that has a backslash in front of it", () => {
    expect(parseMarked("a \\| b|")).toEqual({ text: "a | b", selectionStart: 5, selectionEnd: 5 });
    expect(parseMarked("x\\[1\\]|")).toEqual({ text: "x[1]", selectionStart: 4, selectionEnd: 4 });
    expect(parseMarked("C:\\\\dir|")).toEqual({ text: "C:\\dir", selectionStart: 6, selectionEnd: 6 });
  });

  it("keeps a backslash that is not in front of a marker", () => {
    expect(parseMarked("a\\b|")).toEqual({ text: "a\\b", selectionStart: 3, selectionEnd: 3 });
  });

  it("uses only the first cursor marker", () => {
    expect(parseMarked("a|b|c")).toEqual({ text: "ab|c", selectionStart: 1, selectionEnd: 1 });
  });

  it("keeps brackets that do not make a pair", () => {
    expect(parseMarked("a]b|")).toEqual({ text: "a]b", selectionStart: 3, selectionEnd: 3 });
    expect(parseMarked("a[b|")).toEqual({ text: "a[b", selectionStart: 3, selectionEnd: 3 });
  });

  it("lets a selection win over a cursor marker", () => {
    expect(parseMarked("[ab]|")).toEqual({ text: "ab|", selectionStart: 0, selectionEnd: 2 });
  });
});

describe("matchesGoal", () => {
  const state = (text: string, selectionStart: number, selectionEnd = selectionStart) => ({
    text,
    selectionStart,
    selectionEnd,
  });

  it("is true when text and cursor match", () => {
    expect(matchesGoal(state("The quick ", 10), "The quick |")).toBe(true);
  });

  it("is false when the text differs", () => {
    expect(matchesGoal(state("The quick", 9), "The quick |")).toBe(false);
  });

  it("is false when the cursor is somewhere else", () => {
    expect(matchesGoal(state("The quick ", 3), "The quick |")).toBe(false);
  });

  it("is false when there is a selection but the goal is a cursor", () => {
    expect(matchesGoal(state("The quick ", 4, 10), "The quick |")).toBe(false);
  });

  it("is true when the selection matches", () => {
    expect(matchesGoal(state("hello world", 6, 11), "hello [world]")).toBe(true);
    expect(matchesGoal(state("hello world", 6, 10), "hello [world]")).toBe(false);
    expect(matchesGoal(state("hello world", 11), "hello [world]")).toBe(false);
  });

  it("does not care which way the selection was made", () => {
    expect(matchesGoal(state("hello world", 11, 6), "hello [world]")).toBe(true);
  });

  it("judges only the text when the goal marks no cursor", () => {
    expect(matchesGoal(state("abc", 0), "abc")).toBe(true);
    expect(matchesGoal(state("abc", 1, 3), "abc")).toBe(true);
    expect(matchesGoal(state("abd", 3), "abc")).toBe(false);
  });

  it("treats Windows line endings as plain new lines", () => {
    expect(matchesGoal(state("a\r\nb", 4), "a\nb|")).toBe(true);
  });

  it("matches a goal with a tab and a new line", () => {
    expect(matchesGoal(state("\tone\n", 5), "\tone\n|")).toBe(true);
  });
});

describe("progressToGoal", () => {
  it("says done, cursor or text", () => {
    const goal = "one two |";
    expect(progressToGoal({ text: "one two ", selectionStart: 8, selectionEnd: 8 }, goal)).toBe("done");
    expect(progressToGoal({ text: "one two ", selectionStart: 2, selectionEnd: 2 }, goal)).toBe("cursor");
    expect(progressToGoal({ text: "one two three", selectionStart: 13, selectionEnd: 13 }, goal)).toBe("text");
  });
});

describe("splitMarked", () => {
  it("splits around a cursor", () => {
    expect(splitMarked("ab|cd")).toEqual({ before: "ab", selected: "", after: "cd", cursor: true });
  });

  it("splits around a selection", () => {
    expect(splitMarked("ab[cd]ef")).toEqual({ before: "ab", selected: "cd", after: "ef", cursor: false });
  });

  it("draws no cursor when the goal marks none", () => {
    expect(splitMarked("abc")).toEqual({ before: "abc", selected: "", after: "", cursor: false });
  });
});

describe("describeMarked", () => {
  it("names a cursor at the end and at the start", () => {
    expect(describeMarked("The quick |")).toBe('The text reads "The quick ". The cursor is at the end.');
    expect(describeMarked("|abc")).toBe('The text reads "abc". The cursor is at the start.');
  });

  it("names the words before a cursor in the middle", () => {
    expect(describeMarked("The quick |brown fox")).toBe(
      'The text reads "The quick brown fox". The cursor is after "The quick ".',
    );
  });

  it("names the line for a cursor at a line edge", () => {
    expect(describeMarked("one\n|two")).toBe(
      'The text reads "one (new line) two". The cursor is at the start of line 2.',
    );
    expect(describeMarked("one|\ntwo")).toBe('The text reads "one (new line) two". The cursor is at the end of line 1.');
  });

  it("names a selection", () => {
    expect(describeMarked("hello [world]")).toBe('The text reads "hello world". "world" is selected.');
    expect(describeMarked("[hello]")).toBe('The text reads "hello". All of the text is selected.');
  });

  it("says nothing about the cursor when the goal marks none", () => {
    expect(describeMarked("a\tb")).toBe('The text reads "a (tab) b".');
  });

  it("handles an empty box", () => {
    expect(describeMarked("|")).toBe("The box is empty.");
  });
});
