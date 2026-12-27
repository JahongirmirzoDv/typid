import { describe, expect, it } from "vitest";
import { session, type } from "@/engine/testing";
import type { ResultRow } from "@/store/db";
import { DEFAULT_SETTINGS, type TestConfig } from "@/store/settings";
import {
  comparable,
  comparableModes,
  failReason,
  failRuleFor,
  formatDuration,
  modeId,
  ownTextKey,
  runInfo,
  settingsLabel,
  settingsOf,
  testTypeLabel,
  textKey,
  usesWordList,
  type Comparable,
} from "./config";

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

  it("marks a run typed against a friend's challenge, and changes nothing a best is compared by", () => {
    const info = runInfo(BASE, "normal", { challenge: true });
    expect(info).toEqual({ ...runInfo(BASE, "normal"), challenge: true });
    expect(comparable({ kind: "test", mode: "time-30", info }, { kind: "test", mode: "time-30", info: runInfo(BASE, "normal") })).toBe(true);
  });

  it("stores the length of the quote that came up, whichever length was asked for", () => {
    expect(runInfo({ ...BASE, mode: "quote" }, "normal", { quoteId: "alice-1", quoteLength: "long" })).toEqual({
      difficulty: "normal",
      quoteId: "alice-1",
      quoteLength: "long",
    });
    // No quote in hand: the length that was asked for is the one that will come up.
    expect(runInfo({ ...BASE, mode: "quote", quoteLength: "short" }, "normal")).toEqual({
      difficulty: "normal",
      quoteLength: "short",
    });
    // Outside quote mode a quote's length means nothing.
    expect(runInfo(BASE, "normal", { quoteLength: "long" })).not.toHaveProperty("quoteLength");
  });
});

describe("ownTextKey", () => {
  const custom: Comparable = { kind: "test", mode: "custom", info: { difficulty: "normal" } };
  /** The words of a run, as a session record lists them. */
  const words = (text: string) => text.split(" ").map((target) => ({ target }));

  it("says which text the learner's own text was, from the words of the run, and never keeps the text", () => {
    const key = ownTextKey(custom, words("My own words."));
    expect(key).toBe(textKey("My own words."));
    expect(key).not.toContain("own");
    // The same words, the same text; other words, another text.
    expect(ownTextKey(custom, words("My own words."))).toBe(key);
    expect(ownTextKey(custom, words("My own word."))).not.toBe(key);
  });

  it("has nothing to say for a run of slow and missed words: it is a new text every time", () => {
    expect(ownTextKey({ ...custom, info: { difficulty: "normal", practice: true } }, words("cat dog"))).toBeUndefined();
  });

  it("has nothing to say for any other run: only custom mode types the learner's own text", () => {
    expect(ownTextKey({ kind: "test", mode: "time-30" }, words("cat dog"))).toBeUndefined();
    expect(ownTextKey({ kind: "test", mode: "quote-all" }, words("cat dog"))).toBeUndefined();
    expect(ownTextKey({ kind: "practice", mode: "custom" }, words("cat dog"))).toBeUndefined();
    expect(ownTextKey(custom, [])).toBeUndefined();
  });
});

describe("textKey", () => {
  it("is the text's length and its FNV-1a hash, both in base 36", () => {
    // FNV-1a of "a": (0x811c9dc5 ^ 0x61) * 0x01000193 mod 2^32 = 0xe40c292c. One character long.
    expect(textKey("a")).toBe(`1.${(0xe40c292c).toString(36)}`);
    // Nothing to hash: the starting value, 0x811c9dc5.
    expect(textKey("")).toBe(`0.${(0x811c9dc5).toString(36)}`);
  });

  it("is the same for the same text and differs for another", () => {
    expect(textKey("the quick brown fox")).toBe(textKey("the quick brown fox"));
    expect(textKey("the quick brown fox")).not.toBe(textKey("the quick brown fax"));
  });
});

