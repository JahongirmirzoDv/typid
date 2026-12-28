import { describe, expect, it } from "vitest";
import type { VimQuestion } from "@/content/vim/types";
import { bare, choicesAreTexts } from "./QuestionView";

const question = (more: Partial<VimQuestion>): VimQuestion => ({ ask: "What is left?", choices: ["", ""], answer: 0, why: "", skills: [], ...more });

describe("choicesAreTexts", () => {
  it("is true when the right choice is the text that the keys leave", () => {
    expect(choicesAreTexts(question({ runs: { keys: "x", gives: "▮bc" }, choices: ["▮bc", "▮abc"] }))).toBe(true);
  });
  it("is true too when the choice does not say where the cursor is, so that two spaces stay two", () => {
    expect(choicesAreTexts(question({ runs: { keys: "diW", gives: "Pay ▮ now" }, choices: ["Pay  now", "Pay 12 now"] }))).toBe(true);
    expect(choicesAreTexts(question({ runs: { keys: "x", gives: "▮;milk" }, choices: ["`;milk`", "milk"] }))).toBe(true);
  });
  it("is false for sentences", () => {
    expect(choicesAreTexts(question({ runs: { keys: "j", gives: "one\ntw▮o" }, choices: ["On the o of two", "On the t"] }))).toBe(false);
    expect(choicesAreTexts(question({ choices: ["Deletes a word", "Deletes a line"] }))).toBe(false);
  });
});

describe("bare", () => {
  it("takes away the backticks around a whole text only", () => {
    expect(bare("`;milk`")).toBe(";milk");
    expect(bare("press `x` now")).toBe("press `x` now");
  });
});
