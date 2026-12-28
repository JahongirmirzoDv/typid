import { describe, expect, it } from "vitest";
import { CODE, CODE_LANGUAGES } from "@/content/code";
import { knownKeysAfter } from "@/content/curriculum";
import { charsForFinger, handFor } from "@/content/keyboard";
import { getLayout } from "@/content/layouts";
import { BIGRAMS, DOUBLES, ENDINGS, TRIGRAMS } from "@/content/ngrams";
import { SENTENCES } from "@/content/sentences";
import { FINGERS, PRINTABLE, type Finger } from "@/content/types";
import { WORDS_200 } from "@/content/words";
import words10k from "@/content/words/en-10k.json";
import words1k from "@/content/words/en-1k.json";
import words5k from "@/content/words/en-5k.json";
import type { KeyStat } from "@/engine/adaptive";
import { TypingSession } from "@/engine/session";
import type { Token } from "@/engine/types";
import type { Quote } from "@/features/test/build";
import { modeLabel } from "@/features/stats/format";
import {
  CATALOG,
  FINGER_CHOICES,
  LANGUAGE_CHOICES,
  MODE_IDS,
  MODE_INFOS,
  SLOW_MISSED_RESULT,
  defaultOptions,
  hrefOf,
  isLink,
  modeInfo,
  pageOf,
  resultModeOf,
  sanitizeOptions,
  toggleKey,
} from "./catalog";
import { MODES, getMode } from "./modes";
import type { Built, PracticeContext } from "./types";

const QUOTES: Quote[] = [
  { id: "q-short", text: "It was a bright cold day, and the clocks were striking.", source: "A Book", author: "A. Writer", length: "short" },
  {
    id: "q-medium",
    text: "The road went on for miles between the hedges.\nNobody passed us, and the only sound was the wind in the wires overhead, which sang.",
    source: "Another Book",
    author: "B. Writer",
    length: "medium",
  },
];

const stat = (emaMs: number, n = 30, emaErr = 0): KeyStat => ({ n, emaMs, emaErr, lastSeen: 0 });

function ctx(over: Partial<PracticeContext> & { id?: string } = {}): PracticeContext {
  const { id, ...rest } = over;
  const mode = id ? getMode(id) : undefined;
  return {
    seed: "seed-1",
    options: mode ? defaultOptions(mode) : {},
    layout: getLayout("qwerty"),
    knownKeys: knownKeysAfter(["home-fj", "home-dk", "home-sl", "home-a-semicolon"]),
    pools: { "200": WORDS_200, "1k": words1k, "5k": words5k, "10k": words10k },
    rules: { onError: "continue", backspace: "free" },
    targetWpm: 30,
    now: 1_700_000_000_000,
    day: "2026-03-14",
    keyStats: {},
    pairStats: {},
    missed: [],
    quotes: QUOTES,
    averageWpm: null,
    bestWpm: null,
    text: null,
    ...rest,
  };
}

/** Builds a mode with its default options, changed by `options`. */
function build(id: string, options: Record<string, string> = {}, over: Partial<PracticeContext> = {}): Built {
  const mode = getMode(id);
  if (!mode) throw new Error(`no mode ${id}`);
  return mode.build(ctx({ ...over, options: { ...defaultOptions(mode), ...options } }));
}

/** What the session would hold: the fixed tokens, or the first words of the stream. */
function words(built: Built, take = 120): Token[] {
  if (built.tokens) return built.tokens;
  const end = built.session.end;
  return built.source ? built.source.next(end?.kind === "words" ? end.count : take) : [];
}

const texts = (built: Built) => words(built).map((t) => t.text);
const chars = (built: Built) => new Set(texts(built).join(""));
const within = (built: Built, allowed: string) => [...chars(built)].filter((ch) => !allowed.includes(ch));

const LOWER = "abcdefghijklmnopqrstuvwxyz";
const UPPER = LOWER.toUpperCase();
const DIGITS = "0123456789";