/** A saved test, as far as a comparison reads it. */
function test(mode: string, info?: ResultRow["info"]): Comparable {
  return { kind: "test", mode, info };
}

const TOP_200 = { tier: "200", punctuation: false, numbers: false, difficulty: "normal" };

describe("settingsOf", () => {
  it("reads the settings a test was saved with", () => {
    expect(settingsOf(test("time-30", { tier: "10k", punctuation: true, numbers: true, difficulty: "expert" }))).toEqual({
      test: "time-30",
      tier: "10k",
      punctuation: true,
      numbers: true,
      difficulty: "expert",
      quoteLength: null,
      text: null,
    });
  });

  it("counts a setting an older result did not keep as that setting's default", () => {
    const old = settingsOf(test("time-30"));
    expect(old).toMatchObject({ tier: "200", punctuation: false, numbers: false, difficulty: "normal" });
    // The same values a new learner starts with.
    expect(old).toMatchObject({
      tier: DEFAULT_SETTINGS.test.tier,
      punctuation: DEFAULT_SETTINGS.test.punctuation,
      numbers: DEFAULT_SETTINGS.test.numbers,
      difficulty: DEFAULT_SETTINGS.difficulty,
    });
    // The placement test stores its word list and nothing else.
    expect(settingsOf(test("placement-30", { tier: "200", placement: true }))).toMatchObject(TOP_200);
  });

  it("counts a value that is not a setting as the default too", () => {
    expect(settingsOf(test("time-30", { tier: 5, punctuation: "yes", numbers: 1, difficulty: "hard" }))).toMatchObject(TOP_200);
  });

  it("puts every quote under one test, with the length of the quote that was typed", () => {
    expect(settingsOf(test("quote-all", { quoteLength: "short" }))).toMatchObject({ test: "quote", quoteLength: "short" });
    expect(settingsOf(test("quote-long"))).toMatchObject({ test: "quote", quoteLength: "long" });
    // The quote that came up decides, not the length that was asked for.
    expect(settingsOf(test("quote-all", { quoteLength: "epic" })).quoteLength).toBe("epic");
    // An older result of "all" did not keep the length: it stays "all", the default.
    expect(settingsOf(test("quote-all", { quoteId: "alice-1" })).quoteLength).toBe("all");
    expect(DEFAULT_SETTINGS.test.quoteLength).toBe("all");
  });
});

