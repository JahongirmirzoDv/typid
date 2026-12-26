import { describe, expect, it } from "vitest";
import { TypingSession } from "@/engine/session";
import { computeStats } from "@/engine/stats";
import type { SessionOptions, Token } from "@/engine/types";
import { keystrokesPerHour, resultNotes, wordsToForgive, type NoteInput } from "./notes";

const tokens = (text: string): Token[] => text.split(" ").map((w) => ({ text: w, sep: " " as const }));

/** A finished run: `keys` typed into `text`, one key every `step` ms. */
function run(text: string, keys: string, options: Partial<SessionOptions> = {}, step = 200) {
  const session = new TypingSession(tokens(text), options);
  [...keys].forEach((ch, i) => session.input(ch, i * step));
  const record = session.record();
  return { record, stats: computeStats(record), failed: record.status === "failed" };
}

const notes = (modeId: string, r: ReturnType<typeof run>, extra: Partial<NoteInput> = {}) =>
  resultNotes({ modeId, ...r, ...extra });

describe("keystrokesPerHour", () => {
  it("is correct characters per hour", () => {
    // "12 34" as 1 2 space 3 4: 5 correct characters, the last at 800 ms.
    // 5 / 0.8 s = 6.25 a second = 22,500 an hour
    expect(keystrokesPerHour(run("12 34", "12 34").stats)).toBe(22_500);
  });

  it("is zero for a run with no time in it", () => {
    expect(keystrokesPerHour(run("12", "").stats)).toBe(0);
  });
});

describe("wordsToForgive", () => {
  it("lists the words that were right every time they came up", () => {
    // "cat" right twice; "dog" right once and wrong once; "owl" never reached.
    const r = run("cat dog cat dog owl", "cat dog cat dxg ");
    expect(wordsToForgive(r.stats)).toEqual(["cat"]);
  });

  it("forgives nothing in a run with no finished word", () => {
    expect(wordsToForgive(run("cat", "c").stats)).toEqual([]);
  });
});

