import { describe, expect, it } from "vitest";
import { startSweep, sweepComplete, sweepLeft, sweepPress } from "./sweep";

const LEFT_INDEX = ["r", "t", "f", "g", "v", "b"];

describe("finger sweep", () => {
  it("starts with every key still to find", () => {
    const sweep = startSweep("left-index", LEFT_INDEX);
    expect(sweepLeft(sweep)).toEqual(LEFT_INDEX);
    expect(sweepComplete(sweep)).toBe(false);
  });

  it("accepts the finger's keys in any order", () => {
    let sweep = startSweep("left-index", LEFT_INDEX);
    for (const key of ["g", "r", "b"]) {
      const out = sweepPress(sweep, key);
      expect(out.hit).toBe("found");
      sweep = out.sweep;
    }
    expect(sweep.found).toEqual(["g", "r", "b"]);
    // Still to find, in keyboard order.
    expect(sweepLeft(sweep)).toEqual(["t", "f", "v"]);
  });

  it("does not count a key twice", () => {
    const once = sweepPress(startSweep("left-index", LEFT_INDEX), "f").sweep;
    const twice = sweepPress(once, "f");
    expect(twice.hit).toBe("again");
    expect(twice.sweep).toBe(once);
  });

  it("notes a key that belongs to another finger, once", () => {
    const first = sweepPress(startSweep("left-index", LEFT_INDEX), "y");
    expect(first.hit).toBe("stray");
    expect(first.sweep.strays).toEqual(["y"]);
    const second = sweepPress(first.sweep, "y");
    expect(second.hit).toBe("strayAgain");
    expect(second.sweep.strays).toEqual(["y"]);
  });

  it("is complete when every key is found, strays or not", () => {
    let sweep = startSweep("right-pinky", ["p"]);
    sweep = sweepPress(sweep, "o").sweep;
    expect(sweepComplete(sweep)).toBe(false);
    sweep = sweepPress(sweep, "p").sweep;
    expect(sweepComplete(sweep)).toBe(true);
    expect(sweepLeft(sweep)).toEqual([]);
  });

  it("leaves the sweep it was given untouched", () => {
    const sweep = startSweep("left-index", LEFT_INDEX);
    const copy = structuredClone(sweep);
    sweepPress(sweep, "f");
    sweepPress(sweep, "y");
    expect(sweep).toEqual(copy);
  });
});
