import { describe, expect, it } from "vitest";
import { advance, rowsFor, startExercise } from "./exercise";

describe("exercise progress", () => {
  it("starts on the first task with nothing completed", () => {
    expect(startExercise(3)).toEqual({ index: 0, completed: 0, total: 3, done: false });
  });

  it("is done straight away when there are no tasks", () => {
    expect(startExercise(0)).toEqual({ index: 0, completed: 0, total: 0, done: true });
  });

  it("counts a solved task and moves on", () => {
    expect(advance(startExercise(3), true)).toEqual({ index: 1, completed: 1, total: 3, done: false });
  });

  it("moves on without counting a skipped task", () => {
    expect(advance(startExercise(3), false)).toEqual({ index: 1, completed: 0, total: 3, done: false });
  });

  it("finishes after the last task", () => {
    // solved, skipped, solved: 2 of 3 completed.
    let p = startExercise(3);
    p = advance(p, true);
    p = advance(p, false);
    p = advance(p, true);
    expect(p).toEqual({ index: 2, completed: 2, total: 3, done: true });
  });

  it("does not change once it is done", () => {
    const done = advance(startExercise(1), true);
    expect(advance(done, true)).toBe(done);
  });
});

describe("rowsFor", () => {
  it("gives a short text three rows", () => {
    expect(rowsFor("abc|", "ab|")).toBe(3);
  });

  it("leaves a spare row under the longer of start and goal", () => {
    // The goal has 4 lines, so the box shows 5 rows.
    expect(rowsFor("a|", "a\nb\nc\nd|")).toBe(5);
    expect(rowsFor("a\nb\nc\nd\ne|", "a|")).toBe(6);
  });

  it("never grows past ten rows", () => {
    expect(rowsFor("1\n2\n3\n4\n5\n6\n7\n8\n9\n10\n11\n12|", "|")).toBe(10);
  });
});