/** Data that lets every mode build something, so the general rules can be checked on all of them. */
const FULL: Partial<PracticeContext> = {
  missed: [
    { word: "their", count: 3 },
    { word: "because", count: 2 },
    { word: "through", count: 1 },
  ],
  pairStats: { th: stat(400), ou: stat(300), in: stat(90), er: stat(250), qu: stat(500, 3) },
  averageWpm: 50,
  bestWpm: 62,
  text: "It is a truth universally acknowledged.\nA second paragraph follows here.",
};

function buildFull(id: string, over: Partial<PracticeContext> = {}): Built {
  const mode = getMode(id)!;
  const options = { ...defaultOptions(mode), ...(id === "pick-key" ? { keys: "qz" } : {}) };
  return mode.build(ctx({ ...FULL, ...over, options }));
}

/** The modes that have a text to type. */
const PLAYED = MODE_INFOS.map((m) => m.id);

describe("the registry", () => {
  it("has a builder for every mode of the player and nothing else", () => {
    expect(MODES.map((m) => m.id)).toEqual(PLAYED);
    for (const m of MODES) expect(typeof m.build).toBe("function");
  });

  it("has a page for every one of them, and for the one where the learner writes", () => {
    expect(MODE_IDS.filter((id) => !PLAYED.includes(id))).toEqual(["your-words"]);
    expect(MODE_IDS.length).toBe(CATALOG.filter((e) => !isLink(e)).length);
    expect(pageOf("your-words")).toMatchObject({ group: "text", title: "Your own words" });
    // It has no text, so the player does not know it.
    expect(modeInfo("your-words")).toBeUndefined();
    expect(getMode("your-words")).toBeUndefined();
    expect(pageOf("trainer")).toBeUndefined();
    expect(CATALOG.filter((e) => e.id === "trainer" || e.id === "your-words").map(hrefOf)).toEqual(["/trainer/", "/practice/your-words/"]);
  });

  it("uses unique ids that are safe in a URL", () => {
    const ids = CATALOG.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z][a-z0-9-]*$/);
  });

  it("offers about 28 modes, every one with a title, a description and what it trains", () => {
    expect(CATALOG.length).toBeGreaterThanOrEqual(28);
    for (const e of CATALOG) {
      expect(e.title.length).toBeGreaterThan(2);
      expect(e.about.length).toBeGreaterThan(10);
      expect(e.trains.length).toBeGreaterThan(3);
    }
  });

  it("keeps a run of slow and missed words apart from every mode's results", () => {
    // It is stored as practice, but under no card's id: My own text must not show it as its best.
    expect(SLOW_MISSED_RESULT).toMatch(/^practice-/);
    expect(CATALOG.map(resultModeOf)).not.toContain(SLOW_MISSED_RESULT);
    expect(SLOW_MISSED_RESULT).not.toBe("practice-own-text");
    // The history lists it in plain words.
    expect(modeLabel("practice", SLOW_MISSED_RESULT)).toBe("slow and missed words");
  });

  it("does not promise a whole book: pages with offensive words are left out, and it says so", () => {
    const about = modeInfo("books")!.about;
    expect(about).not.toMatch(/whole book/i);
    expect(about).toBe(
      "Type a classic book, a page at a time. Pages with words that are offensive today are left out. Your place is saved.",
    );
  });

  it("links the smart trainer instead of running it", () => {
    const trainer = CATALOG.find((e) => e.id === "trainer")!;
    expect(isLink(trainer) && trainer.href).toBe("/trainer/");
    expect(getMode("trainer")).toBeUndefined();
  });

  it("gives every option a default that is one of its choices", () => {
    for (const m of MODES) {
      for (const o of m.options) {
        if (o.kind === "keys") continue;
        expect(o.choices.map((c) => c.value)).toContain(o.default);
      }
    }
  });

  it("lists the code languages and the fingers the content has", () => {
    expect(LANGUAGE_CHOICES.map((c) => c.value)).toEqual([...CODE_LANGUAGES]);
    expect(LANGUAGE_CHOICES.map((c) => c.label)).toEqual(CODE_LANGUAGES.map((l) => CODE[l].name));
    expect(FINGER_CHOICES.map((c) => c.value)).toEqual(FINGERS.filter((f) => !f.endsWith("thumb")));
  });

  it("cleans stored options", () => {
    const sprint = getMode("sprint")!;
    expect(sanitizeOptions(sprint, { words: "50", extra: "x" })).toEqual({ words: "50" });
    expect(sanitizeOptions(sprint, { words: "7" })).toEqual({ words: "25" });
    expect(sanitizeOptions(sprint, null)).toEqual({ words: "25" });
    const pick = getMode("pick-key")!;
    expect(sanitizeOptions(pick, { keys: "qqz xj" })).toEqual({ keys: "qzx" });
  });

  it("adds and removes picked keys, making room past the limit", () => {
    expect(toggleKey("", "q", 3)).toBe("q");
    expect(toggleKey("qz", "x", 3)).toBe("qzx");
    expect(toggleKey("qzx", "z", 3)).toBe("qx");
    // A fourth key pushes the oldest one out.
    expect(toggleKey("qzx", "j", 3)).toBe("zxj");
  });
});

