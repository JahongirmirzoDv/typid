import { describe, expect, it } from "vitest";
import { confusions, keySamples, missedWords, pairSamples, slowWords } from "./keystats";
import { computeStats } from "./stats";
import { session, type } from "./testing";
import type { KeySample, LogEvent, Stats, WordResult } from "./types";

/** A hand-built "char" event; it is correct when `typed` equals `expected`. */
function char(t: number, word: number, pos: number, typed: string, expected: string | null, first = true): LogEvent {
  return { type: "char", t, word, pos, typed, expected, correct: typed === expected, first };
}

/** A Stats object whose only meaningful part is its word list. */
function statsWith(words: WordResult[]): Stats {
  return {
    wpm: 0,
    raw: 0,
    accuracy: 100,
    consistency: null,
    durationMs: 0,
    chars: { correct: 0, incorrect: 0, extra: 0, missed: 0 },
    keystrokes: { correct: 0, incorrect: 0 },
    perSecond: [],
    words,
  };
}

function word(index: number, target: string, wpm: number | null, correct = true): WordResult {
  return { index, target, typed: correct ? target : "x", correct, ms: wpm === null ? null : 1000, wpm };
}

describe("keySamples", () => {
  it("times each key from the keystroke before it", () => {
    const s = session("ab cd");
    // Keystrokes at 1000, 1120, 1240, 1360 and 1480 ms: every gap is 120 ms.
    type(s, "ab cd", 1000, 120);
    // toStrictEqual: a right key carries no `typed`, and no `meta` when none was given.
    expect(keySamples(s.log)).toStrictEqual([
      { key: "a", ms: null, correct: true }, // first keystroke of the session
      { key: "b", ms: 120, correct: true },
      { key: " ", ms: 120, correct: true },
      { key: "c", ms: null, correct: true }, // first letter of a word: the wait is reading ahead, not a slow c
      { key: "d", ms: 120, correct: true },
    ]);
  });

  it("records a wrong key against the key that was wanted, with no time", () => {
    const s = session("abc def");
    // a@0, x@100 (wanted b), c@200, space@300 submits the wrong word "axc".
    type(s, "axc ");
    expect(keySamples(s.log)).toEqual([
      { key: "a", ms: null, correct: true },
      { key: "b", ms: null, correct: false, typed: "x" },
      { key: "c", ms: 100, correct: true }, // 200 - 100, measured from the wrong key
      { key: " ", ms: 100, correct: true }, // 300 - 200: the word was wrong, the space bar was the right key
    ]);
  });

  it("does not blame the space bar for a typo in the word before it", () => {
    const s = session("have a nice day");
    // "hxve" is sent with a wrong letter; Space is the right key all three times it is pressed.
    type(s, "hxve a nice day");
    const spaces = keySamples(s.log).filter((k) => k.key === " ");
    expect(spaces).toStrictEqual([
      { key: " ", ms: 100, correct: true },
      { key: " ", ms: 100, correct: true },
      { key: " ", ms: 100, correct: true },
    ]);
    // The typo is held against the letter that was wanted, and only that.
    expect(confusions(keySamples(s.log))).toEqual([{ expected: "a", typed: "x", count: 1 }]);
  });

  it("gives no sample for a space pressed before the end of a word", () => {
    const s = session("have fun");
    // h@0, a@100, space@200 skips "ve": a letter was wanted there, so this says nothing about Space.
    type(s, "ha fun");
    expect(keySamples(s.log).map((k) => k.key)).toEqual(["h", "a", "f", "u", "n"]);
  });

  it("gives no sample for a Space that stop-on-word refuses because of a typo", () => {
    const s = session("have a", { onError: "stopWord" });
    // h@0 x@100 v@200 e@300, space@400 refused (the word is wrong), 4 backspaces@500-800,
    // h@900 a@1000 v@1100 e@1200, space@1300 (second try at that place), a@1400.
    type(s, "hxve <<<<have a");
    expect(s.log.filter((e) => e.type === "blocked")).toHaveLength(1);
    const samples = keySamples(s.log);
    // Space was the right key both times; no "Space instead of Space".
    expect(samples.filter((k) => k.key === " ")).toEqual([]);
    expect(confusions(samples)).toEqual([{ expected: "a", typed: "x", count: 1 }]);
    // The final "a" comes right after a space, so it has no time.
    expect(samples.at(-1)).toEqual({ key: "a", ms: null, correct: true });
  });

  it("does not blame Space when Enter is refused on a mistyped last word", () => {
    const s = session("go on", { onError: "stopWord" });
    // The last word has no separator of its own: Space and Enter both send it.
    type(s, "go ox\n");
    expect(s.log.at(-1)).toMatchObject({ type: "blocked", typed: "\n", expected: "\n" });
    expect(confusions(keySamples(s.log))).toEqual([{ expected: "n", typed: "x", count: 1 }]);
  });

  it("samples only the first attempt at a position", () => {
    const s = session("abc");
    // a@0, x@100, backspace@200, b@300 (second attempt at position 1), c@400.
    type(s, "ax<bc");
    expect(keySamples(s.log)).toEqual([
      { key: "a", ms: null, correct: true },
      { key: "b", ms: null, correct: false, typed: "x" },
      { key: "c", ms: 100, correct: true }, // 400 - 300: the retyped b still counts as the previous keystroke
    ]);
  });

  it("counts a rejected key as a wrong first attempt", () => {
    const s = session("ab cd", { onError: "stopLetter" });
    // x@0 rejected (wanted a), a@100 (second attempt), b@200, Enter@300 rejected (wanted space),
    // space@400 (second attempt), c@500, d@600.
    type(s, "xab\n cd");
    expect(keySamples(s.log)).toEqual([
      { key: "a", ms: null, correct: false, typed: "x" },
      { key: "b", ms: 100, correct: true }, // 200 - 100
      { key: " ", ms: null, correct: false, typed: "\n" },
      { key: "c", ms: null, correct: true }, // first letter of a word
      { key: "d", ms: 100, correct: true }, // 600 - 500
    ]);
  });

  it("drops gaps under 40 ms or over 2000 ms", () => {
    const s = session("abcdef");
    s.input("a", 0);
    s.input("b", 39); // gap 39: too fast to be a real press
    s.input("c", 79); // gap 40: kept
    s.input("d", 2079); // gap 2000: kept
    s.input("e", 4080); // gap 2001: a pause, not a slow key
    s.input("f", 4200); // gap 120
    expect(keySamples(s.log).map((k) => k.ms)).toEqual([null, null, 40, 2000, null, 120]);
  });

  it("gives no sample for a character typed past the end of a word", () => {
    const s = session("a bc");
    // a@0, x@100 (extra), space@200 submits the wrong word "ax", b@300, c@400.
    type(s, "ax bc");
    expect(keySamples(s.log)).toEqual([
      { key: "a", ms: null, correct: true },
      { key: " ", ms: 100, correct: true }, // 200 - 100: right key, though the word went wrong
      { key: "b", ms: null, correct: true },
      { key: "c", ms: 100, correct: true },
    ]);
  });

  it("measures from an extra character, not from the key before it", () => {
    // b is pressed 100 ms after the extra x, and 1000 ms after a.
    const log = [char(0, 0, 0, "a", "a"), char(900, 0, 1, "x", null), char(1000, 1, 0, "b", "b")];
    expect(keySamples(log).map((k) => k.ms)).toEqual([null, 100]);
  });

  it("blames only the letter that was left out", () => {
    const s = session("morning light");
    // m@0 r@100 n@200 i@300 n@400 g@500 space@600: the o is missing and every key pressed is right.
    type(s, "mrning light");
    expect(keySamples(s.log).slice(0, 8)).toStrictEqual([
      { key: "m", ms: null, correct: true },
      { key: "o", ms: null, correct: false }, // nothing was pressed instead of it
      { key: "r", ms: 100, correct: true },
      { key: "n", ms: 100, correct: true },
      { key: "i", ms: 100, correct: true },
      { key: "n", ms: 100, correct: true },
      { key: "g", ms: 100, correct: true },
      { key: " ", ms: 100, correct: true },
    ]);
    expect(confusions(keySamples(s.log))).toEqual([]);
  });

  it("holds two letters in the wrong order against the one that came too late", () => {
    const s = session("the cat");
    // t@0 e@100 h@200 space@300: e came early, h came late.
    type(s, "teh ");
    expect(keySamples(s.log)).toStrictEqual([
      { key: "t", ms: null, correct: true },
      { key: "h", ms: null, correct: false },
      { key: "e", ms: null, correct: true }, // right, but its time belongs to no key
      { key: " ", ms: 100, correct: true },
    ]);
  });

  it("holds an extra letter against the one that was wanted there, unless it only repeats the last", () => {
    const wrong = session("the cat");
    type(wrong, "tghe ");
    expect(keySamples(wrong.log).filter((k) => !k.correct)).toEqual([{ key: "h", ms: null, correct: false, typed: "g" }]);
    const doubled = session("the cat");
    type(doubled, "thhe ");
    expect(keySamples(doubled.log).filter((k) => !k.correct)).toEqual([]);
    // e@300 is timed from the second h@200.
    expect(keySamples(doubled.log)[2]).toEqual({ key: "e", ms: 100, correct: true });
  });

  it("blames one key when a lesson refuses everything typed after a letter that was left out", () => {
    const s = session("the cat sat", { onError: "stopLetter" });
    // "e cat" is refused key by key where the h belongs, then the learner looks up and goes on.
    type(s, "te cathe cat sat");
    expect(s.log.filter((e) => e.type === "blocked")).toHaveLength(5);
    expect(keySamples(s.log).filter((k) => !k.correct)).toStrictEqual([{ key: "h", ms: null, correct: false }]);
  });

  it("names the separator the word wanted", () => {
    const s = session("ab\ncd");
    type(s, "ab\ncd");
    expect(keySamples(s.log).map((k) => k.key)).toEqual(["a", "b", "\n", "c", "d"]);
  });

  it("carries the physical-key details through", () => {
    const s = session("aB");
    s.input("a", 0, { code: "KeyA" });
    s.input("B", 150, { code: "KeyB", shift: "left" });
    expect(keySamples(s.log)).toStrictEqual([
      { key: "a", ms: null, correct: true, meta: { code: "KeyA" } },
      { key: "B", ms: 150, correct: true, meta: { code: "KeyB", shift: "left" } },
    ]);
  });

  it("returns nothing for an empty log", () => {
    expect(keySamples([])).toEqual([]);
  });
});

