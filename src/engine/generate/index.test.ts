import { describe, expect, it } from "vitest";
import { createRng } from "../rng";
import * as drills from "./drills";
import * as groups from "./groups";
import * as generate from "./index";
import * as numbers from "./numbers";
import * as symbols from "./symbols";
import * as text from "./text";
import * as words from "./words";

const POOL = [
  "the", "and", "that", "have", "for", "not", "with", "you", "this", "but",
  "sad", "lad", "ask", "dad", "fall", "flask", "salad", "all", "add", "alas",
  "sale", "lake", "desk", "safe", "fake", "jade", "seal", "lead", "deal", "feel",
  "kid", "lid", "slid", "said", "dial", "skill", "fail", "jail", "sail", "silk",
];

describe("the generate index", () => {
  it("re-exports everything from every generator file", () => {
    const all = generate as Record<string, unknown>;
    for (const mod of [text, words, drills, groups, numbers, symbols]) {
      for (const [name, value] of Object.entries(mod)) expect(all[name], name).toBe(value);
    }
  });

  it("offers every generator named in the plan", () => {
    const names = [
      "normalizeTypeable", "tokenize", "restrictTo", "fixedSource",
      "wordsUsing", "randomWords", "wordStream", "pseudoWords", "oneHandWords", "weightedByHand",
      "repeatDrill", "reachReturn", "tellApart", "mixedKeys", "keyGroups", "lessonWords",
      "groupDrill", "wordsContaining",
      "plainNumbers", "dates", "times", "prices", "phoneLike", "measures", "numpadSequences",
      "emails", "urls", "mathExpressions", "bracketPairs", "symbolDrill", "shiftedPairs",
    ];
    const all = generate as Record<string, unknown>;
    for (const name of names) expect(typeof all[name], name).toBe("function");
  });
});

describe("every generator", () => {
  const N = 200;
  const left = new Set("qwertasdfgzxcvb");
  const right = new Set("yuiophjklnm");
  const hands = generate.oneHandWords(POOL, left, right);
  const allowed = new Set("asdfjkl;ei");

  /** One sample of each generator's output, as plain strings. */
  const samples: Record<string, string[]> = {
    wordsUsing: generate.wordsUsing(POOL, allowed),
    randomWords: generate.randomWords(POOL, createRng(1), N),
    wordStream: generate.wordStream(POOL, createRng(2)).next(N).map((t) => t.text),
    wordStreamPunctuationNumbers: generate
      .wordStream(POOL, createRng(3), { punctuation: true, numbers: true })
      .next(2000)
      .map((t) => t.text),
    pseudoWords: generate.pseudoWords([..."asdfjkle"], createRng(4), N),
    pseudoWordsNoVowel: generate.pseudoWords([..."fjdk"], createRng(5), N, { mustInclude: ";" }),
    oneHandWords: [...hands.left, ...hands.right, ...hands.alternating],
    repeatDrill: generate.repeatDrill(["f", "j"], createRng(6), N),
    reachReturn: generate.reachReturn("e", "d"),
    tellApart: generate.tellApart("e", ["d", "c", "r", "w"], createRng(7), N),
    mixedKeys: generate.mixedKeys(["e", "i"], [..."asdfjkl;"], createRng(8), N),
    keyGroups: generate.keyGroups([..."asdfjkl;"], createRng(9), N),
    lessonWords: generate.lessonWords(POOL, allowed, ["e", "i"], createRng(10), N),
    lessonWordsMadeUp: generate.lessonWords(POOL, new Set("fjdk;"), ["k", ";"], createRng(11), N),
    lessonWordsCapital: generate.lessonWords(POOL, allowed, ["D", "'"], createRng(12), N),
    groupDrill: generate.groupDrill(["th", "al", "sa"], createRng(13), { count: N, pool: POOL }),
    wordsContaining: generate.wordsContaining(POOL, "al", N),
    plainNumbers: generate.plainNumbers(createRng(14), N),
    dates: generate.dates(createRng(15), N),
    times: generate.times(createRng(16), N),
    prices: generate.prices(createRng(17), N),
    phoneLike: generate.phoneLike(createRng(18), N),
    measures: generate.measures(createRng(19), N),
    numpadSequences: generate.numpadSequences(createRng(20), N),
    emails: generate.emails(createRng(21), N),
    urls: generate.urls(createRng(22), N),
    mathExpressions: generate.mathExpressions(createRng(23), N),
    bracketPairs: generate.bracketPairs(createRng(24), N, ["()", "[]", "{}", "<>"]),
    symbolDrill: generate.symbolDrill([..."@#$%^&*~`|\\"], createRng(25), N),
    shiftedPairs: generate.shiftedPairs([["1", "!"], ["'", '"'], ["\\", "|"]], createRng(26), N),
    restrictTo: [generate.restrictTo("a sad lad; a salad", allowed)],
    normalizeTypeable: generate.normalizeTypeable("\u201Ccaf\u00E9\u201D \u2014 d\u00E9j\u00E0 vu\u2026").split("\n"),
  };

  it.each(Object.keys(samples))("%s returns only printable ASCII", (name) => {
    const out = samples[name];
    expect(out.length).toBeGreaterThan(0);
    for (const s of out) expect(s, name).toMatch(/^[\x20-\x7E]+$/);
  });

  it("returns things a session can show: no leading, trailing or doubled spaces", () => {
    for (const [name, out] of Object.entries(samples)) {
      for (const s of out) {
        expect(s, name).toBe(s.trim());
        expect(s, name).not.toMatch(/ {2}/);
      }
    }
  });

  it("can be joined, tokenized and typed", () => {
    // Every item, whatever generator made it, becomes whole tokens with no whitespace inside.
    for (const [name, out] of Object.entries(samples)) {
      const tokens = generate.tokenize(out.join(" "));
      expect(tokens.map((t) => t.text).join(" "), name).toBe(out.join(" "));
      expect(tokens[tokens.length - 1].sep, name).toBe("");
    }
  });
});