describe("resultNotes", () => {
  it("has nothing to add for an ordinary mode", () => {
    expect(notes("sprint", run("ab cd", "ab cd"))).toEqual([]);
  });

  it("names the best burst", () => {
    const lines = notes("bursts", run("ab cd", "ab cd"), { partWpms: [41.2, 58.7, 50] });
    expect(lines).toEqual(["Best burst: 59 wpm, burst 2 of 3."]);
  });

  it("compares a race with the best it was run against", () => {
    const r = run("ab cd", "ab cd"); // 5 characters in 800 ms = 75 wpm
    expect(r.stats.wpm).toBe(75);
    expect(notes("race", r, { pace: { wpm: 70, label: "Your best" } })).toEqual(["You beat your best of 70 wpm by 5."]);
    expect(notes("race", r, { pace: { wpm: 80.4, label: "Your best" } })).toEqual([
      "Your best of 80 wpm still stands. You were 5 wpm behind.",
    ]);
    expect(notes("race", r)).toEqual(["That is your first race at this length. Next time its bar runs beside you."]);
  });

  it("says how far a zero-mistake run got", () => {
    const failed = run("ab cd ef", "ab cx", { fail: "anyError" });
    expect(failed.failed).toBe(true);
    expect(notes("zero-mistake", failed)).toEqual(["You typed 1 of 3 words before the first mistake."]);
    const clean = run("ab cd ef", "ab cd ef", { fail: "anyError" });
    expect(notes("zero-mistake", clean)).toEqual(["No mistakes in 3 words. A clean run."]);
  });

  it("counts the keys must-correct stopped", () => {
    const r = run("ab cd", "axb cyzd", { onError: "stopLetter" });
    expect(notes("must-correct", r)).toEqual(["3 wrong keys were stopped. Each one had to be put right before you could go on."]);
    expect(notes("must-correct", run("ab cd", "ab cd", { onError: "stopLetter" }))).toEqual([
      "Not one wrong key. Every press was right the first time.",
    ]);
  });

  it("praises slow and steady above 98% accuracy", () => {
    const clean = run("ab cd", "ab cd");
    const pace = { wpm: 27, label: "Target pace" };
    expect(notes("slow-steady", clean, { pace })).toEqual([
      "100% accuracy. That calm, clean typing is what speed is built on.",
      "The target pace was 27 wpm. You typed at 75.",
    ]);
    // a b space c x: 4 of 5 keys right = 80%
    const sloppy = run("ab cd", "ab cx");
    expect(notes("slow-steady", sloppy, { pace })[0]).toBe(
      "Accuracy was 80%. Go a little slower next time and aim for 98% or better.",
    );
  });

  it("tells a blind run how many mistakes went unseen", () => {
    expect(notes("blind", run("ab cd", "ax cd"))).toEqual(["You made 1 mistake you could not see. The word history shows where."]);
    expect(notes("blind", run("ab cd", "ab cd"))).toEqual(["No mistakes, and you could not see any of it."]);
  });

  it("reports missed words that were typed right", () => {
    expect(notes("missed-words", run("ab cd", "ab cd"), { forgiven: 2 })).toEqual([
      "2 words were right every time. They move down your list.",
    ]);
    expect(notes("missed-words", run("ab cd", "ab cd"), { forgiven: 0 })).toEqual([
      "No word was right every time yet. They stay on your list.",
    ]);
  });

  it("reminds about the wrong Shift key in any mode that checks it", () => {
    const r = run("Ab Cd", "Ab Cd");
    // Every slip was a capital letter, so the hand was typing "the letter".
    expect(notes("capitals", r, { wrongShift: 1, wrongCapitals: 1 })).toEqual([
      "One key was typed with the wrong Shift key. Shift is held by the hand that is not typing the letter.",
    ]);
    expect(notes("capitals", r, { wrongShift: 3, wrongCapitals: 3 })).toEqual([
      "3 keys were typed with the wrong Shift key. Shift is held by the hand that is not typing the letter.",
    ]);
    expect(notes("capitals", r, { wrongShift: 0, wrongCapitals: 0 })).toEqual([]);
    expect(notes("capitals", r)).toEqual([]);
  });

  it("does not call a symbol a letter", () => {
    const r = run("Who? Me!", "Who? Me!");
    // The one slip was ? or !: a key was pressed, not a letter typed.
    expect(notes("punctuation", r, { wrongShift: 1, wrongCapitals: 0 })).toEqual([
      "One key was typed with the wrong Shift key. Shift is held by the hand that is not pressing the key.",
    ]);
    // Four slips, one of them a capital: with a symbol among them, the note speaks of the key.
    expect(notes("punctuation", r, { wrongShift: 4, wrongCapitals: 1 })).toEqual([
      "4 keys were typed with the wrong Shift key. Shift is held by the hand that is not pressing the key.",
    ]);
  });

  it("speaks of the key when it is not told what the slips were", () => {
    // True of a capital and of a symbol alike, so it is never wrong.
    const r = run("Who? Me!", "Who? Me!");
    expect(notes("punctuation", r, { wrongShift: 2 })).toEqual([
      "2 keys were typed with the wrong Shift key. Shift is held by the hand that is not pressing the key.",
    ]);
    expect(notes("capitals", r, { wrongShift: 1 })[0]).not.toContain("letter");
  });

  it("gives the number pad its speed in keystrokes per hour", () => {
    const lines = notes("numpad", run("12 34", "12 34"), { offPad: 2 });
    expect(lines).toEqual([
      "22,500 keystrokes per hour.",
      "2 keys came from the number row. Keep your hand on the number pad for this drill.",
    ]);
  });

  it("says whether the daily run counted, and the streak", () => {
    const today = { wpm: 54.4, accuracy: 97.6, at: 1 };
    expect(notes("daily", run("ab cd", "ab cd"), { daily: { counted: true, streak: 3, today } })).toEqual([
      "Today's result is saved: 54 wpm at 97%. You have played 3 days in a row.",
    ]);
    expect(notes("daily", run("ab cd", "ab cd"), { daily: { counted: false, streak: 1, today } })).toEqual([
      "Today's counted result stays 54 wpm at 97%. This run was extra practice. You have played 1 day in a row.",
    ]);
  });

  it("marks the page of a book", () => {
    expect(notes("books", run("ab cd", "ab cd"), { book: { page: 11, pages: 142, last: false } })).toEqual([
      "Page 12 of 142 is done. Your bookmark is saved.",
    ]);
    expect(notes("books", run("ab cd", "ab cd"), { book: { page: 141, pages: 142, last: true } })).toEqual([
      "That was the last page. You have reached the end of the book.",
    ]);
  });

  it("says which pages of a book the story jumps over next", () => {
    // Page 60 (index 59) is done and index 60 is left out: the next page to type is 62.
    expect(notes("books", run("ab cd", "ab cd"), { book: { page: 59, pages: 142, last: false, leftOut: [60] } })).toEqual([
      "Page 60 of 142 is done. Your bookmark is saved.",
      "Page 61 is left out: it has words that are offensive today.",
    ]);
    expect(notes("books", run("ab cd", "ab cd"), { book: { page: 59, pages: 142, last: false, leftOut: [] } })).toEqual([
      "Page 60 of 142 is done. Your bookmark is saved.",
    ]);
  });

  it("does not call a page the last one when the pages after it are left out", () => {
    expect(notes("books", run("ab cd", "ab cd"), { book: { page: 353, pages: 355, last: true, leftOut: [354] } })).toEqual([
      "Page 355 is left out: it has words that are offensive today.",
      "You have reached the end of the book.",
    ]);
  });

  it("never claims that a whole book was typed: some pages are left out", () => {
    for (const last of [true, false]) {
      const lines = notes("books", run("ab cd", "ab cd"), { book: { page: 141, pages: 142, last } });
      expect(lines.join(" ")).not.toMatch(/whole book|every page/i);
    }
  });

  it("counts the words right by ear and from memory", () => {
    const r = run("ab cd ef", "ab cx ef");
    expect(notes("dictation", r)).toEqual(["2 of 3 words right by ear."]);
    expect(notes("memory", r)).toEqual(["2 of 3 words right from memory."]);
  });
});