describe("pairSamples", () => {
  it("times letter pairs inside a word, never across a space", () => {
    const s = session("abc de");
    // a@0 b@90 c@180 space@270 d@360 e@450
    type(s, "abc de", 0, 90);
    expect(pairSamples(s.log)).toEqual([
      { pair: "ab", ms: 90 },
      { pair: "bc", ms: 90 },
      { pair: "de", ms: 90 },
    ]);
  });

  it("skips a pair when either letter was wrong", () => {
    const s = session("abcd");
    // a ok, x (wanted b), c ok, d ok: only "cd" has two right first attempts in a row.
    type(s, "axcd");
    expect(pairSamples(s.log)).toEqual([{ pair: "cd", ms: 100 }]);
  });

  it("skips a pair when a letter was retyped", () => {
    const s = session("abcd");
    // a@0, x@100, backspace@200, b@300 (second attempt), c@400, d@500.
    type(s, "ax<bcd");
    // "ab" and "bc" involve the retyped b; only "cd" is clean.
    expect(pairSamples(s.log)).toEqual([{ pair: "cd", ms: 100 }]);
  });

  it("never times a pair across a letter that was left out", () => {
    const s = session("morning");
    // "mr", with the o missing between them, is no pair. "rn", "ni", "in" and "ng" are.
    type(s, "mrning");
    expect(pairSamples(s.log).map((p) => p.pair)).toEqual(["rn", "ni", "in", "ng"]);
  });

  it("skips the pairs around two letters in the wrong order", () => {
    const s = session("there");
    // t e h r e: only "re" was typed as a pair.
    type(s, "tehre");
    expect(pairSamples(s.log)).toEqual([{ pair: "re", ms: 100 }]);
  });

  it("drops gaps under 40 ms or over 2000 ms", () => {
    const s = session("abcde");
    s.input("a", 0);
    s.input("b", 30); // 30: dropped
    s.input("c", 70); // 40: kept
    s.input("d", 2070); // 2000: kept
    s.input("e", 4071); // 2001: dropped
    expect(pairSamples(s.log)).toEqual([
      { pair: "bc", ms: 40 },
      { pair: "cd", ms: 2000 },
    ]);
  });

  it("needs adjacent positions in the same word", () => {
    const log = [
      char(0, 0, 0, "a", "a"),
      char(100, 0, 2, "c", "c"), // position 1 was skipped
      char(200, 1, 3, "d", "d"), // adjacent position, different word
    ];
    expect(pairSamples(log)).toEqual([]);
  });

  it("keeps doubled letters as a pair", () => {
    const s = session("all");
    type(s, "all", 0, 110);
    expect(pairSamples(s.log)).toEqual([
      { pair: "al", ms: 110 },
      { pair: "ll", ms: 110 },
    ]);
  });
});

