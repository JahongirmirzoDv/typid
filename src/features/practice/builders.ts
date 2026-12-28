/**
 * What each practice mode gives you to type. Every builder is a pure function
 * of its context: the same seed, options and data always give the same text
 * and the same session rules. Nothing here reads the clock, the DOM or storage.
 */
import { CODE, CODE_LANGUAGES, type CodeLanguage } from "@/content/code";
import { charsForFinger, handFor, locate } from "@/content/keyboard";
import { rowKeys } from "@/content/keys";
import { BIGRAMS, DOUBLES, ENDINGS, TRIGRAMS } from "@/content/ngrams";
import { SENTENCES } from "@/content/sentences";
import { FINGERS, type Finger, type Layout, type Row } from "@/content/types";
import { WORDS_200, type WordTier } from "@/content/words";
import { PAIR_MIN_ATTEMPTS, type KeyStat } from "@/engine/adaptive";
import {
  bracketPairs,
  dates,
  emails,
  fixedSource,
  groupDrill,
  keyGroups,
  lessonWords,
  mathExpressions,
  measures,
  normalizeTypeable,
  numpadSequences,
  oneHandWords,
  plainNumbers,
  prices,
  randomWords,
  times,
  tokenize,
  urls,
  wordStream,
  wordsUsing,
} from "@/engine/generate";
import { createRng, type Rng } from "@/engine/rng";
import type { SessionOptions, Token } from "@/engine/types";
import { LONG_TEXT_WORDS, customTokens, pickQuote } from "@/features/test/build";
import { practiceWords } from "@/features/test/practice";
import type { QuoteLength } from "@/store/settings";
import { tierOf } from "./catalog";
import type { Built, PracticeContext } from "./types";

export type Builder = (ctx: PracticeContext) => Built;

const LOWER: readonly string[] = [..."abcdefghijklmnopqrstuvwxyz"];
/** Punctuation the course teaches inside the letter rows. */
const ROW_MARKS = ";,./";

const isLower = (ch: string) => ch.length === 1 && ch >= "a" && ch <= "z";
const capitalise = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** Slow and steady runs at this share of the learner's usual speed, kept inside a range a person can follow. */
export const STEADY_SHARE = 0.9;
export const STEADY_MIN = 5;
export const STEADY_MAX = 200;
/** How many of the slowest pairs one drill works on. */
export const SLOW_PAIR_LIMIT = 6;
/** How many missed words one run takes. */
export const MISSED_LIMIT = 12;
/** Times each missed word is typed. */
export const MISSED_REPEATS = 3;
/** Bursts in a run, and words in a burst. */
export const BURSTS = 10;
export const BURST_WORDS = 10;
/** Sentences in a dictation or memory run. */
export const SPOKEN_PARTS = 5;
/** The longest line the memory mode asks anyone to hold in their head, in characters. */
export const MEMORY_MAX_CHARS = 48;
/** The longest sentence dictation reads out, in characters. */
export const DICTATION_MAX_CHARS = 60;

function rng(ctx: PracticeContext, salt: string): Rng {
  return createRng(`${salt}:${ctx.seed}`);
}

/** The asked word list, or the largest smaller one that is loaded; the bundled 200 at worst. */
function poolOf(ctx: PracticeContext, tier: WordTier): readonly string[] {
  const order: WordTier[] = ["10k", "5k", "1k", "200"];
  for (let i = order.indexOf(tier); i < order.length; i++) {
    const pool = ctx.pools[order[i]];
    if (pool && pool.length > 0) return pool;
  }
  return WORDS_200;
}

/** The learner's own rules, a text typed to its end, and no way to fail. */
function plain(ctx: PracticeContext): Partial<SessionOptions> {
  return { onError: ctx.rules.onError, backspace: ctx.rules.backspace, fail: "none", end: { kind: "text" } };
}

/**
 * Rules for text typed without seeing it (dictation, memory). A wrong key is
 * always let through: holding the caret at a letter nobody can see would leave
 * the learner stuck with no clue.
 */
function unseen(ctx: PracticeContext): Partial<SessionOptions> {
  return { ...plain(ctx), onError: "continue" };
}

/** Items (which may hold spaces, like "3 March 1998") as tokens. */
function toTokens(items: readonly string[]): Token[] {
  return tokenize(items.join(" "));
}

