import { describe, expect, it } from "vitest";
import type { VimTask } from "@/content/vim/types";
import { parseKeys } from "@/engine/vim/keys";
import { Trial } from "./trial";

const task = (more: Partial<VimTask>): VimTask => ({ say: "", start: "a re▮d car", goal: "a blue car", best: "ciwblue<Esc>", skills: ["change-word"], ...more });

function play(trial: Trial, keys: string, from = 1000) {
  return parseKeys(keys).map((key, i) => trial.press(key, from + i * 100));
}

describe("Trial", () => {
  it("knows when the goal is reached and how long it took", () => {
    const trial = new Trial(task({}), 400);
    expect(trial.changes).toBe(true);
    play(trial, "ciwblue");
    expect(trial.missing).toBe("mode");
    trial.press("<Esc>", 1700);
    expect(trial.missing).toBeNull();
    // Shown at 400, the first key at 1000, the last at 1700.
    expect(trial.result(1700, "prompted", false, true)).toMatchObject({ reached: true, proved: true, waitMs: 600, ms: 700, restarts: 0, helped: false, hint: "prompted" });
    expect(trial.result(1700, "prompted", false, true).keys.join("")).toBe("ciwblue<Esc>");
  });

  it("knows a task that only moves", () => {
    expect(new Trial(task({ start: "▮one two", goal: "one ▮two", best: "w" }), 0).changes).toBe(false);
    // The start is the text after `before`.
    expect(new Trial(task({ start: "▮one two", before: "dw", goal: "one two", best: "u" }), 0).changes).toBe(true);
  });

  it("brings the text back when Vim was closed", () => {
    const trial = new Trial(task({}), 0);
    const pressed = play(trial, "h:q!<CR>");
    expect(pressed.map((p) => p.left)).toEqual([null, null, null, null, "saved"]);
    expect(trial.state).toMatchObject({ lines: ["a red car"], quit: null, prompt: "", mode: "normal" });
    // Nothing was changed, so nothing was lost. The line is forgotten, as if it had not been typed.
    expect(trial.keys).toEqual(["h"]);
    play(trial, "ciwblue<Esc>");
    expect(trial.missing).toBeNull();
  });

  it("brings it back after ZZ and after saving", () => {
    const trial = new Trial(task({}), 0);
    play(trial, "ZZ");
    expect(trial.keys).toEqual([]);
    expect(trial.state.pending).toBe("");
    play(trial, "x:wq<CR>");
    expect(trial.keys).toEqual(["x"]);
    expect(trial.state.lines).toEqual(["a re car"]);
  });

  it("lets a task end by leaving", () => {
    const trial = new Trial(task({ start: "▮cta", goal: "cat", best: "lxp:wq<CR>", quit: "saved" }), 0);
    expect(play(trial, "lxp:q!<CR>").at(-1)?.left).toBe("unsaved");
    expect(trial.keys).toEqual(["l", "x", "p"]);
    expect(play(trial, ":wq<CR>").at(-1)?.left).toBeNull();
    expect(trial.missing).toBeNull();
  });

  it("plays the keys on the second text", () => {
    const proof = { start: "a re▮d car", goal: "a blue car", say: "" };
    const right = new Trial(task({ proof }), 0);
    play(right, "ciwblue<Esc>");
    expect(right.result(0, "unaided", false, true).proved).toBe(true);
    const wrong = new Trial(task({ proof: { ...proof, start: "▮a red car" } }), 0);
    play(wrong, "ciwblue<Esc>");
    expect(wrong.result(0, "unaided", false, true).proved).toBe(false);
    expect(wrong.result(0, "unaided", false, false).proved).toBe(false);
  });
});