describe("missedWords", () => {
  it("lists wrong submitted words once each, in the order they were met", () => {
    const s = session("ab cd ef ab");
    // "ax" (wrong), "cd" (right), "eg" (wrong), "ay" (wrong again), each submitted with a space.
    type(s, "ax cd eg ay ");
    expect(missedWords(computeStats(s.record()))).toEqual(["ab", "ef"]);
  });

  it("ignores a word that was never submitted", () => {
    const s = session("ab cd");
    type(s, "ab cx"); // the last word is wrong but still being typed
    expect(missedWords(computeStats(s.record()))).toEqual([]);
  });
});

describe("slowWords", () => {
  const stats = statsWith([
    word(0, "the", 60),
    word(1, "quick", 30),
    word(2, "brown", 45),
    word(3, "fox", null), // no speed known: skipped
    word(4, "jumps", 20, false), // wrong: skipped, however slow
    word(5, "over", 50),
    word(6, "lazy", 25),
    word(7, "quick", 28),
  ]);

  it("returns the slowest fifth of the correct words, slowest first", () => {
    // Six correct words have a speed. A fifth of 6 is 1.2, rounded up to 2: lazy (25), quick (28).
    expect(slowWords(stats)).toEqual(["lazy", "quick"]);
  });

  it("removes duplicates after taking the share", () => {
    // Half of 6 is 3: lazy (25), quick (28), quick (30) -> quick is listed once.
    expect(slowWords(stats, 0.5)).toEqual(["lazy", "quick"]);
  });

  it("returns every timed correct word for a share of 1", () => {
    expect(slowWords(stats, 1)).toEqual(["lazy", "quick", "brown", "over", "the"]);
  });

  it("does not round an exact share up", () => {
    // 15 correct words, speeds 10..24. A fifth of 15 is exactly 3 (0.2 * 15 is 3.0000000000000004 in floats).
    const many = statsWith(Array.from({ length: 15 }, (_, i) => word(i, `w${i}`, 10 + i)));
    expect(slowWords(many)).toEqual(["w0", "w1", "w2"]);
  });

  it("returns nothing for a share of 0 or an empty session", () => {
    expect(slowWords(stats, 0)).toEqual([]);
    expect(slowWords(statsWith([]))).toEqual([]);
  });
});