describe("comparable", () => {
  it("is true for two tests of the same length with the same settings", () => {
    expect(comparable(test("time-30", TOP_200), test("time-30", { ...TOP_200 }))).toBe(true);
    const hard = { tier: "10k", punctuation: true, numbers: true, difficulty: "master" };
    expect(comparable(test("words-25", hard), test("words-25", { ...hard }))).toBe(true);
  });

  it("is false as soon as one setting differs", () => {
    const base = test("time-30", TOP_200);
    expect(comparable(base, test("time-60", TOP_200))).toBe(false);
    expect(comparable(base, test("words-25", TOP_200))).toBe(false);
    expect(comparable(base, test("time-30", { ...TOP_200, tier: "10k" }))).toBe(false);
    expect(comparable(base, test("time-30", { ...TOP_200, punctuation: true }))).toBe(false);
    expect(comparable(base, test("time-30", { ...TOP_200, numbers: true }))).toBe(false);
    expect(comparable(base, test("time-30", { ...TOP_200, difficulty: "expert" }))).toBe(false);
    // The case that started this: the 200 easiest words against the big list with punctuation and numbers.
    expect(comparable(base, test("time-30", { tier: "10k", punctuation: true, numbers: true, difficulty: "normal" }))).toBe(false);
  });

  it("compares an older result that lacks a setting as if it had the default", () => {
    expect(comparable(test("time-30"), test("time-30", TOP_200))).toBe(true);
    expect(comparable(test("time-30", { tier: "200" }), test("time-30", TOP_200))).toBe(true);
    expect(comparable(test("time-30"), test("time-30", { ...TOP_200, punctuation: true }))).toBe(false);
    expect(comparable(test("time-30"), test("time-30", { ...TOP_200, difficulty: "master" }))).toBe(false);
  });

  it("does not look at details that are not settings of the test", () => {
    expect(comparable(test("time-30", { ...TOP_200, layout: "qwerty" }), test("time-30", { ...TOP_200, layout: "dvorak" }))).toBe(true);
    expect(comparable(test("quote-short", { quoteId: "a" }), test("quote-short", { quoteId: "b" }))).toBe(true);
  });

  it("compares quotes by the length of the quote typed, however it was picked", () => {
    const short = test("quote-short", { difficulty: "normal", quoteId: "a", quoteLength: "short" });
    expect(comparable(short, test("quote-all", { difficulty: "normal", quoteId: "b", quoteLength: "short" }))).toBe(true);
    expect(comparable(short, test("quote-short", { difficulty: "normal", quoteId: "c" }))).toBe(true);
    expect(comparable(short, test("quote-all", { difficulty: "normal", quoteId: "d", quoteLength: "epic" }))).toBe(false);
    expect(comparable(short, test("quote-long", { difficulty: "normal", quoteId: "e" }))).toBe(false);
    expect(comparable(short, test("quote-short", { difficulty: "expert", quoteId: "a", quoteLength: "short" }))).toBe(false);
  });

  it("keeps older quote results of any length among themselves", () => {
    const old = test("quote-all", { difficulty: "normal", quoteId: "a" });
    expect(comparable(old, test("quote-all", { difficulty: "normal", quoteId: "b" }))).toBe(true);
    expect(comparable(old, test("quote-short", { difficulty: "normal", quoteId: "c" }))).toBe(false);
    expect(comparable(old, test("quote-all", { difficulty: "normal", quoteId: "d", quoteLength: "long" }))).toBe(false);
  });

  it("compares the learner's own text only with the same text", () => {
    const mine = test("custom", { difficulty: "normal", text: textKey("my own words") });
    expect(comparable(mine, test("custom", { difficulty: "normal", text: textKey("my own words") }))).toBe(true);
    expect(comparable(mine, test("custom", { difficulty: "normal", text: textKey("other words") }))).toBe(false);
    expect(comparable(mine, test("custom", { difficulty: "expert", text: textKey("my own words") }))).toBe(false);
  });

  it("compares an own text with nothing when the result does not say which text it was, not even with itself", () => {
    const unknown = test("custom", { difficulty: "normal" });
    expect(comparable(unknown, unknown)).toBe(false);
    expect(comparable(unknown, test("custom", { difficulty: "normal" }))).toBe(false);
    expect(comparable(unknown, test("custom", { difficulty: "normal", text: textKey("my own words") }))).toBe(false);
    const practice = test("custom", { difficulty: "normal", practice: true });
    expect(comparable(practice, practice)).toBe(false);
  });

  it("compares free typing with free typing", () => {
    expect(comparable(test("zen", { difficulty: "normal" }), test("zen", { difficulty: "normal" }))).toBe(true);
    expect(comparable(test("zen", { difficulty: "normal" }), test("custom", { difficulty: "normal" }))).toBe(false);
  });

  it("does not look at a word list on a test that has none", () => {
    // The site never saves one; a damaged or edited backup may hold it.
    const quote = test("quote-short", { difficulty: "normal", quoteLength: "short" });
    const stray = test("quote-short", { difficulty: "normal", quoteLength: "short", tier: "1k", punctuation: true, numbers: true });
    expect(comparable(quote, stray)).toBe(true);
    expect(settingsLabel(stray)).toBe(settingsLabel(quote));
    expect(comparable(test("zen"), test("zen", { tier: "5k" }))).toBe(true);
    // The placement test does draw from one.
    expect(comparable(test("placement-30", { tier: "200" }), test("placement-30", { tier: "1k" }))).toBe(false);
  });

  it("compares a practice mode only with the same options", () => {
    const practice = (mode: string, info?: Comparable["info"]): Comparable => ({ kind: "practice", mode, info });
    expect(comparable(practice("practice-sprint", { words: 50 }), practice("practice-sprint", { words: 50 }))).toBe(true);
    expect(comparable(practice("practice-sprint", { words: 50 }), practice("practice-sprint", { words: 100 }))).toBe(false);
    expect(comparable(practice("practice-top-words", { tier: "200" }), practice("practice-top-words", { tier: "10k" }))).toBe(false);
    expect(comparable(practice("practice-code", { language: "python" }), practice("practice-code", { language: "html" }))).toBe(false);
    // Which quote or which day it was is not an option of the mode.
    expect(comparable(practice("practice-quotes", { quoteId: "a" }), practice("practice-quotes", { quoteId: "b" }))).toBe(true);
    expect(comparable(practice("practice-daily", { day: "2026-12-26" }), practice("practice-daily", { day: "2026-12-27" }))).toBe(true);
  });

  it("compares the other runs that are not tests by what was run, whatever their details", () => {
    const lesson: Comparable = { kind: "lesson", mode: "home-fj.3", info: { unit: "home-fj" } };
    expect(comparable(lesson, { kind: "lesson", mode: "home-fj.3" })).toBe(true);
    expect(comparable(lesson, { kind: "lesson", mode: "home-fj.4", info: { unit: "home-fj" } })).toBe(false);
    // The same id under another kind is another thing.
    expect(comparable({ kind: "practice", mode: "time-30" }, test("time-30"))).toBe(false);
  });
});