function nothing(ctx: PracticeContext, why: string): Built {
  return { session: plain(ctx), empty: why };
}

function count(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

/** `n` different sentences that pass `fits`, in random order. */
function someSentences(r: Rng, n: number, fits: (s: string) => boolean = () => true): string[] {
  return r.shuffle(SENTENCES.filter(fits)).slice(0, n);
}

/** Several lines as one token list plus the size of each line. */
function inParts(lines: readonly string[]): { tokens: Token[]; parts: number[] } {
  const tokens: Token[] = [];
  const parts: number[] = [];
  for (const line of lines) {
    const part = tokenize(line);
    if (part.length === 0) continue;
    for (const t of part) tokens.push({ ...t, sep: " " });
    parts.push(part.length);
  }
  if (tokens.length > 0) tokens[tokens.length - 1].sep = "";
  return { tokens, parts };
}

/** Words of three letters or more with at least `min` letters from `letters`. */
function richIn(pool: readonly string[], letters: ReadonlySet<string>, min: number): string[] {
  return pool.filter((word) => {
    if (word.length < 3) return false;
    let n = 0;
    for (const ch of word) if (letters.has(ch)) n++;
    return n >= min;
  });
}

/**
 * The learner's slowest letter pairs, slowest first. A pair counts once it has
 * been typed five times; only pairs of two letters are drilled.
 */
export function slowestPairs(pairStats: Readonly<Record<string, KeyStat>>, limit = SLOW_PAIR_LIMIT): string[] {
  return Object.keys(pairStats)
    .filter((pair) => /^[a-z]{2}$/.test(pair) && pairStats[pair].n >= PAIR_MIN_ATTEMPTS && pairStats[pair].emaMs !== null)
    .sort((a, b) => {
      const byTime = (pairStats[b].emaMs ?? 0) - (pairStats[a].emaMs ?? 0);
      if (byTime !== 0) return byTime;
      return pairStats[a].n - pairStats[b].n || (a < b ? -1 : 1);
    })
    .slice(0, Math.max(0, limit));
}

/** Each ending twice, then two words that end with it, until there are `total` items. */
function endingDrill(endings: readonly string[], r: Rng, pool: readonly string[], total: number): string[] {
  const out: string[] = [];
  let last: string | undefined;
  while (out.length < total) {
    const order = r.shuffle(endings);
    if (order.length > 1 && order[0] === last) [order[0], order[1]] = [order[1], order[0]];
    for (const ending of order) {
      const examples: string[] = [];
      for (const word of pool) {
        if (examples.length >= 20) break;
        if (word.length > ending.length + 1 && word.endsWith(ending)) examples.push(word);
      }
      out.push(ending, ending, ...r.shuffle(examples).slice(0, 2));
      last = ending;
      if (out.length >= total) break;
    }
  }
  return out.slice(0, total);
}

/** The lower-case letters each hand types on a layout. */
function handLetters(layout: Layout): { left: Set<string>; right: Set<string> } {
  const left = new Set<string>();
  const right = new Set<string>();
  for (const ch of LOWER) {
    const hand = handFor(layout, ch);
    if (hand === "left") left.add(ch);
    else if (hand === "right") right.add(ch);
  }
  return { left, right };
}

/** A row's unshifted characters that practice uses: its letters, its digits, and ; , . / */
function rowChars(layout: Layout, row: Row): string[] {
  return rowKeys(row)
    .filter((k) => k.kind === "char")
    .map((k) => layout.chars[k.code][0])
    .filter((ch) => isLower(ch) || /\d/.test(ch) || ROW_MARKS.includes(ch));
}

// ---------------------------------------------------------------------- speed

const sprint: Builder = (ctx) => {
  const n = count(ctx.options.words, 25);
  return {
    session: { ...plain(ctx), end: { kind: "words", count: n } },
    tokens: toTokens(randomWords(poolOf(ctx, "200"), rng(ctx, "sprint"), n)),
    info: { words: n },
  };
};

const topWords: Builder = (ctx) => {
  const tier = tierOf(ctx.options.tier);
  return {
    session: { ...plain(ctx), end: { kind: "time", seconds: 60 } },
    source: wordStream(poolOf(ctx, tier), rng(ctx, "top")),
    info: { tier },
  };
};

const bursts: Builder = (ctx) => ({
  session: plain(ctx),
  tokens: toTokens(randomWords(poolOf(ctx, "200"), rng(ctx, "bursts"), BURSTS * BURST_WORDS)),
  parts: Array.from({ length: BURSTS }, () => BURST_WORDS),
});

const race: Builder = (ctx) => {
  const n = count(ctx.options.words, 50);
  const best = ctx.bestWpm;
  return {
    session: plain(ctx),
    tokens: toTokens(randomWords(poolOf(ctx, "200"), rng(ctx, "race"), n)),
    pace: best !== null && best > 0 ? { wpm: best, label: "Your best" } : undefined,
    note:
      best !== null && best > 0
        ? `Your best with ${n} words is ${Math.round(best)} wpm. Stay ahead of its bar.`
        : "No best yet. This run sets the pace for next time.",
    info: { words: n },
  };
};

// ------------------------------------------------------------------- accuracy

const zeroMistake: Builder = (ctx) => {
  const n = count(ctx.options.words, 50);
  return {
    session: { onError: "continue", backspace: ctx.rules.backspace, fail: "anyError", end: { kind: "text" } },
    tokens: toTokens(randomWords(poolOf(ctx, "1k"), rng(ctx, "zero"), n)),
    info: { words: n },
  };
};

const mustCorrect: Builder = (ctx) => {
  const n = count(ctx.options.words, 50);
  return {
    session: { onError: "stopLetter", backspace: ctx.rules.backspace, fail: "none", end: { kind: "text" } },
    tokens: toTokens(randomWords(poolOf(ctx, "1k"), rng(ctx, "correct"), n)),
    info: { words: n },
  };
};

const slowSteady: Builder = (ctx) => {
  const known = ctx.averageWpm !== null && ctx.averageWpm > 0;
  const usual = known ? ctx.averageWpm! : ctx.targetWpm;
  const wpm = Math.min(STEADY_MAX, Math.max(STEADY_MIN, Math.round(usual * STEADY_SHARE)));
  return {
    session: plain(ctx),
    tokens: toTokens(randomWords(poolOf(ctx, "1k"), rng(ctx, "steady"), 40)),
    pace: { wpm, label: "Target pace" },
    note: known
      ? `Stay with the bar at ${wpm} wpm. It is a little under your usual speed, so every key can be right.`
      : `Stay with the bar at ${wpm} wpm, so every key can be right.`,
    info: { pace: wpm },
  };
};

const blind: Builder = (ctx) => {
  const n = count(ctx.options.words, 50);
  return {
    session: plain(ctx),
    tokens: toTokens(randomWords(poolOf(ctx, "1k"), rng(ctx, "blind"), n)),
    info: { words: n },
  };
};

// ----------------------------------------------------------------- weak spots

const missedWords: Builder = (ctx) => {
  const words = ctx.missed
    .map((m) => m.word)
    .filter((w) => w.length > 0 && !/\s/.test(w))
    .slice(0, MISSED_LIMIT);
  if (words.length === 0) {
    return nothing(ctx, "You have no missed words right now. Words you get wrong in tests and practice are saved here.");
  }
  return {
    session: plain(ctx),
    tokens: toTokens(practiceWords(words, [], rng(ctx, "missed"), MISSED_REPEATS)),
    note: `${words.length === 1 ? "One word" : `${words.length} words`} from your list, ${MISSED_REPEATS} times each. Type one right every time and it moves down the list.`,
  };
};

const slowPairs: Builder = (ctx) => {
  const pairs = slowestPairs(ctx.pairStats);
  if (pairs.length === 0) {
    return nothing(ctx, "Not enough typing yet. Take a few tests and your slowest letter pairs will show up here.");
  }
  const items = groupDrill(pairs, rng(ctx, "pairs"), { pool: poolOf(ctx, "5k"), repeat: 2, wordsPerGroup: 3, count: 40 });
  return { session: plain(ctx), tokens: toTokens(items), note: `Your slowest pairs: ${pairs.join(", ")}.` };
};

const pickKey: Builder = (ctx) => {
  const keys = [...new Set([...(ctx.options.keys ?? "")])].filter((ch) => ch.trim() !== "").slice(0, 3);
  if (keys.length === 0) return nothing(ctx, "Pick one to three keys on the keyboard above.");
  const allowed = new Set<string>([...LOWER, ...keys]);
  return {
    session: plain(ctx),
    tokens: toTokens(lessonWords(poolOf(ctx, "5k"), allowed, keys, rng(ctx, "keys"), 40)),
    info: { keys: keys.join("") },
  };
};

const finger: Builder = (ctx) => {
  const chosen = FINGERS.includes(ctx.options.finger as Finger) ? (ctx.options.finger as Finger) : "left-pinky";
  const r = rng(ctx, "finger");
  // The number row has its own drill, so a finger keeps to its letter rows here.
  const own = charsForFinger(ctx.layout, chosen).filter((ch) => locate(ctx.layout, ch)?.key.row !== "number");
  const drill = own.filter((ch) => isLower(ch) || ROW_MARKS.includes(ch));
  const letters = new Set(own.filter(isLower));
  if (drill.length === 0) return nothing(ctx, "This finger has no letter keys on your layout. Pick another finger.");

  const pool = poolOf(ctx, "5k");
  let words = richIn(pool, letters, 2);
  if (words.length < 10) words = richIn(pool, letters, 1);
  const groups = keyGroups(drill, r, words.length === 0 ? 40 : 12, 3);
  return {
    session: plain(ctx),
    tokens: toTokens([...groups, ...randomWords(words, r, 40 - groups.length)]),
    info: { finger: chosen },
  };
};

const row: Builder = (ctx) => {
  const chosen: Row = ctx.options.row === "top" || ctx.options.row === "bottom" || ctx.options.row === "number" ? ctx.options.row : "home";
  const r = rng(ctx, "row");
  const chars = rowChars(ctx.layout, chosen);

  if (chosen === "number") {
    const digits = chars.filter((ch) => /\d/.test(ch));
    const groups = keyGroups(digits, r, 10, 3);
    return { session: plain(ctx), tokens: toTokens([...groups, ...plainNumbers(r, 40 - groups.length)]), info: { row: chosen } };
  }

  const keys = chars.filter((ch) => !/\d/.test(ch));
  const letters = new Set(keys.filter(isLower));
  const pool = poolOf(ctx, "5k");
  const only = wordsUsing(pool, letters, { minLength: 2 });
  // A row with vowels makes real words on its own; one without gets words that are rich in its letters.
  const enough = new Set(only).size >= 15;
  const words = enough ? only : richIn(pool, letters, 2);
  const groups = keyGroups(keys, r, words.length === 0 ? 40 : enough ? 10 : 16, 4);
  return {
    session: plain(ctx),
    tokens: toTokens([...groups, ...randomWords(words, r, 40 - groups.length)]),
    info: { row: chosen },
  };
};

// ------------------------------------------------------------ building blocks

const knownKeys: Builder = (ctx) => {
  const known = new Set(ctx.knownKeys.filter((ch) => ch.trim() !== ""));
  if (![...known].some(isLower)) {
    return nothing(ctx, "You have not learned any letters yet. Start the course, then come back for words made of your keys.");
  }
  return {
    session: plain(ctx),
    tokens: toTokens(lessonWords(poolOf(ctx, "5k"), known, [], rng(ctx, "known"), 30)),
  };
};

const bigrams: Builder = (ctx) => ({
  session: plain(ctx),
  tokens: toTokens(groupDrill(BIGRAMS, rng(ctx, "bigrams"), { pool: poolOf(ctx, "1k"), repeat: 2, wordsPerGroup: 2, count: 48 })),
});

const trigrams: Builder = (ctx) => {
  const set = ctx.options.set === "trigrams" || ctx.options.set === "endings" ? ctx.options.set : "both";
  const r = rng(ctx, "trigrams");
  const pool = poolOf(ctx, "5k");
  const triples = (n: number) => groupDrill(TRIGRAMS, r, { pool, repeat: 2, wordsPerGroup: 2, count: n });
  const items =
    set === "trigrams" ? triples(48) : set === "endings" ? endingDrill(ENDINGS, r, pool, 48) : [...triples(24), ...endingDrill(ENDINGS, r, pool, 24)];
  return { session: plain(ctx), tokens: toTokens(items), info: { set } };
};

const doubles: Builder = (ctx) => ({
  session: plain(ctx),
  tokens: toTokens(randomWords(DOUBLES, rng(ctx, "doubles"), 40)),
});

const oneHand: Builder = (ctx) => {
  const hand = ["left", "right", "alternating"].includes(ctx.options.hand) ? ctx.options.hand : "mix";
  const r = rng(ctx, "hands");
  const { left, right } = handLetters(ctx.layout);
  const sorted = oneHandWords(poolOf(ctx, "5k"), left, right);
  /** Longer words are better practice, where the layout has enough of them. */
  const best = (list: readonly string[]) => {
    const long = list.filter((w) => w.length >= 3);
    return long.length >= 10 ? long : list;
  };
  const lists = (hand === "mix" ? [sorted.left, sorted.right, sorted.alternating] : [sorted[hand as "left" | "right" | "alternating"]])
    .map(best)
    .filter((list) => list.length > 0);
  if (lists.length === 0) return nothing(ctx, "Your layout has no words like that. Try another choice.");

  const items: string[] = [];
  lists.forEach((list, i) => {
    // 40 words shared out evenly; the first lists take the remainder.
    const share = Math.floor(40 / lists.length) + (i < 40 % lists.length ? 1 : 0);
    items.push(...randomWords(list, r, share));
  });
  return { session: plain(ctx), tokens: toTokens(items), info: { hand } };
};

const capitals: Builder = (ctx) => {
  const r = rng(ctx, "capitals");
  const words = randomWords(
    poolOf(ctx, "1k").filter((w) => w.length >= 3),
    r,
    16,
  ).map(capitalise);
  return { session: plain(ctx), tokens: toTokens([...words, ...someSentences(r, 4)]) };
};

const punctuation: Builder = (ctx) => {
  const r = rng(ctx, "punctuation");
  if (ctx.options.text === "words") {
    return {
      session: { ...plain(ctx), end: { kind: "words", count: 50 } },
      source: wordStream(poolOf(ctx, "1k"), r, { punctuation: true }),
      words: 50,
      info: { text: "words" },
    };
  }
  return { session: plain(ctx), tokens: toTokens(someSentences(r, 5)), info: { text: "sentences" } };
};

const numbers: Builder = (ctx) => {
  const r = rng(ctx, "numbers");
  const kind = ctx.options.kind;
  const items =
    kind === "dates"
      ? dates(r, 16)
      : kind === "times"
        ? times(r, 24)
        : kind === "prices"
          ? prices(r, 20)
          : kind === "measures"
            ? measures(r, 20)
            : r.shuffle([...dates(r, 6), ...times(r, 6), ...prices(r, 6), ...measures(r, 6)]);
  return { session: plain(ctx), tokens: toTokens(items), info: { kind: kind ?? "mix" } };
};

const symbols: Builder = (ctx) => {
  const r = rng(ctx, "symbols");
  const kind = ctx.options.kind;
  const items =
    kind === "emails"
      ? emails(r, 10)
      : kind === "urls"
        ? urls(r, 8)
        : kind === "maths"
          ? mathExpressions(r, 10)
          : kind === "brackets"
            ? bracketPairs(r, 24)
            : r.shuffle([...emails(r, 4), ...urls(r, 4), ...mathExpressions(r, 5), ...bracketPairs(r, 6)]);
  return { session: plain(ctx), tokens: toTokens(items), info: { kind: kind ?? "mix" } };
};

const numpad: Builder = (ctx) => {
  const entries = numpadSequences(rng(ctx, "numpad"), 20);
  // Enter after every entry, the way figures are keyed in; the last one ends the run.
  const tokens: Token[] = entries.map((text, i) => ({ text, sep: i === entries.length - 1 ? "" : "\n" }));
  return { session: plain(ctx), tokens };
};

// ------------------------------------------------------------------ real text

const quotes: Builder = (ctx) => {
  if (ctx.quotes.length === 0) return nothing(ctx, "The quotes are not here yet. Try again in a moment.");
  const length = (["all", "short", "medium", "long", "epic"].includes(ctx.options.length) ? ctx.options.length : "short") as QuoteLength;
  const quote = pickQuote(ctx.quotes, length, rng(ctx, "quote"));
  if (!quote) return nothing(ctx, "No quote of that length was found. Try another length.");
  return { session: plain(ctx), tokens: tokenize(quote.text), quote, info: { quoteId: quote.id } };
};

const books: Builder = (ctx) => {
  if (ctx.text === null) return nothing(ctx, "Pick a book to start.");
  const tokens = tokenize(normalizeTypeable(ctx.text), { keepNewlines: true });
  if (tokens.length === 0) return nothing(ctx, "This page has nothing to type. Go to the next one.");
  return { session: plain(ctx), tokens };
};

const ownText: Builder = (ctx) => {
  if (ctx.text === null || ctx.text.trim() === "") return nothing(ctx, "Paste a text or load a .txt file to start.");
  const tokens = customTokens(ctx.text, ctx.keepNewlines === true);
  if (tokens.length === 0) return nothing(ctx, "This text has nothing a keyboard can type. Pick another one.");
  // A pasted chapter is fed in batches, so thousands of words are not put on the page at once.
  if (tokens.length > LONG_TEXT_WORDS) return { session: plain(ctx), source: fixedSource(tokens), words: tokens.length };
  return { session: plain(ctx), tokens };
};

const code: Builder = (ctx) => {
  const language = (CODE_LANGUAGES as readonly string[]).includes(ctx.options.language)
    ? (ctx.options.language as CodeLanguage)
    : "javascript";
  const { name, snippets } = CODE[language];
  const snippet = rng(ctx, `code:${language}`).pick(snippets);
  return {
    session: plain(ctx),
    tokens: tokenize(snippet.code, { keepNewlines: true, indent: true }),
    note: `${name}: ${snippet.title}. Press Enter at the end of each line. The indentation is added for you.`,
    info: { language },
  };
};

const dictation: Builder = (ctx) => {
  const r = rng(ctx, "dictation");
  const exact = ctx.options.text === "exact";
  const short = (s: string) => s.length <= DICTATION_MAX_CHARS && s.split(" ").length <= 12;
  const lines = exact
    ? someSentences(r, SPOKEN_PARTS, short)
    : // Small letters only: marks you cannot hear are left out, and so are sentences that need an apostrophe.
      someSentences(r, SPOKEN_PARTS, (s) => short(s) && /^[A-Za-z ,.?!]+$/.test(s)).map((s) =>
        s.toLowerCase().replace(/[,.?!]/g, ""),
      );
  return { session: unseen(ctx), ...inParts(lines), info: { text: exact ? "exact" : "plain" } };
};

const readAhead: Builder = (ctx) => ({
  session: plain(ctx),
  tokens: toTokens(someSentences(rng(ctx, "ahead"), 4)),
});

const memory: Builder = (ctx) => {
  const lines = someSentences(rng(ctx, "memory"), SPOKEN_PARTS, (s) => s.length <= MEMORY_MAX_CHARS);
  return { session: unseen(ctx), ...inParts(lines), info: { seconds: count(ctx.options.seconds, 5) } };
};

const daily: Builder = (ctx) => ({
  session: plain(ctx),
  // The day is the only seed, so everyone gets the same text on the same date.
  tokens: toTokens(someSentences(createRng(`daily:${ctx.day}`), 5)),
  note: "Today's text is the same for everyone. Your first finished try is the one that counts.",
  info: { day: ctx.day },
});

/** The builder of every mode, by mode id. */
export const BUILDERS: Readonly<Record<string, Builder>> = {
  sprint,
  "top-words": topWords,
  bursts,
  race,
  "zero-mistake": zeroMistake,
  "must-correct": mustCorrect,
  "slow-steady": slowSteady,
  blind,
  "missed-words": missedWords,
  "slow-pairs": slowPairs,
  "pick-key": pickKey,
  finger,
  row,
  "known-keys": knownKeys,
  bigrams,
  trigrams,
  doubles,
  "one-hand": oneHand,
  capitals,
  punctuation,
  numbers,
  symbols,
  numpad,
  quotes,
  books,
  "own-text": ownText,
  code,
  dictation,
  "read-ahead": readAhead,
  memory,
  daily,
};