describe("every mode", () => {
  it.each(PLAYED)("%s builds something to type from typeable characters", (id) => {
    const built = buildFull(id);
    expect(built.empty).toBeUndefined();
    const list = words(built);
    expect(list.length).toBeGreaterThan(0);
    for (const t of list) {
      expect(t.text.length).toBeGreaterThan(0);
      expect(t.text).not.toMatch(/\s/);
      for (const ch of t.text) expect(PRINTABLE).toContain(ch);
    }
    expect(Boolean(built.tokens) !== Boolean(built.source)).toBe(true);
  });

  it.each(PLAYED)("%s gives the same text for the same seed", (id) => {
    expect(texts(buildFull(id))).toEqual(texts(buildFull(id)));
  });

  it.each(PLAYED)("%s builds a session that can be typed to the end", (id) => {
    const built = buildFull(id);
    const session = new TypingSession(built.tokens ?? built.source!, built.session);
    expect(session.words.length).toBeGreaterThan(0);
    expect(session.expected()).toBe(session.words[0].target[0]);
  });

  it.each(PLAYED)("%s splits into parts that add up to the whole text", (id) => {
    const built = buildFull(id);
    if (!built.parts) return;
    expect(built.tokens).toBeDefined();
    expect(built.parts.reduce((a, b) => a + b, 0)).toBe(built.tokens!.length);
    for (const n of built.parts) expect(n).toBeGreaterThan(0);
  });

  it("gives a new text for a new seed, except where the text is fixed", () => {
    // Books, own text and the daily text are given; missed words are a fixed set in a new order;
    // a quote or a code snippet is picked from a short list, so two seeds can land on the same one.
    const fixed = new Set(["books", "own-text", "daily", "quotes", "code"]);
    for (const id of PLAYED) {
      if (fixed.has(id)) continue;
      const a = texts(buildFull(id, { seed: "one" })).join(" ");
      const b = texts(buildFull(id, { seed: "two" })).join(" ");
      expect(a, id).not.toBe(b);
    }
  });

  it("never fails a run except in zero mistakes", () => {
    for (const id of PLAYED) {
      const fail = buildFull(id).session.fail ?? "none";
      expect(fail, id).toBe(id === "zero-mistake" ? "anyError" : "none");
    }
  });
});

