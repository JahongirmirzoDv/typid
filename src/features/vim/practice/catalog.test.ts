import * as icons from "lucide-react";
import { describe, expect, it } from "vitest";
import { VIM_UNITS } from "@/content/vim/units";
import { HOP_TASKS, ROUND_TASKS, VIM_MODES, vimMode, vimModeRun } from "./catalog";

describe("the practice modes", () => {
  it("are the fourteen of docs/VIM.md, in its order", () => {
    expect(VIM_MODES.map((m) => m.id)).toEqual([
      "review",
      "hop",
      "edit",
      "say",
      "predict",
      "slow",
      "dot",
      "rescue",
      "macro",
      "lines",
      "job",
      "golf",
      "daily",
      "free",
    ]);
  });

  it("have names of their own, short sentences, and an icon that exists", () => {
    expect(new Set(VIM_MODES.map((m) => m.name)).size).toBe(VIM_MODES.length);
    for (const mode of VIM_MODES) {
      expect(mode.name.length, mode.id).toBeLessThanOrEqual(22);
      expect(mode.summary, mode.id).toMatch(/^[A-Z].*\.$/);
      expect(mode.summary.length, mode.id).toBeLessThanOrEqual(90);
      expect(icons, mode.id).toHaveProperty(mode.icon);
    }
    expect(new Set(VIM_MODES.map((m) => m.icon)).size).toBe(VIM_MODES.length);
  });

  it("say how long a round is: ten tasks, twelve hops, one edit a day", () => {
    expect([ROUND_TASKS, HOP_TASKS]).toEqual([10, 12]);
    const lengths = Object.fromEntries(VIM_MODES.map((m) => [m.id, m.tasks]));
    expect(lengths).toEqual({
      // As many as are due, a longer text, nine edits in any order, and no end at all.
      review: null,
      job: null,
      golf: null,
      free: null,
      hop: 12,
      daily: 1,
      edit: 10,
      say: 10,
      predict: 10,
      slow: 10,
      dot: 10,
      rescue: 10,
      macro: 10,
      lines: 10,
    });
  });

  it("need a keyboard, but for the one with four choices", () => {
    expect(VIM_MODES.filter((m) => m.noKeyboard).map((m) => m.id)).toEqual(["predict"]);
  });

  it("are found by their id", () => {
    expect(vimMode("golf")?.name).toBe("Fewest keys");
    expect(vimMode("chess")).toBeUndefined();
    expect(vimMode("toString")).toBeUndefined();
  });

  it("are stored under an id that no unit has", () => {
    expect(vimModeRun("hop")).toBe("vim-practice-hop");
    const units = new Set(VIM_UNITS.map((u) => u.id));
    for (const mode of VIM_MODES) expect(units.has(vimModeRun(mode.id)), mode.id).toBe(false);
  });
});
