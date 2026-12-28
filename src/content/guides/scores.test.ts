import { describe, expect, it } from "vitest";
import { computeStats } from "@/engine/stats";
import { session, type } from "@/engine/testing";
import { scores } from "./scores";
import { blockTexts, plainText } from "./text";

const text = scores.sections.flatMap((s) => s.blocks.flatMap(blockTexts)).map(plainText).join(" ");

const statsOf = (target: string, typed: string) => {
  const s = session(target);
  type(s, typed);
  return computeStats(s.record());
};

describe("what the scores guide says about mistakes", () => {
  it("is what the engine does with its example", () => {
    // r, n, i, n and g each stand one place too early: five wrong presses, one letter left out.
    const stats = statsOf("morning", "mrning");
    expect(stats.slips).toBe(1);
    expect(stats.keystrokes).toEqual({ correct: 1, incorrect: 5 });
    expect(text).toContain('"mrning" for "morning"');
    expect(text).toContain("the five letters after the gap");
  });

  it("names every kind of slip that counts once", () => {
    expect(statsOf("house", "hause").slips).toBe(1); // a wrong letter
    expect(statsOf("house now", "huse now").slips).toBe(1); // a letter left out
    expect(statsOf("house now", "houuse now").slips).toBe(1); // a letter too many
    expect(statsOf("house now", "huose now").slips).toBe(1); // two in the wrong order
    expect(text).toContain("a wrong letter, a letter left out, a letter too many, or two letters in the wrong order");
  });

  it("adds up in the worked example", () => {
    // The six slips of the example in `guides.test.ts`, typed without the rest: two left in, four fixed.
    const typed = "wrote horse thr<at wk<ith whay<t chj<ildren";
    expect(statsOf("write house that with what children", typed).slips).toBe(6);
    expect(text).toContain("the 2 letters left in and the 4 you fixed, so 6");
  });
});
