import { describe, expect, it } from "vitest";
import { session, type } from "@/engine/testing";
import type { TestConfig } from "@/store/settings";
import { failReason, failRuleFor, formatDuration, modeId, runInfo, testTypeLabel, usesWordList } from "./config";

const BASE: TestConfig = {
  mode: "time",
  seconds: 30,
  words: 25,
  quoteLength: "all",
  tier: "200",
  punctuation: false,
  numbers: false,
};

describe("modeId", () => {
  it("names a timed test by its seconds", () => {
    expect(modeId(BASE)).toBe("time-30");
    expect(modeId({ ...BASE, seconds: 120 })).toBe("time-120");
  });

  it("names a word-count test by its words", () => {
    expect(modeId({ ...BASE, mode: "words" })).toBe("words-25");
  });

  it("names a quote test by the chosen length", () => {
    expect(modeId({ ...BASE, mode: "quote", quoteLength: "medium" })).toBe("quote-medium");
    expect(modeId({ ...BASE, mode: "quote" })).toBe("quote-all");
  });

  it("gives zen and custom plain names", () => {
    expect(modeId({ ...BASE, mode: "zen" })).toBe("zen");
    expect(modeId({ ...BASE, mode: "custom" })).toBe("custom");
  });
});

describe("failRuleFor", () => {
  it("maps each difficulty to the engine's fail rule", () => {
    expect(failRuleFor("normal")).toBe("none");
    expect(failRuleFor("expert")).toBe("wordError");
    expect(failRuleFor("master")).toBe("anyError");
  });
});

describe("usesWordList", () => {
  it("is true only for the modes that draw random words", () => {
    expect(usesWordList("time")).toBe(true);
    expect(usesWordList("words")).toBe(true);
    expect(usesWordList("quote")).toBe(false);
    expect(usesWordList("zen")).toBe(false);
    expect(usesWordList("custom")).toBe(false);
  });
});

describe("runInfo", () => {
  it("stores the word tier and toggles for word tests", () => {
    expect(runInfo({ ...BASE, tier: "1k", punctuation: true }, "expert")).toEqual({
      tier: "1k",
      punctuation: true,
      numbers: false,
      difficulty: "expert",
    });
  });

  it("stores the quote id for a quote, and no word tier", () => {
    expect(runInfo({ ...BASE, mode: "quote" }, "normal", { quoteId: "alice-1" })).toEqual({
      difficulty: "normal",
      quoteId: "alice-1",
    });
  });

  it("marks a practice run", () => {
    expect(runInfo({ ...BASE, mode: "custom" }, "normal", { practice: true })).toEqual({
      difficulty: "normal",
      practice: true,
    });
  });
});

describe("testTypeLabel", () => {
  it("describes a word test with its tier and toggles", () => {
    expect(testTypeLabel(BASE, "normal")).toBe("time 30 · top 200");
    expect(testTypeLabel({ ...BASE, mode: "words", words: 50, tier: "1k", punctuation: true, numbers: true }, "normal")).toBe(
      "words 50 · top 1,000 · punctuation · numbers",
    );
  });

  it("describes a quote by the length of the quote that came up", () => {
    expect(testTypeLabel({ ...BASE, mode: "quote" }, "normal", { quoteLength: "long" })).toBe("quote · long");
    expect(testTypeLabel({ ...BASE, mode: "quote", quoteLength: "short" }, "normal")).toBe("quote · short");
    expect(testTypeLabel({ ...BASE, mode: "quote" }, "normal")).toBe("quote");
  });

  it("adds the difficulty when it is not normal", () => {
    expect(testTypeLabel({ ...BASE, mode: "zen" }, "normal")).toBe("zen");
    expect(testTypeLabel({ ...BASE, mode: "custom" }, "master")).toBe("custom · master");
  });

  it("calls a practice run what it is", () => {
    expect(testTypeLabel({ ...BASE, mode: "custom" }, "normal", { practice: true })).toBe("custom · slow and missed words");
  });
});

describe("failReason", () => {
  it("is null for a run that did not fail", () => {
    const s = session("the cat");
    type(s, "the cat");
    expect(failReason(s.record())).toBeNull();
  });

  it("explains a master run that ended on a wrong key", () => {
    const s = session("the cat", { fail: "anyError" });
    type(s, "tx");
    expect(s.status).toBe("failed");
    expect(failReason(s.record())).toEqual({
      rule: "This run ends at the first wrong key.",
      detail: 'You pressed "x" where "h" was needed.',
    });
  });

  it("names no difficulty: the same rules end practice runs the learner never set to Master or Expert", () => {
    const anyError = session("the cat", { fail: "anyError" });
    type(anyError, "tx");
    const wordError = session("the cat", { fail: "wordError" });
    type(wordError, "teh ");
    for (const s of [anyError, wordError]) {
      expect(failReason(s.record())?.rule).not.toMatch(/master|expert/i);
    }
  });

  it("explains a master run that ended on an extra letter", () => {
    const s = session("to be", { fail: "anyError" });
    type(s, "too");
    expect(failReason(s.record())?.detail).toBe('You pressed "o" after the end of "to".');
  });

  it("explains an expert run that ended on a wrong word", () => {
    const s = session("the cat", { fail: "wordError" });
    type(s, "teh ");
    expect(s.status).toBe("failed");
    expect(failReason(s.record())).toEqual({
      rule: "This run ends when a word is sent with a mistake in it.",
      detail: 'You typed "teh" for "the".',
    });
  });

  it("explains a run that ended on a rejected key", () => {
    const s = session("the cat", { fail: "anyError", onError: "stopLetter" });
    type(s, "tx");
    expect(failReason(s.record())?.detail).toBe('You pressed "x" where "h" was needed.');
  });

  it("names the space bar and Enter in words", () => {
    const s = session("the cat", { fail: "anyError", onError: "stopLetter" });
    type(s, "t ");
    expect(failReason(s.record())?.detail).toBe('You pressed Space where "h" was needed.');
  });
});

describe("formatDuration", () => {
  it("shows short runs to a tenth of a second", () => {
    // 4,240 ms = 4.2 s
    expect(formatDuration(4240)).toBe("4.2s");
  });

  it("shows whole seconds under a minute", () => {
    expect(formatDuration(30_000)).toBe("30s");
    // 12,600 ms rounds to 13 s
    expect(formatDuration(12_600)).toBe("13s");
  });

  it("shows minutes and seconds from a minute up", () => {
    expect(formatDuration(60_000)).toBe("1:00");
    // 75,400 ms = 1 min 15 s
    expect(formatDuration(75_400)).toBe("1:15");
    expect(formatDuration(120_000)).toBe("2:00");
  });

  it("never rounds 59.6 s up to a 60 that reads as a minute", () => {
    // 59,600 ms rounds to 60 s, which is written 1:00
    expect(formatDuration(59_600)).toBe("1:00");
  });
});
