import { describe, expect, it } from "vitest";
import { VIM_STAGES, VIM_UNITS } from "@/content/vim/units";
import { canDo } from "./canDo";

describe("what a learner can do after a unit", () => {
  it("is one plain sentence for every unit", () => {
    const seen = new Set<string>();
    for (const unit of VIM_UNITS) {
      const say = canDo(unit);
      expect(say, unit.id).toMatch(/^You (?:can|know) .+\.$/);
      expect(say.length, unit.id).toBeLessThanOrEqual(130);
      expect(say, unit.id).not.toMatch(/[`▮]/);
      expect(seen.has(say), unit.id).toBe(false);
      seen.add(say);
    }
  });

  it("is that of the stage at its check", () => {
    for (const unit of VIM_UNITS.filter((u) => u.kind === "checkpoint")) expect(canDo(unit)).toBe(VIM_STAGES.find((s) => s.id === unit.stage)!.after);
  });
});