describe("speed", () => {
  it.each(["10", "25", "50"])("a sprint of %s words has exactly that many lower-case words", (n) => {
    const built = build("sprint", { words: n });
    expect(built.session.end).toEqual({ kind: "words", count: Number(n) });
    expect(built.tokens).toHaveLength(Number(n));
    expect(within(built, LOWER)).toEqual([]);
  });

  it("top words is a 60 second stream from the chosen list", () => {
    const small = build("top-words", { tier: "200" });
    expect(small.session.end).toEqual({ kind: "time", seconds: 60 });
    expect(small.source).toBeDefined();
    for (const w of texts(small)) expect(WORDS_200).toContain(w);

    const big = build("top-words", { tier: "10k" });
    const seen = texts(big);
    for (const w of seen) expect(words10k).toContain(w);
    // 120 random words out of 9,854: some are bound to be outside the top 200.
    expect(seen.some((w) => !WORDS_200.includes(w))).toBe(true);
    expect(big.info).toMatchObject({ tier: "10k" });
  });

  it("falls back to the bundled words while a bigger list is not loaded", () => {
    const built = build("top-words", { tier: "5k" }, { pools: { "200": WORDS_200 } });
    for (const w of texts(built)) expect(WORDS_200).toContain(w);
  });

  it("bursts are ten parts of ten words", () => {
    const built = build("bursts");
    expect(built.tokens).toHaveLength(100);
    expect(built.parts).toEqual([10, 10, 10, 10, 10, 10, 10, 10, 10, 10]);
    expect(built.session.end).toEqual({ kind: "text" });
    expect(within(built, LOWER)).toEqual([]);
  });

  it("race paces the learner's best, when there is one", () => {
    const first = build("race", { words: "25" });
    expect(first.tokens).toHaveLength(25);
    expect(first.pace).toBeUndefined();

    const again = build("race", { words: "100" }, { bestWpm: 61.6 });
    expect(again.tokens).toHaveLength(100);
    expect(again.pace).toEqual({ wpm: 61.6, label: "Your best" });
    expect(again.info).toMatchObject({ words: 100 });
  });
});

describe("accuracy", () => {
  it("zero mistakes ends at the first wrong key", () => {
    const built = build("zero-mistake", { words: "25" });
    expect(built.session.fail).toBe("anyError");
    expect(built.tokens).toHaveLength(25);

    const session = new TypingSession(built.tokens!, built.session);
    const wrong = built.tokens![0].text[0] === "x" ? "y" : "x";
    expect(session.input(wrong, 0).ended).toBe("failed");
  });

  it("must correct holds the caret until the right key", () => {
    const built = build("must-correct");
    expect(built.session.onError).toBe("stopLetter");
    expect(built.tokens).toHaveLength(50);

    const session = new TypingSession(built.tokens!, built.session);
    const wrong = built.tokens![0].text[0] === "x" ? "y" : "x";
    expect(session.input(wrong, 0).blocked).toBe(true);
    expect(session.words[0].typed).toBe("");
  });

  it("slow and steady sets the pace a little under the learner's average", () => {
    // 90% of 50 wpm = 45
    expect(build("slow-steady", {}, { averageWpm: 50 }).pace).toEqual({ wpm: 45, label: "Target pace" });
    // No history: 90% of the 30 wpm target = 27
    expect(build("slow-steady", {}, { averageWpm: null, targetWpm: 30 }).pace).toEqual({ wpm: 27, label: "Target pace" });
    // Only with results is there a usual speed to speak of.
    expect(build("slow-steady", {}, { averageWpm: 50 }).note).toBe("Stay with the bar at 45 wpm. It is a little under your usual speed, so every key can be right.");
    expect(build("slow-steady", {}, { averageWpm: null, targetWpm: 30 }).note).toBe("Stay with the bar at 27 wpm, so every key can be right.");
    expect(build("slow-steady").tokens).toHaveLength(40);
    // A pace nobody could follow is capped.
    expect(build("slow-steady", {}, { averageWpm: 90_000 }).pace?.wpm).toBe(200);
    expect(build("slow-steady", {}, { averageWpm: 2 }).pace?.wpm).toBe(5);
  });

  it("the other accuracy modes follow the learner's own rules", () => {
    const built = build("blind", {}, { rules: { onError: "stopWord", backspace: "currentWord" } });
    expect(built.session).toMatchObject({ onError: "stopWord", backspace: "currentWord", fail: "none" });
    expect(getMode("blind")!.play.blind).toBe(true);
  });
});

