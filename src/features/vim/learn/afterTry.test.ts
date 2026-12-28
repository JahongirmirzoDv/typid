import { describe, expect, it } from "vitest";
import type { VimTask } from "@/content/vim/types";
import { run } from "@/engine/vim/index";
import { parseKeys } from "@/engine/vim/keys";
import { startTask } from "@/engine/vim/task";
import type { VimTry } from "../types";
import { checkWords, commandLeftOut, lookAt, rightInCheck } from "./afterTry";

const word: VimTask = { say: "Change Monday.", start: "See you on Mo▮nday at five.", goal: "See you on Friday at five.", best: "ciwFriday<Esc>", skills: ["change-word"] };

function tried(task: VimTask, keys: string, more: Partial<VimTry> = {}): VimTry {
  const { events } = run(startTask(task), keys);
  return { task, hint: "unaided", reached: true, proved: true, keys: parseKeys(keys), events, helped: false, restarts: 0, waitMs: 0, ms: 0, ...more };
}
const met = new Set(["change-word", "delete-move", "word-back", "hjkl"]);
/** Two steps to the start of the word, six letters out, then typing. */
const SLOW = "hhxxxxxxiFriday<Esc>";

describe("lookAt: what a try shows", () => {
  it("has nothing to say about a good one", () => {
    const seen = lookAt(tried(word, "ciwFriday<Esc>"), met);
    expect(seen.rating).toBe("par");
    expect(seen.advice).toBeNull();
    expect(seen.habits).toEqual([]);
    expect([...seen.used]).toContain("change-word");
  });

  it("sees a slow way, and gives one piece of advice", () => {
    const seen = lookAt(tried(word, SLOW), met);
    expect(seen.rating).toBe("long");
    expect(seen.habits).toEqual(["delete-one-by-one"]);
    expect(seen.advice).toMatchObject({ kind: "habit", habit: "delete-one-by-one", keys: "ciwFriday<Esc>" });
  });

  it("says nothing about commands that were not met", () => {
    const seen = lookAt(tried(word, SLOW), new Set(["hjkl"]));
    expect(seen.habits).toEqual([]);
    expect(seen.advice).toMatchObject({ kind: "shorter" });
  });

  it("calls nothing a habit that the good answer does too", () => {
    const five: VimTask = { say: "Go to five.", start: "▮a\nb\nc\nd\ne\nf", goal: "a\nb\nc\nd\ne\n▮f", best: "jjjjj", skills: ["hjkl"] };
    expect(lookAt(tried(five, "kjjjjj"), new Set(["hjkl", "count-move"])).habits).toEqual([]);
  });

  it("leaves a task with the keys shown, and one that was skipped, alone", () => {
    expect(lookAt(tried(word, SLOW, { hint: "guided", helped: true }), met)).toMatchObject({ advice: null, habits: [] });
    expect(lookAt(tried(word, "hhxxxx", { reached: false }), met)).toMatchObject({ advice: null, habits: [] });
  });
});

describe("commandLeftOut: what to do once more with", () => {
  const left = (t: VimTry) => commandLeftOut(t, lookAt(t, met).used);

  it("is the command the task is about, when it was solved in another way", () => {
    // Two steps back, then to the end of the word: as good as ciw, but it is not ciw.
    expect(left(tried(word, "bcwFriday<Esc>"))).toBe("change-word");
    expect(left(tried(word, "bcwFriday<Esc>", { hint: "prompted" }))).toBe("change-word");
  });

  it("is nothing when it was used", () => {
    expect(left(tried(word, "ciwFriday<Esc>"))).toBeNull();
    expect(left(tried(word, "hhciwFriday<Esc>"))).toBeNull();
  });

  it("is nothing with the keys on the screen, after a skip, or while the second text is still wrong", () => {
    expect(left(tried(word, "bcwFriday<Esc>", { hint: "guided" }))).toBeNull();
    expect(left(tried(word, "bcw", { reached: false }))).toBeNull();
    expect(left(tried(word, "bcwFriday<Esc>", { proved: false }))).toBeNull();
  });

  it("is nothing when the good answer does not use it either, or no key could show it", () => {
    expect(left(tried({ ...word, best: "bcwFriday<Esc>" }, "bcwFriday<Esc>"))).toBeNull();
    expect(left(tried({ ...word, skills: [] }, "bcwFriday<Esc>"))).toBeNull();
    expect(left(tried({ ...word, skills: ["no-such-command"] }, "bcwFriday<Esc>"))).toBeNull();
  });

  it("knows a recording that worked on the second text as used", () => {
    const task: VimTask = { say: "", start: "▮a\nb", goal: "a.\nb.", best: "qaA.<Esc>jq@a", skills: ["macro-recipe", "record"], proof: { start: "▮c\nd", goal: "c.\nd.", say: "" } };
    expect(left(tried(task, "qaA.<Esc>jq@a"))).toBeNull();
    expect(left(tried(task, "A.<Esc>jA.<Esc>"))).toBe("macro-recipe");
  });
});

describe("rightInCheck", () => {
  // Best: ciw and Esc, 4 command keys and 6 typed. The limit is floor(1.5 × 4 + 2) = 8 and floor(1.5 × 6 + 5) = 14.
  it("needs a first try that is not too long", () => {
    expect(rightInCheck(tried(word, "ciwFriday<Esc>"))).toBe(true);
    // hh, six x, i and Esc are 10 command keys.
    expect(rightInCheck(tried(word, SLOW))).toBe(false);
    expect(rightInCheck(tried(word, "ciwFriday<Esc>", { helped: true }))).toBe(false);
    expect(rightInCheck(tried(word, "ciwFriday<Esc>", { restarts: 1 }))).toBe(false);
    expect(rightInCheck(tried(word, "ciwFriday<Esc>", { proved: false }))).toBe(false);
  });
});

describe("checkWords", () => {
  it("says why a task that was reached does not count", () => {
    const say = (more: Partial<VimTry>, keys = "ciwFriday<Esc>") => checkWords(tried(word, keys, more));
    expect(say({})).toBe("Right.");
    expect(say({}, SLOW)).toMatch(/^The text is right, but/);
    expect(say({ helped: true })).toMatch(/help/);
    expect(say({ restarts: 1 })).toMatch(/first try/);
    expect(say({ proved: false })).toMatch(/second text/);
    expect(say({ reached: false })).toBe("Skipped.");
  });
});
