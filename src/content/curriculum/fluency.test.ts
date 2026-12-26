/**
 * Can the course alone light the Fluency light of every character?
 *
 * A learner is played through the built course with the lesson player's own
 * rules: every first try at a character is a press, a press counts as
 * unhinted when the step's hint mode hides the keys, and "auto" follows the
 * least-known character in play. This learner never slips, takes one unit a
 * day, and types none of the timed tests (how much of those is typed depends
 * on speed), so what is counted here is the least the course gives anyone.
 */
import { describe, expect, it } from "vitest";
import { PRINTABLE } from "@/content/types";
import { FLUENCY_WINDOW, newKnowledge, recordPress, type KeyKnowledge } from "@/engine/mastery";
import { isHinted, resolveHint } from "@/features/learn/knowledge";
import { buildAllUnits } from "./build";

const CAPITALS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];

interface Played {
  knowledge: Record<string, KeyKnowledge>;
  /** Presses of each character made with the keys hidden, over the whole course. */
  unhinted: Record<string, number>;
}

function playTheCourse(): Played {
  const knowledge: Record<string, KeyKnowledge> = {};
  const unhinted: Record<string, number> = {};

  buildAllUnits().forEach((unit, n) => {
    const day = `day ${String(n + 1).padStart(2, "0")}`;
    for (const step of unit.steps) {
      if (step.kind !== "type" && step.kind !== "check") continue;
      if (step.kind === "type" && step.seconds !== undefined) continue;
      const chars = step.tokens.flatMap((token) => [...token.text]);
      // As in TypeStep.tsx: the mode is settled when the step starts. A key check always hides the keys.
      const mode =
        step.kind === "check" ? "hidden" : resolveHint(step.hint, knowledge, step.focus.length > 0 ? step.focus : [...new Set(chars)]);
      const hinted = isHinted(mode);
      for (const ch of chars) {
        knowledge[ch] = recordPress(knowledge[ch] ?? newKnowledge(ch, 0), { correct: true, hinted }, day);
        if (!hinted) unhinted[ch] = (unhinted[ch] ?? 0) + 1;
      }
    }
  });
  return { knowledge, unhinted };
}

describe("Fluency from the course alone", () => {
  const played = playTheCourse();

  it("gives every capital more unhinted presses than the 30 its Fluency is judged on", () => {
    // Sentences seldom start with Q, U or X, so the capital drills have to bring most of these:
    // 3 drills of 7 in the Shift unit and 2 rounds of 3 in "Every capital letter" are 27 for each capital.
    for (const ch of CAPITALS) expect(played.unhinted[ch] ?? 0, ch).toBeGreaterThan(FLUENCY_WINDOW);
  });

  it("lights Fluency for all 94 characters", () => {
    expect(PRINTABLE).toHaveLength(94);
    const unlit = [...PRINTABLE].filter((ch) => !played.knowledge[ch]?.fluency.lit);
    expect(unlit.join(" ")).toBe("");
  });
});