describe("weak spots", () => {
  it("missed words come three times each and never twice in a row", () => {
    const built = build("missed-words", {}, { missed: FULL.missed });
    const list = texts(built);
    expect(list).toHaveLength(9);
    for (const w of ["their", "because", "through"]) expect(list.filter((x) => x === w)).toHaveLength(3);
    for (let i = 1; i < list.length; i++) expect(list[i]).not.toBe(list[i - 1]);
  });

  it("missed words says so when there are none", () => {
    const built = build("missed-words");
    expect(built.tokens).toBeUndefined();
    expect(built.empty).toMatch(/no missed words/i);
  });

  it("slowest pairs drills the weakest pairs with words that contain them", () => {
    const built = build("slow-pairs", {}, { pairStats: FULL.pairStats });
    // "qu" has only 3 attempts, so it is not judged yet; "in" is fast but still one of the four known pairs.
    const pairs = ["th", "ou", "er", "in"];
    expect(built.note).toContain("th, ou, er");
    expect(built.note).not.toContain("qu");
    const list = texts(built);
    expect(list).toHaveLength(40);
    for (const w of list) expect(pairs.some((p) => w.includes(p))).toBe(true);
    expect(list.some((w) => w.length > 2)).toBe(true);
    expect(within(built, LOWER)).toEqual([]);
  });

  it("slowest pairs says so before there is anything to judge", () => {
    expect(build("slow-pairs").empty).toMatch(/not enough typing/i);
  });

  it("pick a key gives words that contain the chosen keys", () => {
    const built = build("pick-key", { keys: "qz" });
    const list = texts(built);
    expect(list).toHaveLength(40);
    for (const w of list) expect(/[qz]/.test(w)).toBe(true);
    expect(list.some((w) => w.includes("q"))).toBe(true);
    expect(list.some((w) => w.includes("z"))).toBe(true);
    expect(within(built, LOWER)).toEqual([]);

    const semi = build("pick-key", { keys: ";" });
    for (const w of texts(semi)) expect(w).toContain(";");
    expect(within(semi, LOWER + ";")).toEqual([]);
  });

  it("pick a key waits for a choice", () => {
    expect(build("pick-key", { keys: "" }).empty).toMatch(/pick/i);
  });

  it.each(FINGER_CHOICES.map((c) => c.value))("the %s drill leans on that finger's keys", (finger) => {
    const layout = getLayout("qwerty");
    const own = charsForFinger(layout, finger as Finger);
    const built = build("finger", { finger });
    const list = texts(built);
    expect(list).toHaveLength(40);
    for (const w of list) expect([...w].some((ch) => own.includes(ch))).toBe(true);
    expect(within(built, LOWER + ";,./")).toEqual([]);
  });

  it("the finger drill follows the layout", () => {
    const dvorak = getLayout("dvorak");
    const own = charsForFinger(dvorak, "left-pinky");
    const built = build("finger", { finger: "left-pinky" }, { layout: dvorak });
    for (const w of texts(built)) expect([...w].some((ch) => own.includes(ch))).toBe(true);
  });

  it("row drills stay on their row where real words allow it", () => {
    expect(within(build("row", { row: "home" }), "asdfghjkl;")).toEqual([]);
    expect(within(build("row", { row: "top" }), "qwertyuiop")).toEqual([]);
    expect(within(build("row", { row: "number" }), DIGITS)).toEqual([]);
    for (const row of ["home", "top", "bottom", "number"]) expect(texts(build("row", { row }))).toHaveLength(40);
  });

  it("the bottom row has no vowels, so its words are only rich in bottom-row letters", () => {
    const built = build("row", { row: "bottom" });
    for (const w of texts(built)) expect(/[zxcvbnm,./]/.test(w)).toBe(true);
    expect(within(built, LOWER + ",./")).toEqual([]);
    expect(texts(built).some((w) => /[aeiou]/.test(w))).toBe(true);
  });
});

