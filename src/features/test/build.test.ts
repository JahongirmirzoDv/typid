import { describe, expect, it } from "vitest";
import { WORDS_200 } from "@/content/words";
import { createRng } from "@/engine/rng";
import type { TypingSession } from "@/engine/session";
import type { TestConfig } from "@/store/settings";
import { LONG_TEXT_WORDS, buildSession, customTokens, pickQuote, runLength, sessionOptions, type Quote, type RunSpec } from "./build";

const BASE: TestConfig = {
  mode: "time",
  seconds: 30,
  words: 25,
  quoteLength: "all",
  tier: "200",
  punctuation: false,
  numbers: false,
};

const RULES = { onError: "continue", backspace: "free", difficulty: "normal" } as const;

const QUOTES: Quote[] = [
  { id: "a", text: "Short one here.", source: "Book A", author: "Ann", length: "short" },
  { id: "b", text: "A medium quote\nwith a line break in it.", source: "Book B", author: "Bob", length: "medium" },
  { id: "c", text: "Another short one.", source: "Book C", author: "Cy", length: "short" },
  { id: "d", text: "This one is long enough to be long.", source: "Book D", author: "Di", length: "long" },
];

function spec(over: Partial<RunSpec> = {}): RunSpec {
  return { config: BASE, seed: "seed-1", rules: RULES, pool: WORDS_200, quote: null, custom: null, ...over };
}

function targets(s: TypingSession, count = s.words.length): string[] {
  return s.words.slice(0, count).map((w) => w.target);
}

/** Types every word of a session correctly, one key every 100 ms. */
function typeAll(s: TypingSession): void {
  let t = 0;
  for (let guard = 0; guard < 100_000 && s.status !== "finished"; guard++) {
    const ch = s.expected();
    if (ch === null) break;
    s.input(ch, (t += 100));
  }
}

describe("sessionOptions", () => {
  it("ends a timed test on the clock", () => {
    expect(sessionOptions({ ...BASE, seconds: 60 }, RULES).end).toEqual({ kind: "time", seconds: 60 });
  });

  it("ends a word test on the word count", () => {
    expect(sessionOptions({ ...BASE, mode: "words", words: 50 }, RULES).end).toEqual({ kind: "words", count: 50 });
  });

  it("ends quotes and custom text at the end of the text", () => {
    expect(sessionOptions({ ...BASE, mode: "quote" }, RULES).end).toEqual({ kind: "text" });
    expect(sessionOptions({ ...BASE, mode: "custom" }, RULES).end).toEqual({ kind: "text" });
  });

  it("passes on the mistake and backspace rules and maps difficulty to a fail rule", () => {
    const o = sessionOptions(BASE, { onError: "stopWord", backspace: "off", difficulty: "expert" });
    expect(o.onError).toBe("stopWord");
    expect(o.backspace).toBe("off");
    expect(o.fail).toBe("wordError");
    expect(sessionOptions(BASE, { ...RULES, difficulty: "master" }).fail).toBe("anyError");
    expect(sessionOptions(BASE, RULES).fail).toBe("none");
  });
});

describe("pickQuote", () => {
  it("returns null when there is nothing to pick from", () => {
    expect(pickQuote([], "all", createRng(1))).toBeNull();
    expect(pickQuote(QUOTES, "epic", createRng(1))).toBeNull();
  });

  it("keeps to the chosen length", () => {
    for (let seed = 0; seed < 20; seed++) {
      expect(pickQuote(QUOTES, "short", createRng(seed))?.length).toBe("short");
    }
    expect(pickQuote(QUOTES, "long", createRng(7))?.id).toBe("d");
  });

  it("picks from every length when the choice is all", () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 60; seed++) seen.add(pickQuote(QUOTES, "all", createRng(seed))!.id);
    expect([...seen].sort()).toEqual(["a", "b", "c", "d"]);
  });

  it("gives the same quote for the same seed", () => {
    expect(pickQuote(QUOTES, "all", createRng("x"))).toBe(pickQuote(QUOTES, "all", createRng("x")));
  });
});

describe("customTokens", () => {
  it("makes pasted text typeable and joins lines with spaces", () => {
    // Curly quotes become straight; the line break and the double space are one space each.
    expect(customTokens("\u201CHi\u201D  there\nyou")).toEqual([
      { text: '"Hi"', sep: " " },
      { text: "there", sep: " " },
      { text: "you", sep: "" },
    ]);
  });

  it("can keep line breaks as Enter", () => {
    expect(customTokens("one two\nthree", true)).toEqual([
      { text: "one", sep: " " },
      { text: "two", sep: "\n" },
      { text: "three", sep: "" },
    ]);
  });

  it("drops what a keyboard cannot type", () => {
    // The accent comes off the e; the Chinese character has no plain-keyboard form and goes.
    expect(customTokens("  \n \u00e9\u4e2d ")).toEqual([{ text: "e", sep: "" }]);
  });

  it("gives nothing for text with nothing to type", () => {
    expect(customTokens(" \n\t ")).toEqual([]);
    expect(customTokens("\u4e2d\u6587")).toEqual([]);
  });
});