describe("confusions", () => {
  it("counts which key was pressed instead of which, most common first", () => {
    const wrong = (key: string, typed: string): KeySample => ({ key, ms: null, correct: false, typed });
    const samples: KeySample[] = [
      wrong("e", "r"),
      wrong("i", "o"),
      { key: "e", ms: 120, correct: true }, // right: ignored
      wrong("e", "w"),
      wrong("e", "r"),
      { key: " ", ms: null, correct: false }, // wrong word, no `typed`: ignored
      wrong("i", "o"),
      wrong("e", "r"),
    ];
    // e->r three times, i->o twice, e->w once.
    expect(confusions(samples)).toEqual([
      { expected: "e", typed: "r", count: 3 },
      { expected: "i", typed: "o", count: 2 },
      { expected: "e", typed: "w", count: 1 },
    ]);
  });

  it("keeps equal counts in the order they first happened", () => {
    const samples: KeySample[] = [
      { key: "b", ms: null, correct: false, typed: "v" },
      { key: "a", ms: null, correct: false, typed: "s" },
    ];
    expect(confusions(samples).map((c) => c.expected)).toEqual(["b", "a"]);
  });

  it("works on samples taken from a real session", () => {
    const s = session("abc abc");
    type(s, "axc ayc"); // b was hit as x, then as y
    expect(confusions(keySamples(s.log))).toEqual([
      { expected: "b", typed: "x", count: 1 },
      { expected: "b", typed: "y", count: 1 },
    ]);
  });
});