describe("comparableModes", () => {
  it("is the mode itself for most runs", () => {
    expect(comparableModes("time-30")).toEqual(["time-30"]);
    expect(comparableModes("custom")).toEqual(["custom"]);
    expect(comparableModes("home-fj.3")).toEqual(["home-fj.3"]);
  });

  it("is every quote id for a quote: the same quote length is stored under more than one", () => {
    const modes = comparableModes("quote-short");
    expect(modes).toEqual(expect.arrayContaining(["quote-all", "quote-short", "quote-medium", "quote-long", "quote-epic"]));
    expect(comparableModes("quote-all")).toEqual(modes);
  });
});

describe("settingsLabel", () => {
  it("names the word list and what was switched on, in the words of the result screen", () => {
    expect(settingsLabel(test("time-30", TOP_200))).toBe("top 200");
    expect(settingsLabel(test("words-50", { tier: "10k", punctuation: true, numbers: true, difficulty: "normal" }))).toBe(
      "top 10,000 · punctuation · numbers",
    );
    // The same words as the result screen, without the test's own name.
    expect(`time 30 · ${settingsLabel(test("time-30", { ...TOP_200, tier: "1k", punctuation: true }))}`).toBe(
      testTypeLabel({ ...BASE, tier: "1k", punctuation: true }, "normal"),
    );
  });

  it("adds the difficulty when it is not normal", () => {
    expect(settingsLabel(test("time-30", { ...TOP_200, difficulty: "expert" }))).toBe("top 200 · expert");
  });

  it("reads an older result with the defaults", () => {
    expect(settingsLabel(test("time-30"))).toBe("top 200");
  });

  it("names a quote by its length", () => {
    expect(settingsLabel(test("quote-all", { difficulty: "normal", quoteLength: "medium" }))).toBe("medium");
    expect(settingsLabel(test("quote-epic", { difficulty: "master" }))).toBe("epic · master");
    expect(settingsLabel(test("quote-all", { difficulty: "normal" }))).toBe("any length");
  });

  it("has nothing to say about a test with no settings", () => {
    expect(settingsLabel(test("zen", { difficulty: "normal" }))).toBe("");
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