describe("buildSession", () => {
  it("builds an endless timed test from the word list", () => {
    const s = buildSession(spec());
    expect(s.options.end).toEqual({ kind: "time", seconds: 30 });
    // An endless stream starts with one batch of 100 words and tops itself up.
    expect(s.words).toHaveLength(100);
    for (const w of s.words) {
      expect(WORDS_200).toContain(w.target);
      expect(w.sep).toBe(" ");
    }
  });

  it("gives the same text for the same seed and a new text for a new seed", () => {
    const a = targets(buildSession(spec()), 12);
    expect(targets(buildSession(spec()), 12)).toEqual(a);
    expect(targets(buildSession(spec({ seed: "seed-2" })), 12)).not.toEqual(a);
  });

  it("builds a word test of exactly the chosen length", () => {
    const s = buildSession(spec({ config: { ...BASE, mode: "words", words: 10 } }));
    expect(s.words).toHaveLength(10);
    expect(s.words[9].sep).toBe("");
    expect(s.options.end).toEqual({ kind: "words", count: 10 });
  });

  it("adds punctuation and numbers when they are switched on", () => {
    const s = buildSession(spec({ config: { ...BASE, punctuation: true, numbers: true } }));
    const text = targets(s).join(" ");
    // A punctuated stream opens with a capital and has sentence ends and digits within 100 words.
    expect(text[0]).toBe(text[0].toUpperCase());
    expect(text).toMatch(/[.?!]/);
    expect(text).toMatch(/\d/);
  });

  it("types a quote word for word", () => {
    const s = buildSession(spec({ config: { ...BASE, mode: "quote" }, quote: QUOTES[1] }));
    expect(targets(s).join(" ")).toBe("A medium quote with a line break in it.");
    expect(s.options.end).toEqual({ kind: "text" });
    expect(s.words.at(-1)?.sep).toBe("");
  });

  it("types custom text, with Enter where line breaks are kept", () => {
    const s = buildSession(
      spec({ config: { ...BASE, mode: "custom" }, custom: { text: "one two\nthree", keepNewlines: true } }),
    );
    expect(s.words.map((w) => w.sep)).toEqual([" ", "\n", ""]);
  });

  it("ends a one-word custom text when its last letter is typed", () => {
    const s = buildSession(spec({ config: { ...BASE, mode: "custom" }, custom: { text: "hello", keepNewlines: false } }));
    typeAll(s);
    expect(s.status).toBe("finished");
  });

  it("feeds a long custom text in batches and still reaches its end", () => {
    const count = LONG_TEXT_WORDS + 50;
    const text = Array.from({ length: count }, (_, i) => `w${i}`).join(" ");
    const s = buildSession(spec({ config: { ...BASE, mode: "custom" }, custom: { text, keepNewlines: false } }));
    // Only the first batch is in memory at the start.
    expect(s.words).toHaveLength(100);
    typeAll(s);
    expect(s.status).toBe("finished");
    expect(s.words).toHaveLength(count);
    expect(s.words.at(-1)?.target).toBe(`w${count - 1}`);
  });

  it("applies the difficulty", () => {
    expect(buildSession(spec({ rules: { ...RULES, difficulty: "master" } })).options.fail).toBe("anyError");
  });

  it("gives an empty session when there is nothing to type yet", () => {
    expect(buildSession(spec({ pool: null })).words).toHaveLength(0);
    expect(buildSession(spec({ config: { ...BASE, mode: "quote" } })).words).toHaveLength(0);
    expect(buildSession(spec({ config: { ...BASE, mode: "custom" } })).words).toHaveLength(0);
    expect(buildSession(spec({ config: { ...BASE, mode: "zen" } })).words).toHaveLength(0);
  });
});

describe("runLength", () => {
  it("is the word count of a test with a fixed length", () => {
    expect(runLength(spec({ config: { ...BASE, mode: "words", words: 50 } }))).toBe(50);
    // "A medium quote with a line break in it." is 9 words.
    expect(runLength(spec({ config: { ...BASE, mode: "quote" }, quote: QUOTES[1] }))).toBe(9);
    expect(runLength(spec({ config: { ...BASE, mode: "custom" }, custom: { text: "one two\nthree", keepNewlines: true } }))).toBe(3);
  });

  it("counts every word of a long custom text, not just the first batch", () => {
    const text = Array.from({ length: LONG_TEXT_WORDS + 50 }, (_, i) => `w${i}`).join(" ");
    expect(runLength(spec({ config: { ...BASE, mode: "custom" }, custom: { text, keepNewlines: false } }))).toBe(LONG_TEXT_WORDS + 50);
  });

  it("is null for tests with no fixed length, and zero while there is no text", () => {
    expect(runLength(spec())).toBeNull();
    expect(runLength(spec({ config: { ...BASE, mode: "zen" } }))).toBeNull();
    expect(runLength(spec({ config: { ...BASE, mode: "quote" } }))).toBe(0);
  });
});