describe("building blocks", () => {
  it("words from keys I know uses only the keys the course has taught", () => {
    const known = knownKeysAfter(["home-fj", "home-dk", "home-sl", "home-a-semicolon"]);
    const built = build("known-keys", {}, { knownKeys: known });
    expect(texts(built)).toHaveLength(30);
    expect(within(built, known.join(""))).toEqual([]);
    // With a s d f j k l there are real words to use.
    expect(texts(built).some((w) => words5k.includes(w))).toBe(true);
  });

  it("words from keys I know still works with two keys, and waits when there are none", () => {
    const two = build("known-keys", {}, { knownKeys: ["f", "j", " "] });
    expect(texts(two)).toHaveLength(30);
    expect(within(two, "fj")).toEqual([]);
    expect(build("known-keys", {}, { knownKeys: [" "] }).empty).toMatch(/course/i);
  });

  it("letter pairs come alone and inside words", () => {
    const built = build("bigrams");
    const list = texts(built);
    expect(list).toHaveLength(48);
    expect(list.some((w) => BIGRAMS.includes(w))).toBe(true);
    for (const w of list) expect(BIGRAMS.some((b) => w.includes(b))).toBe(true);
    expect(within(built, LOWER)).toEqual([]);
  });

  it("triples and endings can be drilled apart or together", () => {
    const triples = texts(build("trigrams", { set: "trigrams" }));
    expect(triples).toHaveLength(48);
    for (const w of triples) expect(TRIGRAMS.some((t) => w.includes(t))).toBe(true);

    const endings = texts(build("trigrams", { set: "endings" }));
    expect(endings).toHaveLength(48);
    for (const w of endings) expect(ENDINGS.some((e) => w.endsWith(e))).toBe(true);
    expect(endings.some((w) => !ENDINGS.includes(w))).toBe(true);

    const both = texts(build("trigrams", { set: "both" }));
    expect(both).toHaveLength(48);
    expect(both.some((w) => TRIGRAMS.includes(w))).toBe(true);
    expect(both.some((w) => ENDINGS.includes(w) && !TRIGRAMS.includes(w))).toBe(true);
  });

  it("double letters are words with a doubled letter", () => {
    const list = texts(build("doubles"));
    expect(list).toHaveLength(40);
    for (const w of list) {
      expect(DOUBLES).toContain(w);
      expect(w).toMatch(/(.)\1/);
    }
  });

  it("one-hand words use the layout's own hands", () => {
    for (const id of ["qwerty", "dvorak"] as const) {
      const layout = getLayout(id);
      const hand = (w: string) => [...w].map((ch) => handFor(layout, ch));

      const left = texts(build("one-hand", { hand: "left" }, { layout }));
      expect(left).toHaveLength(40);
      for (const w of left) expect(hand(w).every((h) => h === "left")).toBe(true);

      for (const w of texts(build("one-hand", { hand: "right" }, { layout }))) {
        expect(hand(w).every((h) => h === "right")).toBe(true);
      }
      for (const w of texts(build("one-hand", { hand: "alternating" }, { layout }))) {
        const hs = hand(w);
        expect(hs.every((h, i) => i === 0 || h !== hs[i - 1])).toBe(true);
      }
    }
    expect(texts(build("one-hand", { hand: "mix" }))).toHaveLength(40);
  });

  it("capitals are capitalised words, then sentences", () => {
    const built = build("capitals");
    const list = texts(built);
    for (const w of list.slice(0, 16)) expect(w).toMatch(/^[A-Z][a-z]+$/);
    expect(list.length).toBeGreaterThan(30);
    expect(within(built, LOWER + UPPER + ",'.?!")).toEqual([]);
    expect(getMode("capitals")!.play.shiftCheck).toBe(true);
  });

  it("punctuation is whole sentences, or random words with marks", () => {
    const sentences = build("punctuation", { text: "sentences" });
    expect(sentences.session.end).toEqual({ kind: "text" });
    const joined = texts(sentences).join(" ");
    expect(SENTENCES.filter((s) => joined.includes(s))).toHaveLength(5);
    expect(within(sentences, LOWER + UPPER + ",'.?!")).toEqual([]);

    const random = build("punctuation", { text: "words" });
    expect(random.session.end).toEqual({ kind: "words", count: 50 });
    const list = texts(random);
    expect(list).toHaveLength(50);
    expect(list.some((w) => /[.?!]$/.test(w))).toBe(true);
    expect(list[0]).toMatch(/^[A-Z"(]/);
  });

  it("numbers are dates, times, prices and measures", () => {
    for (const w of texts(build("numbers", { kind: "times" }))) expect(w).toMatch(/^\d{1,2}:\d{2}$/);
    for (const w of texts(build("numbers", { kind: "prices" }))) expect(w).toMatch(/^\$[\d,]+\.\d{2}$/);
    const dates = texts(build("numbers", { kind: "dates" })).join(" ");
    expect(dates).toMatch(/\d{2}\/\d{2}\/\d{4}|\d{1,2} [A-Z][a-z]+ \d{4}/);
    expect(texts(build("numbers", { kind: "measures" })).some((w) => /^\d+%$/.test(w) || /^\d/.test(w))).toBe(true);

    const mix = build("numbers", { kind: "mix" });
    expect(within(mix, LOWER + UPPER + DIGITS + "/:$,.%")).toEqual([]);
    const all = texts(mix);
    expect(all.some((w) => w.includes(":"))).toBe(true);
    expect(all.some((w) => w.startsWith("$"))).toBe(true);
    // Every item has a digit somewhere, so digits make up a good share of what is typed.
    expect(all.filter((w) => /\d/.test(w)).length).toBeGreaterThanOrEqual(20);
  });

  it("symbols are emails, web addresses, sums and brackets", () => {
    for (const w of texts(build("symbols", { kind: "emails" }))) expect(w).toMatch(/^[a-z0-9._-]+@example\.(com|org|net)$/);
    for (const w of texts(build("symbols", { kind: "urls" }))) expect(w).toMatch(/^https?:\/\//);
    expect(texts(build("symbols", { kind: "maths" })).join(" ")).toMatch(/\d+ [-+*/<>] \d+|\^2/);
    for (const w of texts(build("symbols", { kind: "brackets" }))) expect(w).toMatch(/^[([{].*[)\]}]$/);

    const all = texts(build("symbols", { kind: "mix" }));
    expect(all.some((w) => w.includes("@"))).toBe(true);
    expect(all.some((w) => w.startsWith("http"))).toBe(true);
    expect(all.some((w) => /^[([{]/.test(w))).toBe(true);
  });

  it("the number pad uses only its own keys, with Enter after every entry", () => {
    const built = build("numpad");
    expect(built.tokens).toHaveLength(20);
    expect(within(built, DIGITS + ".+-*/")).toEqual([]);
    for (const t of built.tokens!.slice(0, -1)) expect(t.sep).toBe("\n");
    expect(getMode("numpad")!.play.padCheck).toBe(true);
  });
});

describe("real text", () => {
  it("quotes picks a quote of the chosen length and credits it", () => {
    const built = build("quotes", { length: "short" });
    expect(built.quote?.id).toBe("q-short");
    expect(texts(built).join(" ")).toBe(QUOTES[0].text);
    expect(built.info).toMatchObject({ quoteId: "q-short" });

    const medium = build("quotes", { length: "medium" });
    expect(medium.quote?.id).toBe("q-medium");
    // Paragraphs are joined with a space, as on the test page.
    expect(texts(medium).join(" ")).toBe(QUOTES[1].text.replace("\n", " "));

    expect(build("quotes", { length: "epic" }).empty).toMatch(/quote/i);
    expect(build("quotes", {}, { quotes: [] }).empty).toBeDefined();
  });

  it("books types the page it is given, with Enter between paragraphs", () => {
    const built = build("books", {}, { text: "First paragraph here.\nSecond one." });
    expect(texts(built)).toEqual(["First", "paragraph", "here.", "Second", "one."]);
    expect(built.tokens![2].sep).toBe("\n");
    expect(built.session.end).toEqual({ kind: "text" });
    expect(build("books").empty).toBeDefined();
  });

  it("my own text is cleaned so a keyboard can type it", () => {
    const built = build("own-text", {}, { text: "\u201CHello\u201D \u2014 caf\u00E9\tworld\nnext line" });
    expect(texts(built)).toEqual(['"Hello"', "-", "cafe", "world", "next", "line"]);
    expect(build("own-text").empty).toMatch(/paste/i);

    const lines = build("own-text", {}, { text: "one two\nthree", keepNewlines: true });
    expect(lines.tokens!.map((t) => t.sep)).toEqual([" ", "\n", ""]);
    expect(build("own-text", {}, { text: "\u4F60\u597D \u00A0" }).empty).toMatch(/nothing/i);
  });

  it("a long text of my own is fed in batches", () => {
    const long = Array.from({ length: 450 }, (_, i) => `word${i}`).join(" ");
    const built = build("own-text", {}, { text: long });
    expect(built.tokens).toBeUndefined();
    expect(built.source).toBeDefined();
    expect(built.words).toBe(450);
    expect(built.source!.next(500)).toHaveLength(450);
  });

  it.each([...CODE_LANGUAGES])("code in %s is one whole snippet, line by line", (language) => {
    const built = build("code", { language });
    const snippet = CODE[language].snippets.find((s) => s.code.split(/\s+/).join(" ") === texts(built).join(" "));
    expect(snippet).toBeDefined();
    const lines = snippet!.code.split("\n");
    // Enter ends every line but the last; indentation is shown, never typed.
    expect(built.tokens!.filter((t) => t.sep === "\n")).toHaveLength(lines.length - 1);
    const indented = lines.filter((l) => l.startsWith(" ")).length;
    expect(built.tokens!.filter((t) => (t.indent ?? 0) > 0)).toHaveLength(indented);
    expect(built.note).toContain(snippet!.title);
  });

  it("dictation is five short sentences, in small letters unless asked otherwise", () => {
    const plain = build("dictation", { text: "plain" });
    expect(plain.parts).toHaveLength(5);
    expect(within(plain, LOWER)).toEqual([]);
    for (const n of plain.parts!) expect(n).toBeLessThanOrEqual(12);

    const exact = build("dictation", { text: "exact" });
    expect(exact.parts).toHaveLength(5);
    expect(texts(exact).some((w) => /^[A-Z]/.test(w))).toBe(true);
    expect(texts(exact).some((w) => /[.?!]$/.test(w))).toBe(true);
    expect(getMode("dictation")!.play).toMatchObject({ hide: "all", speak: true });
  });

  it("text typed unseen never holds the caret at a letter nobody can see", () => {
    const strict = { rules: { onError: "stopLetter", backspace: "off" } as const };
    expect(build("dictation", {}, strict).session).toMatchObject({ onError: "continue", backspace: "off" });
    expect(build("memory", {}, strict).session).toMatchObject({ onError: "continue", backspace: "off" });
    // Read ahead shows each word until it is started, so the learner's own rule stands.
    expect(build("read-ahead", {}, strict).session).toMatchObject({ onError: "stopLetter" });
  });

  it("read ahead is a few whole sentences with the current word hidden", () => {
    const built = build("read-ahead");
    const joined = texts(built).join(" ");
    expect(SENTENCES.filter((s) => joined.includes(s))).toHaveLength(4);
    expect(getMode("read-ahead")!.play.hide).toBe("word");
  });

  it("memory is five short lines, one part each", () => {
    const built = build("memory");
    expect(built.parts).toHaveLength(5);
    let at = 0;
    for (const n of built.parts!) {
      const line = built.tokens!.slice(at, at + n).map((t) => t.text).join(" ");
      expect(SENTENCES).toContain(line);
      expect(line.length).toBeLessThanOrEqual(48);
      at += n;
    }
    expect(getMode("memory")!.play).toMatchObject({ hide: "all", reveal: true });
  });

  it("the daily challenge depends on the day and on nothing else", () => {
    const a = texts(build("daily", {}, { day: "2026-03-14", seed: "one" }));
    const b = texts(build("daily", {}, { day: "2026-03-14", seed: "two", knownKeys: [" "] }));
    const c = texts(build("daily", {}, { day: "2026-03-15", seed: "one" }));
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect(a.length).toBeGreaterThan(20);
    expect(build("daily", {}, { day: "2026-03-14" }).info).toMatchObject({ day: "2026-03-14" });
  });
});
