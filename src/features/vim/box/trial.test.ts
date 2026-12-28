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
    // The first way out was the wrong one, and in real Vim there is no second.
    expect(trial.result(0, "unaided", false, true).restarts).toBe(1);
  });

  it("gives the text back as it was, when it was saved and should have been thrown away", () => {
    for (const wrong of [":wq<CR>", "ZZ", ":w<CR>:q!<CR>"]) {
      const trial = new Trial(task({ start: "▮keep", goal: "keep", before: "dw", best: ":q!<CR>", quit: "unsaved" }), 0);
      expect(play(trial, wrong).at(-1)?.left, wrong).not.toBeNull();
      expect(trial.state).toMatchObject({ lines: [""], quit: null, modified: true });
      expect(trial.keys).toEqual([]);
      expect(play(trial, ":q!<CR>").at(-1)?.left).toBeNull();
      expect(trial.missing).toBeNull();
      expect(trial.result(0, "unaided", false, true).restarts).toBe(1);
    }
  });

  it("gives the text back as it was, when there was nothing to save", () => {
    const leave = task({ start: "▮open", goal: "open", best: ":q<CR>", quit: "saved" });
    for (const wrong of ["x:q!<CR>", "x:wq<CR>", "xZZ"]) {
      const trial = new Trial(leave, 0);
      expect(play(trial, wrong).at(-1), wrong).toMatchObject({ right: false });
      expect(trial.nothingToSave).toBe(true);
      expect(trial.state).toMatchObject({ lines: ["open"], quit: null, modified: false });
      expect(trial.keys).toEqual([]);
      expect(play(trial, ":q<CR>").at(-1)?.left).toBeNull();
      expect(trial.missing).toBeNull();
      expect(trial.result(0, "unaided", false, true).restarts).toBe(1);
    }
    // A text that was changed before the task began has to be saved.
    const half = new Trial(task({ start: "▮aopen", before: "x", goal: "open", best: ":wq<CR>", quit: "saved" }), 0);
    expect(half.nothingToSave).toBe(false);
    expect(play(half, ":q!<CR>").at(-1)).toMatchObject({ left: "unsaved", right: true });
    expect(half.state).toMatchObject({ lines: ["open"], modified: true });
  });

  it("does not take leaving Vim for leaving a mode", () => {
    const marked = task({ start: "one ▮two", before: "v", goal: "one two", best: "<Esc>" });
    const trial = new Trial(marked, 0);
    expect(trial.state.mode).toBe("visual");
    expect(play(trial, ":q!<CR>").at(-1)?.left).not.toBeNull();
    expect(trial.missing).not.toBeNull();
    expect(trial.state).toMatchObject({ mode: "visual", quit: null });
    expect(trial.keys).toEqual([]);
    play(trial, "<Esc>");
    expect(trial.missing).toBeNull();
    expect(trial.result(0, "unaided", false, true)).toMatchObject({ restarts: 0, keys: ["<Esc>"] });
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

describe("letters of the wanted text, pressed in Normal mode", () => {
  /** What the learner reads after the last of these keys. */
  const said = (t: VimTask, keys: string) => {
    const trial = new Trial(t, 0);
    play(trial, keys);
    return trial.slip;
  };
  const very = task({ start: "Careful, the soup is ▮hot.", goal: "Careful, the soup is very hot.", best: "ivery <Esc>", skills: ["insert"] });
  const fresh = task({ start: "Buy milk and ▮bread.", goal: "Buy milk and fresh bread.", best: "ifresh <Esc>", skills: ["insert"] });
  const NOW = "You are in Normal mode, so letters are commands.";
  const LATER = "In Normal mode letters are commands.";

  it("are explained, with the way back that fits", () => {
    // v e r y made yyy of hot.
    expect(said(very, "very")).toBe(`${NOW} Press u, then i, then type.`);
    // The space and the Esc that a quick typist adds change nothing about it.
    expect(said(very, "very <Esc>")).toBe(`${NOW} Press u, then i, then type.`);
    expect(said(very, "very <Esc>u")).toBe(`${NOW} Press i, then type.`);
    expect(said(very, "very <Esc>ui")).toBeNull();
    // gg goes to the f, and s takes it away and opens Insert mode.
    const eggs = task({ start: "▮flour\nsugar", goal: "eggs\nflour\nsugar", best: "ieggs<CR><Esc>" });
    expect(said(eggs, "eggs")).toBe(`${LATER} Press Esc, then u, then i, then type.`);
    expect(said(eggs, "eggs<CR><Esc>")).toBe(`${NOW} Press u, then i, then type.`);
  });

  it("send the learner back to the place first when the cursor has moved", () => {
    // f r: there is no r after the cursor. e goes to the end of bread, s takes its last letter and types.
    expect(said(fresh, "fresh")).toBe(`${LATER} Press Esc, then u.`);
    expect(said(fresh, "fresh<Esc>u")).toBe(`${NOW} Put the cursor back with the arrow keys, press i, then type.`);
  });

  it("speak of numbers too", () => {
    const phone = task({ start: "0712 ▮88 10", goal: "0712 45 88 10", best: "i45 <Esc>" });
    expect(said(phone, "45")).toBe("In Normal mode numbers are commands. Press Esc, then i, then type.");
  });

  it("name Insert mode and no key where the answer opens it in another way", () => {
    expect(said(task({ best: "ciwblue<Esc>" }), "blu")).toBe(`${NOW} Go to Insert mode first, then type.`);
    expect(said(task({ start: "a ▮red car", goal: "a yes car", best: "ciwyes<Esc>" }), "yes")).toBe(`${LATER} Press Esc, then u. Then go to Insert mode and type.`);
  });

  it("are seen in a task that begins in the middle of typing", () => {
    const red = task({ start: "my ▮car", before: "iold ", goal: "my old red car", best: "red <Esc>" });
    expect(said(red, "<Esc>red")).toBe(`${LATER} Press Esc, then u. Then go to Insert mode and type.`);
    const pears = task({ start: "apple▮s", before: "A wiht", goal: "apples and pears", best: "<C-u> and pears<Esc>" });
    expect(said(pears, "<Esc> and")).not.toBeNull();
  });

  it("are left alone while they may be meant as commands", () => {
    // One letter, two moves, and two that open Insert mode.
    expect(said(very, "v")).toBeNull();
    expect(said(task({}), "bl")).toBeNull();
    expect(said(task({ start: "▮you", goal: "bird you", best: "ibird <Esc>" }), "bi")).toBeNull();
    // Another letter in between.
    expect(said(very, "vewry")).toBeNull();
    // Typed in Insert mode.
    expect(said(very, "ivery")).toBeNull();
    // A task that ends without typing.
    expect(said(task({ start: "one ▮two", goal: "one", best: "hD" }), "one")).toBeNull();
  });

  it("are no slip when the answer presses the same keys", () => {
    const first = task({ start: "My fi▮rst words:", goal: "My first words:\nhello", best: "hello<Esc>ihello<Esc>" });
    expect(said(first, "hello")).toBeNull();
    const join = task({ start: "▮run\nswim", goal: "run\nswim\njoin us", best: "jojoin us<Esc>" });
    expect(said(join, "jo")).toBeNull();
    expect(said(join, "xujo")).toBeNull();
  });

  it("give way to what is left when the text is right all the same", () => {
    const trial = new Trial(very, 0);
    play(trial, "very<Esc>uivery ");
    expect(trial.missing).toBe("mode");
    expect(trial.slip).toBeNull();
  });
});
