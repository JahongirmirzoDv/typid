#!/usr/bin/env node
/**
 * Turns the raw public-domain book texts in data-src/books/ into site content:
 *
 *   public/books/<id>.json        one book each: { id, title, author, year, pages }
 *   src/content/books.ts          BOOKS metadata and the Book / Quote types
 *   src/content/quotes.json       about 600 passages for the quote test
 *   src/content/credits/books.ts  one credit per book
 *
 * Run with `node scripts/build-quotes.mjs`. No dependencies, no network, no clock,
 * no randomness: the same input files always give byte-identical output.
 *
 * Debugging aids (they print and write nothing):
 *   node scripts/build-quotes.mjs --debug=<book id>   headings, dropped blocks, verse
 *   node scripts/build-quotes.mjs --sample=<length>   every fifth quote of a length group
 *
 * The raw files are data. They are only ever read as text.
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// ---------------------------------------------------------------------------
// The books
// ---------------------------------------------------------------------------

/**
 * One book, and how to find its story inside the raw file.
 * @typedef {object} BookSource
 * @property {string} id         slug; also the name of the output file
 * @property {string} title
 * @property {string} author
 * @property {number} year       first publication
 * @property {number} died       the author's year of death
 * @property {number} gutenberg  Project Gutenberg ebook number; the raw file is data-src/books/pg<number>.txt
 * @property {RegExp} start      matches the first line of the story; everything before it is title page, contents and prefaces
 * @property {RegExp} [end]      matches the first line after the story, when the file has back matter
 * @property {boolean} [skipStartLine]  drop the line `start` matched as well
 * @property {number} [afterHeading]    blocks to drop after each chapter heading (a summary set apart from it)
 * @property {RegExp[]} [drop]   other blocks that are not the author's prose
 */

/**
 * Every book the site ships, in library order. All the authors died more than 80 years
 * ago and wrote in English.
 * @type {BookSource[]}
 */
export const BOOK_SOURCES = [
  {
    id: "alice-in-wonderland",
    title: "Alice's Adventures in Wonderland",
    author: "Lewis Carroll",
    year: 1865,
    died: 1898,
    gutenberg: 11,
    start: /^CHAPTER I\.$/m,
    end: /^THE END$/m,
  },
  {
    id: "pride-and-prejudice",
    title: "Pride and Prejudice",
    author: "Jane Austen",
    year: 1813,
    died: 1817,
    gutenberg: 1342,
    // The first chapter heading sits inside an illustration tag: "[Illustration: ... Chapter I.]".
    start: /^Chapter I\.\]$/m,
    skipStartLine: true,
    end: /^\s*CHISWICK PRESS/m,
  },
  {
    id: "sherlock-holmes",
    title: "The Adventures of Sherlock Holmes",
    author: "Arthur Conan Doyle",
    year: 1892,
    died: 1930,
    gutenberg: 1661,
    start: /^I\. A SCANDAL IN BOHEMIA$/m,
  },
  {
    id: "treasure-island",
    title: "Treasure Island",
    author: "Robert Louis Stevenson",
    year: 1883,
    died: 1894,
    gutenberg: 120,
    start: /^PART ONE--The Old Buccaneer$/m,
  },
  {
    id: "a-christmas-carol",
    title: "A Christmas Carol",
    author: "Charles Dickens",
    year: 1843,
    died: 1870,
    gutenberg: 46,
    start: /^STAVE I:/m,
  },
  {
    id: "wizard-of-oz",
    title: "The Wonderful Wizard of Oz",
    author: "L. Frank Baum",
    year: 1900,
    died: 1919,
    gutenberg: 55,
    start: /^Chapter I$/m,
  },
  {
    id: "frankenstein",
    title: "Frankenstein",
    author: "Mary Shelley",
    year: 1818,
    died: 1851,
    gutenberg: 84,
    start: /^Letter 1$/m,
  },
  {
    id: "wind-in-the-willows",
    title: "The Wind in the Willows",
    author: "Kenneth Grahame",
    year: 1908,
    died: 1932,
    gutenberg: 289,
    start: /^I\.$/m,
  },
  {
    id: "anne-of-green-gables",
    title: "Anne of Green Gables",
    author: "L. M. Montgomery",
    year: 1908,
    died: 1942,
    gutenberg: 45,
    start: /^CHAPTER I\. Mrs\. Rachel Lynde Is Surprised$/m,
  },
  {
    id: "secret-garden",
    title: "The Secret Garden",
    author: "Frances Hodgson Burnett",
    year: 1911,
    died: 1924,
    gutenberg: 113,
    start: /^CHAPTER I\.$/m,
    end: /^THE END$/m,
  },
  {
    id: "three-men-in-a-boat",
    title: "Three Men in a Boat",
    author: "Jerome K. Jerome",
    year: 1889,
    died: 1927,
    gutenberg: 308,
    start: /^CHAPTER I\.$/m,
    end: /^Footnotes\.$/m,
    // Each chapter opens with a summary of its contents ("Three invalids. - Sufferings of...").
    afterHeading: 1,
  },
  {
    id: "call-of-the-wild",
    title: "The Call of the Wild",
    author: "Jack London",
    year: 1903,
    died: 1916,
    gutenberg: 215,
    start: /^Chapter I\. Into the Primitive$/m,
    // The epigraph is four lines of another writer's poem.
    drop: [/^“Old longings nomadic leap/],
  },
];

// ---------------------------------------------------------------------------
// Limits
// ---------------------------------------------------------------------------

/** Shortest page of a book, in characters. */
export const PAGE_MIN = 700;
/** Longest page of a book, in characters. */
export const PAGE_MAX = 1300;
/** The page length the paginator aims for. */
export const PAGE_TARGET = 1000;

/** Quote length groups and their character ranges (both ends included), shortest first. */
export const LENGTH_GROUPS = [
  { name: "short", min: 60, max: 100 },
  { name: "medium", min: 101, max: 300 },
  { name: "long", min: 301, max: 600 },
  { name: "epic", min: 601, max: 1000 },
];

/** How many quotes to pick for each length group. */
export const QUOTES_PER_GROUP = 150;

/**
 * The length group a passage of `chars` characters belongs to, or null when it is too
 * short or too long to be a quote.
 * @param {number} chars
 * @returns {"short" | "medium" | "long" | "epic" | null}
 */
export function lengthGroup(chars) {
  for (const g of LENGTH_GROUPS) if (chars >= g.min && chars <= g.max) return /** @type {any} */ (g.name);
  return null;
}

// ---------------------------------------------------------------------------
// Cleaning
// ---------------------------------------------------------------------------

/**
 * The text between the "*** START OF" and "*** END OF" marker lines of a Project
 * Gutenberg file, with line endings turned into "\n". Throws when a marker is missing,
 * so licence text can never slip through.
 * @param {string} raw
 * @returns {string}
 */
export function stripGutenberg(raw) {
  const text = raw.replace(/\r\n?/g, "\n");
  const start = /^\*\*\* ?START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*$/m.exec(text);
  const end = /^\*\*\* ?END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*$/m.exec(text);
  if (!start || !end || end.index <= start.index) {
    throw new Error("START / END markers not found");
  }
  return text.slice(start.index + start[0].length, end.index);
}

/** Bracketed tags that are the transcriber's or publisher's, never the author's. */
const TAG_START = /\[(?:Illustration|Picture|_?Copyright|later editions|Footnote|Sidenote|Transcriber)/g;

/**
 * Removes illustration tags, picture tags, copyright notes and other editorial brackets
 * (they may nest and span lines), plus footnote markers and layout comments.
 * @param {string} text
 * @returns {string}
 */
export function removeTags(text) {
  let out = "";
  let pos = 0;
  TAG_START.lastIndex = 0;
  for (;;) {
    const m = TAG_START.exec(text);
    if (!m) break;
    let depth = 0;
    let i = m.index;
    for (; i < text.length; i++) {
      if (text[i] === "[") depth++;
      else if (text[i] === "]" && --depth === 0) break;
    }
    out += text.slice(pos, m.index);
    pos = Math.min(i + 1, text.length);
    TAG_START.lastIndex = pos;
  }
  out += text.slice(pos);
  return (
    out
      // Footnote markers: "{287}", and a lone "*" hung on the end of a line.
      .replace(/\{\d+\}/g, "")
      .replace(/ \*$/gm, "")
      // Layout comments around letter headings: "/* RIGHT ... */", "/* NIND ... */".
      .replace(/\/\*(?: *(?:NIND|RIGHT)\b)? */g, "")
      .replace(/ *\*\//g, "")
  );
}

/** Characters with a plain keyboard spelling. Accents are handled separately. */
const SPELLINGS = new Map([
  ["\u201c", '"'], ["\u201d", '"'], ["\u201e", '"'], ["\u201f", '"'], ["\u2033", '"'], ["\u00ab", '"'], ["\u00bb", '"'],
  ["\u2018", "'"], ["\u2019", "'"], ["\u201a", "'"], ["\u201b", "'"], ["\u2032", "'"],
  ["\u2026", "..."],
  ["\u00e6", "ae"], ["\u00c6", "AE"], ["\u0153", "oe"], ["\u0152", "OE"], ["\u00df", "ss"],
  ["\u00f8", "o"], ["\u00d8", "O"], ["\u0142", "l"], ["\u0141", "L"], ["\u00f0", "d"], ["\u00fe", "th"],
  ["\u00bd", " 1/2"], ["\u00bc", " 1/4"], ["\u00be", " 3/4"],
  ["\u2010", "-"], ["\u2011", "-"], ["\u2212", "-"],
]);

/** A long dash: em or en dashes, horizontal bars, or two or more hyphens. */
const LONG_DASH = /(?:[\u2012\u2013\u2014\u2015]|-{2,})+/g;

/**
 * Details of `normalise`: the typeable text, and the characters that had no keyboard
 * spelling and were removed (so callers can tell when meaning may have been lost).
 * @param {string} text
 * @returns {{ text: string, dropped: string }}
 */
export function normaliseDetailed(text) {
  let s = text.replace(/[\t\n\r\u00a0\u2000-\u200a\u202f\u3000]/g, " ");

  // Italics markers.
  s = s.replace(/_/g, "");

  s = Array.from(s, (ch) => SPELLINGS.get(ch) ?? ch).join("");

  // Long dashes become " - ". A long run fused to one word with a space on its other side
  // is a blanked-out name ("B---- to warn", "the ----shire"): it stays attached as "--".
  // Next to a quotation mark or closing punctuation the dash hugs it: "But -" he began.
  s = s.replace(LONG_DASH, (run, offset) => {
    const before = s[offset - 1];
    const after = s[offset + run.length];
    const isLetter = (/** @type {string | undefined} */ c) => c !== undefined && /[A-Za-z]/.test(c);
    const isGap = (/** @type {string | undefined} */ c) => c === undefined || c === " ";
    const hyphens = run.replace(/[^-]/g, "").length;
    if (hyphens >= 3 && ((isLetter(before) && isGap(after)) || (isGap(before) && isLetter(after)))) return "--";

    const beforeBefore = s[offset - 2];
    const afterAfter = s[offset + run.length + 1];
    const opensQuote =
      (before === '"' || before === "'") && (beforeBefore === undefined || /[\s(\[]/.test(beforeBefore));
    const closesQuote =
      (after === '"' || after === "'") && (afterAfter === undefined || /[\s.,;:!?)\]"']/.test(afterAfter));
    const left = before === undefined || opensQuote || before === "(" ? "" : " ";
    const right = after === undefined || closesQuote || /[.,;:!?)\]]/.test(after) ? "" : " ";
    return `${left}-${right}`;
  });

  // Accented letters become their base letter.
  s = s.normalize("NFD").replace(/\p{M}/gu, "");

  let dropped = "";
  s = s.replace(/[^\x20-\x7e]/g, (ch) => {
    dropped += ch;
    return " ";
  });

  s = s.replace(/ {2,}/g, " ").trim();
  // Removing a symbol can strand a space before punctuation ("word ." after "word *.").
  if (dropped) s = s.replace(/ ([.,;:!?])/g, "$1");
  return { text: s, dropped };
}

/**
 * Rewrites text with only what a keyboard can type: curly quotes become straight, long
 * dashes become " - ", the ellipsis character becomes "...", italics underscores go,
 * accented letters become their base letter, anything else outside printable ASCII is
 * removed, and whitespace (including line breaks) collapses to single spaces.
 * @param {string} text
 * @returns {string}
 */
export function normalise(text) {
  return normaliseDetailed(text).text;
}

// ---------------------------------------------------------------------------
// Sentences
// ---------------------------------------------------------------------------

/** Abbreviations whose full stop does not end a sentence. */
const ABBREVIATIONS = new Set([
  "Mr", "Mrs", "Ms", "Messrs", "Dr", "St", "Mt", "Rev", "Hon", "Capt", "Col", "Gen", "Lieut", "Lt",
  "Sergt", "Sgt", "Prof", "Esq", "Jr", "Sr", "Bart", "Vol", "Fig", "vs", "viz", "etc", "cf", "Mme",
  "Mlle", "Mdlle", "Bros", "pp", "&c", "Jan", "Feb", "Aug", "Sept", "Oct", "Nov", "Dec",
]);

/** Verbs that follow a spoken line to say who spoke it. */
const SPEECH_VERBS = new Set([
  "said", "says", "cried", "asked", "replied", "exclaimed", "answered", "shouted", "whispered", "muttered",
  "continued", "returned", "observed", "remarked", "inquired", "enquired", "demanded", "repeated", "added",
  "began", "called", "screamed", "growled", "roared", "laughed", "sobbed", "thought", "murmured",
  "interrupted", "gasped", "pleaded", "persisted", "snapped", "groaned", "sighed", "echoed", "retorted",
  "faltered", "ejaculated", "shrieked", "yelled", "bawled", "sang", "squeaked", "panted", "protested",
  "piped", "wailed", "moaned", "chuckled", "stammered", "suggested", "pursued", "resumed", "went",
]);

/**
 * True when the full stop at `dot` belongs to an abbreviation or an initial.
 * @param {string} text
 * @param {number} dot
 * @param {string | undefined} next first character of the next word
 */
function isAbbreviation(text, dot, next) {
  let start = dot;
  while (start > 0 && text[start - 1] !== " " && text[start - 1] !== "\n") start--;
  const token = text.slice(start, dot).replace(/^["'(\[]+/, "");
  if (ABBREVIATIONS.has(token)) return true;
  if (token === "No" && next !== undefined && /[0-9]/.test(next)) return true;
  // "i.e", "a.m", "J.H"
  if (/^(?:[A-Za-z]\.)+[A-Za-z]$/.test(token)) return true;
  if (/^[A-Z]$/.test(token)) {
    if (token !== "I") return true;
    // "than I." ends a sentence; "Mr. I. Smith" does not.
    const prev = text.slice(0, start).trimEnd().split(/[ \n]/).pop() ?? "";
    return !/^[a-z]/.test(prev);
  }
  return false;
}

/**
 * True when the words starting at `from` say who spoke ("Mole said.", "Mr. Bennet cried,").
 * @param {string} text
 * @param {number} from
 */
function isAttribution(text, from) {
  const words = text.slice(from, from + 60).split(" ").slice(0, 4);
  for (const word of words) {
    const bare = word.replace(/[^A-Za-z]/g, "");
    if (SPEECH_VERBS.has(bare)) return true;
    if (/[.!?;:]$/.test(word) && !ABBREVIATIONS.has(bare)) return false;
  }
  return false;
}

/**
 * Splits a paragraph into sentences. A sentence ends at ". ", "! " or "? " (with any
 * closing quotes or brackets) when a capital letter, digit or opening quote follows.
 * Titles ("Mr."), initials and a spoken line's "said the Rat" do not end one.
 *
 * With `respectQuotes` (the default) text inside double quotation marks is never split,
 * so every sentence has balanced quotes when the paragraph has. Pass false to split
 * inside speech as well, for cutting pages.
 * @param {string} text
 * @param {boolean} [respectQuotes]
 * @returns {string[]}
 */
export function splitSentences(text, respectQuotes = true) {
  /** @type {string[]} */
  const out = [];
  const n = text.length;
  let start = 0;
  let inQuote = false;
  for (let i = 0; i < n; i++) {
    const ch = text[i];
    if (ch === '"') {
      inQuote = !inQuote;
      continue;
    }
    if (ch !== "." && ch !== "!" && ch !== "?") continue;

    let j = i;
    while (j + 1 < n && ".!?".includes(text[j + 1])) j++;
    const run = text.slice(i, j + 1);

    let k = j + 1;
    let quoteAfter = inQuote;
    let closedSpeech = false;
    while (k < n && "\"')]".includes(text[k])) {
      if (text[k] === '"') {
        if (quoteAfter) closedSpeech = true;
        quoteAfter = !quoteAfter;
      }
      k++;
    }
    inQuote = quoteAfter;
    i = k - 1;
    if (k >= n || text[k] !== " ") continue;

    let t = k + 1;
    while (t < n && "\"'([".includes(text[t])) t++;
    const next = text[t];
    const startsSentence = next !== undefined && /[A-Z0-9]/.test(next);
    const ellipsis = run.length >= 2 && !/[!?]/.test(run);
    if (!startsSentence || ellipsis) continue;
    if (run === "." && isAbbreviation(text, i - (k - j - 1), next)) continue;
    if (respectQuotes && quoteAfter) continue;
    if (closedSpeech && /[!?]/.test(run) && isAttribution(text, k + 1)) continue;

    out.push(text.slice(start, k));
    start = k + 1;
  }
  if (start < n) out.push(text.slice(start));
  return out;
}

/**
 * True when every double quotation mark in `text` opens and closes in order, and none
 * is left open at the end of a paragraph (a newline) or of the text.
 * @param {string} text
 * @returns {boolean}
 */
export function quotesBalanced(text) {
  let open = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\n" && open) return false;
    if (ch !== '"') continue;
    const prev = text[i - 1];
    const next = text[i + 1];
    if (!open) {
      if (next === undefined || next === " " || next === "\n") return false;
      if (prev !== undefined && !/[\s(\[\-']/.test(prev)) return false;
    } else if (prev === undefined || prev === " " || prev === "\n") {
      return false;
    }
    open = !open;
  }
  return !open;
}

/** True when round and square brackets open and close in order. */
function bracketsBalanced(/** @type {string} */ text) {
  /** @type {string[]} */
  const stack = [];
  for (const ch of text) {
    if (ch === "(" || ch === "[") stack.push(ch);
    else if (ch === ")" && stack.pop() !== "(") return false;
    else if (ch === "]" && stack.pop() !== "[") return false;
  }
  return stack.length === 0;
}

// ---------------------------------------------------------------------------
// Language that must not be offered as a quote
// ---------------------------------------------------------------------------

/**
 * Slurs, insults about disability, a few swear words, and names of peoples. Many of the
 * names are ordinary words today, but these old books often use them in a hurtful way, so
 * a passage with one of them is left out.
 */
const FLAGGED =
  /\b(?:nigg(?:er(?:s|heads?)?|as?)|negro(?:es)?|negress(?:es)?|dark(?:y|ey|ies)|injuns?|half-(?:breeds?|bloods?|castes?)|savages|squaws?|redskins?|chinam[ae]n|coolies?|gips(?:y|ies)|gyps(?:y|ies)|jew(?:s|ess|ish)?|heathens?|blacks|natives|lascars?|hindoos?|mulatto(?:es)?|hottentots?|cannibals?|turks?|mahometans?|blackamoors?|cripples?|crippled|hunchbacks?|idiots?|idiotic|imbeciles?|lunatics?|sluts?|damn(?:ed)?|bastards?|whores?)\b/i;

/**
 * True when `text` contains one of these words. Such
 * text is never used as a quote, and neither is anything else on the same book page.
 * @param {string} text
 * @returns {boolean}
 */
export function hasFlaggedLanguage(text) {
  return FLAGGED.test(text);
}

// ---------------------------------------------------------------------------
// From raw text to chapters of paragraphs
// ---------------------------------------------------------------------------

const NUMBER_WORD =
  "(?:[IVXLC]+|\\d+|ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE|TEN|One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten)";
const HEADING_WORD = new RegExp(
  `^(?:CHAPTER|Chapter|STAVE|Stave|LETTER|Letter|PART|Part|BOOK|Book|VOLUME|Volume)\\s+${NUMBER_WORD}(?![A-Za-z0-9])`,
);
/** "I", "IV." on a line of its own. */
const HEADING_NUMERAL = /^[IVXLC]+\.?$/;
/** "I. A SCANDAL IN BOHEMIA". */
const HEADING_NUMERAL_TITLE = /^[IVXLC]+\.\s+[^a-z]+$/;

/** True when a block of lines is a chapter, part or section heading. */
function isHeading(/** @type {string[]} */ lines) {
  if (lines.length > 3 || lines.join(" ").length > 160) return false;
  const first = lines[0];
  return HEADING_WORD.test(first) || HEADING_NUMERAL.test(first) || HEADING_NUMERAL_TITLE.test(first);
}

/**
 * True when a block is set as verse (or a sign, a list, an address) rather than wrapped
 * prose. No line of verse carries on in lower case, and then one of these holds:
 * every line is indented; or there are four or more lines, each broken early, where the
 * next word would still have fitted (`fit` is the width a wrapped line of prose always
 * fills); or there are four or more lines and most begin with a capital in mid-sentence.
 * @param {string[]} lines right-trimmed raw lines, indentation kept
 * @param {number} fit
 */
function isVerse(lines, fit) {
  if (lines.length < 2) return false;
  const content = lines.map((line) => line.trim());
  if (content.slice(1).some((line) => /^[a-z]/.test(line))) return false;
  if (lines.every((line) => line.startsWith(" "))) return true;
  if (lines.length < 4) return false;
  const brokenEarly = content
    .slice(0, -1)
    .every((line, i) => line.length + 1 + content[i + 1].split(" ")[0].length <= fit);
  if (brokenEarly) return true;
  let capitals = 0;
  for (let i = 1; i < content.length; i++) {
    if (/^["']?[A-Z]/.test(content[i]) && !/[.!?]["')]*$/.test(content[i - 1])) capitals++;
  }
  return capitals >= 2 && capitals >= (content.length - 1) / 2;
}

/**
 * Chapter openings are often printed with the first word in capitals ("MARLEY was
 * dead"). That is typesetting, not emphasis, so it is undone: "Marley was dead".
 */
function fixCapsOpening(/** @type {string} */ text) {
  const m = /^(["']?)([A-Z][A-Z']+)([.,!?:;]* )(?=(\S+))/.exec(text);
  if (!m) return text;
  const [, quote, word, gap, nextWord] = m;
  // Leave real shouting alone: "OFF WITH HIS HEAD".
  if (/^[A-Z']{2,}[.,!?]?$/.test(nextWord)) return text;
  return quote + word[0] + word.slice(1).toLowerCase() + gap + text.slice(m[0].length);
}

/**
 * @typedef {object} Paragraph
 * @property {string} text      typeable text; verse keeps its line breaks as "\n"
 * @property {boolean} verse    set as lines rather than running prose
 * @property {boolean} lossy    a character with no keyboard spelling was removed
 */

/**
 * Cleans one raw Project Gutenberg file into chapters of paragraphs holding only the
 * author's prose: no wrapper, front matter, contents, headings, tags or notes.
 * @param {string} raw
 * @param {BookSource} source
 * @param {(kind: string, text: string) => void} [trace] called for each dropped or special block
 * @returns {Paragraph[][]}
 */
export function cleanBook(raw, source, trace = () => {}) {
  let body = stripGutenberg(raw);

  const start = source.start.exec(body);
  if (!start) throw new Error(`${source.id}: start of story not found`);
  body = body.slice(start.index + (source.skipStartLine ? start[0].length : 0));
  if (source.end) {
    const end = source.end.exec(body);
    if (!end) throw new Error(`${source.id}: end of story not found`);
    body = body.slice(0, end.index);
  }

  body = removeTags(body);

  const blocks = body
    .split(/\n(?:[ \t]*\n)+/)
    .map((block) => block.split("\n").map((line) => line.trimEnd()).filter((line) => line.trim() !== ""))
    .filter((lines) => lines.length > 0);

  // The width every wrapped line of prose reaches: the 10th percentile of lines that are
  // followed by another line of the same paragraph.
  const filled = blocks.flatMap((lines) => lines.slice(0, -1).map((line) => line.trim().length)).sort((a, b) => a - b);
  const fit = filled[Math.floor(filled.length * 0.1)] ?? 60;

  /** @type {Paragraph[][]} */
  const chapters = [[]];
  let skip = 0;
  let chapterStart = true;
  for (const rawLines of blocks) {
    const lines = rawLines.map((line) => line.trim());
    // A line that ends in a hyphen was broken inside a compound: "something-to-" / "make-it-better".
    const joined = lines.reduce((all, line) => all + (/[A-Za-z]-$/.test(all) && !all.endsWith("--") ? "" : " ") + line);
    if (isHeading(lines)) {
      trace("heading", joined);
      if (chapters[chapters.length - 1].length > 0) chapters.push([]);
      skip = source.afterHeading ?? 0;
      chapterStart = true;
      continue;
    }
    if (skip > 0) {
      skip--;
      trace("after-heading", joined);
      continue;
    }
    if (/^[\s*.\-_=~+#]+$/.test(joined) || /^(?:THE END|FINIS|The End)\.?$/.test(joined)) {
      trace("rule", joined);
      continue;
    }
    if (source.drop?.some((re) => re.test(joined))) {
      trace("drop", joined);
      continue;
    }
    // A footnote: "*The mutineers were soon only eight in number..."
    if (/^\*\S/.test(joined)) {
      trace("footnote", joined);
      continue;
    }

    const verse = isVerse(rawLines, fit);
    let text;
    let dropped = "";
    if (verse) {
      const parts = lines.map((line) => normaliseDetailed(line));
      text = parts.map((p) => p.text).filter((t) => t !== "").join("\n");
      dropped = parts.map((p) => p.dropped).join("");
      trace("verse", text);
    } else {
      const detail = normaliseDetailed(joined);
      text = detail.text;
      dropped = detail.dropped;
    }
    if (text === "") continue;
    if (chapterStart && !verse) {
      let fixed = fixCapsOpening(text);
      // The same typesetting leaves out the opening quotation mark: DO you know," said Anne.
      if (!fixed.startsWith('"') && !quotesBalanced(fixed) && quotesBalanced(`"${fixed}`)) fixed = `"${fixed}`;
      if (fixed !== text) trace("caps", `${text.slice(0, 50)} => ${fixed.slice(0, 50)}`);
      text = fixed;
    }
    if (chapterStart) trace("opening", text.slice(0, 90));
    chapterStart = false;
    if (dropped) trace("dropped-chars", `${dropped} in: ${text.slice(0, 70)}`);

    // A removed illustration can leave a paragraph in two halves: "...the idea of his" /
    // "being gone to London...". A block that carries on in lower case after one that
    // stopped mid-sentence is joined back on.
    const chapter = chapters[chapters.length - 1];
    const previous = chapter[chapter.length - 1];
    if (previous && !previous.verse && !verse && /^[a-z]/.test(text) && /[A-Za-z0-9,]$/.test(previous.text)) {
      trace("rejoined", `${previous.text.slice(-40)} + ${text.slice(0, 40)}`);
      previous.text += ` ${text}`;
      previous.lossy ||= dropped !== "";
      continue;
    }
    chapter.push({ text, verse, lossy: dropped !== "" });
  }
  return chapters.filter((chapter) => chapter.length > 0);
}

// ---------------------------------------------------------------------------
// Pages
// ---------------------------------------------------------------------------

/** Cost of ending a page in the middle of a paragraph (as bad as being 200 characters off target). */
const COST_MID_PARAGRAPH = 4;
/** Extra cost of ending a page inside a spoken line. */
const COST_INSIDE_SPEECH = 4;
/** Extra cost of ending a page inside a sentence too long to fit on one page. */
const COST_INSIDE_SENTENCE = 12;
/** Cost of a page that runs from one chapter into the next. */
const COST_ACROSS_CHAPTERS = 8;
/** Cost of a page outside the allowed size: only paid when nothing else is possible. */
const COST_BAD_SIZE = 10000;

/**
 * Splits text that is too long for one page at "; ", then ", ", then any space.
 * @param {string} text
 * @param {number} limit
 * @returns {string[]}
 */
function splitLong(text, limit) {
  if (text.length <= limit) return [text];
  const half = text.length / 2;
  for (const mark of ["; ", ": ", ", ", " "]) {
    let best = -1;
    for (let i = text.indexOf(mark); i !== -1; i = text.indexOf(mark, i + 1)) {
      if (best === -1 || Math.abs(i - half) < Math.abs(best - half)) best = i;
    }
    if (best > 0) {
      const cut = best + mark.length - 1;
      return [...splitLong(text.slice(0, cut), limit), ...splitLong(text.slice(cut + 1), limit)];
    }
  }
  return [text.slice(0, limit), ...splitLong(text.slice(limit), limit)];
}

/**
 * @typedef {object} Unit
 * @property {string} text
 * @property {string} join       what joins it to the unit before: "", " " or "\n"
 * @property {number} cutCost    cost of ending a page just before this unit
 * @property {boolean} chapterStart
 * @property {number} paragraph  index of its paragraph, counted through the whole book
 */

/**
 * Lays a book out in pages and reports which pages each paragraph landed on.
 * @param {string[][]} chapters paragraphs by chapter
 * @returns {{ pages: string[], pagesOfParagraph: [number, number][] }}
 */
export function paginateDetailed(chapters) {
  /** @type {Unit[]} */
  const units = [];
  let paragraph = 0;
  for (const chapter of chapters) {
    chapter.forEach((text, p) => {
      const chapterStart = p === 0;
      /** @type {{ text: string, join: string, cutCost: number }[]} */
      const pieces = [];
      if (text.includes("\n")) {
        // Verse stays whole unless it cannot fit on a page; then it is cut between lines.
        if (text.length <= PAGE_TARGET) pieces.push({ text, join: "\n", cutCost: 0 });
        else text.split("\n").forEach((line) => pieces.push({ text: line, join: "\n", cutCost: COST_MID_PARAGRAPH }));
      } else {
        for (const sentence of splitSentences(text, true)) {
          let firstInSentence = true;
          for (const inner of splitSentences(sentence, false)) {
            let firstInInner = true;
            for (const piece of splitLong(inner, PAGE_TARGET)) {
              let cutCost = COST_MID_PARAGRAPH;
              if (!firstInSentence) cutCost += COST_INSIDE_SPEECH;
              if (!firstInInner) cutCost += COST_INSIDE_SENTENCE;
              pieces.push({ text: piece, join: " ", cutCost });
              firstInSentence = false;
              firstInInner = false;
            }
          }
        }
      }
      pieces.forEach((piece, i) => {
        units.push({
          text: piece.text,
          join: units.length === 0 ? "" : i === 0 ? "\n" : piece.join,
          cutCost: i === 0 ? 0 : piece.cutCost,
          chapterStart: i === 0 && chapterStart,
          paragraph,
        });
      });
      paragraph++;
    });
  }

  const n = units.length;
  /** @type {number[]} */
  const best = new Array(n + 1).fill(Infinity);
  /** @type {number[]} */
  const from = new Array(n + 1).fill(-1);
  best[0] = 0;
  for (let end = 1; end <= n; end++) {
    let length = 0;
    let chaptersInside = 0;
    for (let begin = end - 1; begin >= 0; begin--) {
      // The page holds units[begin .. end - 1].
      length += units[begin].text.length + (begin < end - 1 ? units[begin + 1].join.length : 0);
      if (begin < end - 1 && units[begin + 1].chapterStart) chaptersInside++;
      if (length > PAGE_MAX && begin < end - 1) break;
      if (best[begin] === Infinity) continue;
      let cost = ((length - PAGE_TARGET) / 100) ** 2 + chaptersInside * COST_ACROSS_CHAPTERS;
      if (length < PAGE_MIN || length > PAGE_MAX) cost += COST_BAD_SIZE;
      if (end < n) cost += units[end].cutCost;
      if (best[begin] + cost < best[end]) {
        best[end] = best[begin] + cost;
        from[end] = begin;
      }
    }
  }

  /** @type {number[]} */
  const cuts = [];
  for (let end = n; end > 0; end = from[end]) cuts.unshift(end);

  /** @type {string[]} */
  const pages = [];
  /** @type {[number, number][]} */
  const pagesOfParagraph = [];
  let begin = 0;
  for (const end of cuts) {
    let page = "";
    for (let i = begin; i < end; i++) {
      page += (i === begin ? "" : units[i].join) + units[i].text;
      const span = pagesOfParagraph[units[i].paragraph];
      if (span) span[1] = pages.length;
      else pagesOfParagraph[units[i].paragraph] = [pages.length, pages.length];
    }
    pages.push(page);
    begin = end;
  }
  return { pages, pagesOfParagraph };
}

/**
 * Lays a book out in pages of 700 to 1300 characters. Pages end at a paragraph end
 * where they can and at a sentence end otherwise, sit as close to 1000 characters as
 * that allows, and avoid running one chapter into the next. Paragraphs on a page are
 * joined with "\n"; joining the pages back with " " or "\n" gives the book.
 * @param {string[][]} chapters paragraphs by chapter
 * @returns {string[]}
 */
export function paginate(chapters) {
  return paginateDetailed(chapters).pages;
}

// ---------------------------------------------------------------------------
// Quotes
// ---------------------------------------------------------------------------

/** First words that lean on whatever came before, so the passage cannot stand alone. */
const DEPENDENT_OPENERS = new Set([
  "And", "But", "Or", "Nor", "So", "Then", "Yet", "For", "Thus", "Therefore", "However", "Still", "Besides",
  "Moreover", "Also", "Indeed", "Hence", "Accordingly", "Nevertheless", "Otherwise", "Instead", "Presently",
  "Afterwards", "Whereupon", "Here", "This", "That", "These", "Those", "Such", "Both", "Neither", "Either",
  "Another", "Others", "Well", "Oh", "O", "Ah", "Yes", "No", "Why", "Now", "Again", "Next", "Finally",
  "Meanwhile", "Consequently", "Certainly", "Anyhow", "Anyway", "Even", "Only", "Not", "Whether", "Which",
  "Who", "Whom", "Whose", "Where", "What", "How", "Because", "Though", "Although", "Unless", "Than",
  "He", "She", "They", "His", "Her", "Hers", "Their", "Its", "Him", "Them", "Himself", "Herself",
  "Later", "Afterward", "Thereafter", "Immediately", "Eventually", "Directly", "Whereat", "Thereupon",
  "True", "Casually", "Almost", "Nobody", "Naturally", "Evidently", "Apparently", "Somehow", "Altogether",
]);

/** First words of a spoken line that answer something said before. */
const SPOKEN_OPENERS = new Set([
  "Sure", "Perhaps", "Exactly", "Precisely", "Quite", "Very", "Nonsense", "Pooh", "Come", "Thank", "Thanks",
  "Hush", "Hold", "Stop", "Wait", "Nay", "Aye", "Ay", "Ha", "Hallo", "Hullo", "Halloa", "Eh", "Hem", "Humph",
  "Pshaw", "Bah", "Tut", "Really", "Bless", "Please", "Pray", "Hurrah", "Bravo", "Alas", "Dear", "Good", "Right",
  "True", "Of", "All", "Likely", "Decidedly", "Gee", "Mush", "Aw", "Lor", "Lord", "Law", "Laws", "Goodness",
  "Gracious", "Mercy", "Heavens", "It", "You", "We", "Do", "Did", "Don't", "Is", "Are", "Was", "Can", "Could",
  "Would", "Will", "Shall", "Have", "Has", "May", "Must", "Never", "Nothing", "Then", "There", "Just", "Let",
]);

/** Opening phrases that point back at something the reader has not seen. */
const DEPENDENT_PHRASE =
  /^(?:At (?:this|that|last|length|these|those|any rate|all events|once)|After (?:this|that|a while|all|which)|With (?:this|that|these|those|which)|In (?:this|that|these|those|spite|consequence|short|fact|vain|one way|the meantime|the mean time|a moment|another moment|reply|answer|return|the present|the end|the same|the first place|any case|either case)|On (?:this|that|hearing|the (?:contrary|other))|By (?:this|that)|Upon (?:this|that)|As (?:for|to|soon as (?:he|she|they|it)|he|she|they|it)|When (?:he|she|they|it|this|that|these)|While (?:he|she|they|it)|If (?:he|she|they|it)|Before (?:he|she|they|it)|After (?:he|she|they|it)|Of course|The (?:latter|former|other|others|next|rest|same|result|two|three|second|third|fourth|last)|Just then|Once more|All this|All these|All that|To this|To that|From (?:this|that)|For (?:this|that)|Some of (?:them|these)|One of (?:them|these)|Each of them|Most of them|There(?:fore|upon)|It (?:(?!is\b|was\b)\w+)|So saying|Having (?:said|done)|Up \w+ went|Soon after(?:wards)?,|Dear heart)\b/;

/** Words of a vivid or general kind: a push toward passages worth typing. */
const VIVID =
  /\b(?:always|never|every|everything|everybody|nobody|world|life|heart|hearts|mind|soul|love|loved|happy|happiness|sorrow|truth|dream|dreams|dreamed|hope|hopes|wonder|wonders|wonderful|beauty|beautiful|sky|sea|wind|winds|river|sun|sunshine|sunlight|sunset|moon|moonlight|star|stars|night|morning|evening|dawn|twilight|spring|summer|autumn|winter|fire|flame|light|dark|darkness|shadow|shadows|silence|silent|storm|snow|frost|ice|rain|mist|fog|cloud|clouds|garden|flowers|roses|trees|forest|wood|woods|meadow|hill|hills|mountain|mountains|valley|ship|island|gold|golden|silver|magic|adventure|courage|brave|friend|friends|home|music|song|sang|laugh|laughed|laughter|birds|bird|wild|bright|shining|glowing|sparkling|gleaming|whisper|whispered|thunder|lightning|waves|ocean|shore|treasure|secret|strange|curious|glorious|splendid|delight|delightful|joy|joyful|lonely|gentle|quiet|peace|peaceful|sweet|warm|cold|green|blue|red|white|black|grey|gray)\b/gi;

/** Spellings of dialect and dropped letters: hard to read alone and awkward to type. */
const DIALECT =
  /(?:\b(?:th'|tha'|o'|an'|wi'|ha'|i'|a'|nowt|owt|canna|dinna|allus|summat|sartain|ye|yer|ain't|warn't|hain't|'ud|d'ye|t'|mun|munnot|nobbut|thee|thysel|thy|thou|hast|dost|wot|sez|wuz|ole|dunno|gwine|dat|dis|dem|dose|den|heem|mooch|lak|t'ing|t'ink|w'en|vair|eef|agin|dooty|afore|arter|axed|nohow|sech|jest|git|gen'leman|gen'lemen|cap'n|sperrit|sperrits|ee|lookee|thankee|thank'ee|mebbe|p'r'aps|'cause|o'clock's|feex|gar|t'row|t'ree|t'ousand|hees|dere|dey|w'at|mak|tak|wan|sacredam)(?![A-Za-z'])|(?<=[a-z])in'(?![A-Za-z])|(?:^|[\s"(])'(?:em|im|er|ow|ave|ere|ome|ad|is|as|un|cos|appen|urt|ell|tis|twas|twere|bout|cept|fraid|deed)\b)/gi;

/** Words that only make sense after something the reader has not seen. */
const BACK_REFERENCE =
  /\b(?:this|these|those|such|again|also|too|either|else|another|other|others|same|indeed|however|therefore|accordingly|besides|moreover|then|still|already|afterwards|meanwhile|instead|likewise|nevertheless|otherwise|though|now|latter|former|thus|hence|so saying|at last|at length|after all|at once|once more|any more|no longer|no more|did so|do so|done so|equally|as before|next moment|certainly|as well|in return|the (?:proposal|question|subject|matter|idea|suggestion|remark|news|answer|request|offer|invitation|scheme|plan|affair|event|circumstance|occurrence|incident|result|rest|others?|two|three|whole|case|fact|truth|point|thing|business|reason|change|difference|whole of it))\b|\bthat(?=[,.;:!?]|$)|\b(?:after|at|with|upon|by|in|for|from|of|to|all|like) that\b(?! (?:he|she|it|they|we|i|you|the|a|an|his|her|their|my|our|there|no|not|if|when|which|what|was|is|were|had|would|could)\b)/gi;

/** Verbs that answer a line the reader has not seen. */
const RESPONSE =
  /\b(?:replied|answered|returned|retorted|rejoined|assented|agreed|objected|continued|repeated|persisted|resumed|went on|added|responded|echoed|interrupted|protested|reply|answer|obeyed|refused|consented|declined|nodded|explained|complied|obliged|hesitated|said nothing)\b/i;

/** Words too common to make a sentence vivid. */
const PLAIN_WORDS = new Set(
  (
    "a an the and or but nor so yet for of to in on at by with from into onto upon over under up down out off about after " +
    "before as if than then that this these those there here when while where who whom whose which what how why i me my mine " +
    "myself we us our ours you your yours he him his himself she her hers herself it its itself they them their theirs " +
    "themselves one is am are was were be been being have has had having do does did done will would shall should can could " +
    "may might must not no yes all any some such very much more most many few too also only just even still again now ever " +
    "never always quite rather said say says go went gone going come came coming get got make made see saw seen know knew " +
    "think thought take took taken well like own other another each every both either neither same thing things something " +
    "anything nothing everything way time little good great old long though although because until till since through " +
    "between among against without within along across behind beside toward towards away back round around once twice first " +
    "last next two three cannot don't didn't wouldn't couldn't i'm i'll i've it's that's there's what's isn't wasn't " +
    "looked look looking seemed seem felt feel asked told tell began begin turned turn put give gave given let want wanted " +
    "found find heard hear left right place moment day days man men woman people mind sure really indeed perhaps " +
    "however therefore course matter case fact kind sort part rest"
  ).split(" "),
);

/** Who the pronoun "she" can point at, and who "he" can. Names in neither list suit either. */
const FEMALE =
  /\b(?:Alice|Elizabeth|Lizzy|Eliza|Jane|Lydia|Kitty|Mary|Charlotte|Caroline|Georgiana|Anne|Marilla|Diana|Rachel|Dorothy|Martha|Justine|Agatha|Safie|Irene|Em|Glinda|Susan|Josie|Ruby|Minnie|Mercedes|Mrs|Miss|Lady|Queen|Duchess|Aunt|Madam|Mademoiselle|mother|mamma|sister|girl|woman|wife|daughter|niece|witch|maid|nurse|housekeeper|governess|landlady|hostess|mistress)\b/i;
const MALE =
  /\b(?:Darcy|Bingley|Wickham|Collins|Holmes|Watson|Jim|Silver|Scrooge|Marley|Bob|Fred|Tim|Toto|Victor|Clerval|Henry|Walton|Felix|Mole|Rat|Toad|Badger|Otter|Matthew|Gilbert|Colin|Dickon|Ben|George|Harris|Montmorency|Buck|Thornton|Spitz|Perrault|Francois|Scarecrow|Woodman|Lion|Oz|Hatter|King|Gryphon|Rabbit|Bill|Flint|Pew|Livesey|Smollett|Trelawney|Hands|Craven|Lestrade|Frankenstein|Hal|Charles|Mr|Sir|Dr|Captain|Squire|Colonel|Lord|Uncle|father|papa|brother|boy|man|husband|son|nephew|gentleman|soldier|sailor|doctor|driver|clerk|landlord|host|master|fellow|lad|inspector|officer|policeman|clergyman|coachman|gardener|wizard)\b/i;
/** Nouns for people and animals of either sex, which any pronoun may point at. */
const SOMEBODY =
  /^(?:child|children|friend|friends|companion|companions|stranger|strangers|servant|servants|people|men|women|girls|boys|ladies|gentlemen|creature|creatures|animal|animals|ghost|spirit|monster|baby|visitor|visitors|guest|guests|client|cook|guard|porter|crew|company|party|family|travelers|travellers|neighbours|neighbors|pirates|buccaneers|mutineers|wolves|wolf|dog|dogs|cat|horse|horses|bird|birds|robin|team|pack|mates|mouse|mice|caterpillar|hare|dormouse|turtle|knave|jury|monkeys|weasels|stoats|rabbits|sisters|brothers|parents|daughters|sons|officers|soldiers|sailors|others|two|three|pair|couple|crowd|audience|passengers|villagers|cottagers|students|pupils|scholars|doctors|police|ducks|swallows|otters|hedgehogs|crows|bees|pony|fox|lamb|cow|cows|pig|goose|person|stranger|youth|maiden|dame|prisoner|witness|patient|poet|author|reader|traveller|traveler|wretch|being|fiend|daemon|villain|hero|heroine)$/;
/** Sentence openers that are capitalised only because they come first. */
const NOT_A_NAME =
  /^(?:The|A|An|When|While|As|If|In|On|At|After|Before|With|Without|There|One|Once|Every|All|Some|Many|Most|No|Not|To|From|By|For|Since|Until|Though|Suddenly|Soon|Then|Now|Here|It|This|That|What|How|Why|Who|Where|Never|Nothing|Just|Even|Only|Perhaps|During|Through|Under|Over|Up|Down|Out|Late|Early|Next|Presently|Meanwhile|Having|Being|Each|Both|Such|Two|Three|Still|Yet|So|And|But|Or|Nor|Of|Upon|Again|About|Above|Across|Along|Among|Behind|Below|Beside|Between|Beyond|Inside|Outside|Near|Toward|Towards|Within|Whenever|Wherever|Whatever|Whether|Because|Although|Unless|Had|Was|Were|Is|Are|Do|Did|Does|Have|Has|Can|Could|Would|Should|Shall|Will|May|Might|Must|Let|Yes|Oh|Well|I|We|You|My|Our|Your|His|Her|Their|Its|He|She|They|Everything|Everybody|Everyone|Somebody|Someone|Something|Anybody|Nobody|Away|Far|Half|Little|Much|More|Very|Quite|Almost|Nearly|Always|Often|Sometimes|Ever|Thus|Instead|Indeed|Besides|Except|Like|Unlike|Slowly|Quickly|Gradually|Finally|First|Second|Last|Outside|Above|Day|Night|Morning|Evening|Twice|Hardly|Scarcely|Rather|Too|Later|Afterward|Afterwards|Thereafter|Somehow|Somewhere|Meantime|Today|Yesterday|Tomorrow|Tonight|Altogether|Already|Beneath|Underneath|Opposite|Round|Around|Past|Despite|Throughout|Till|Whoever|Whichever|Twenty|Thirty|Four|Five|Six|Seven|Eight|Nine|Ten|Several|Any|Another|Other|Those|These|Against|Amid|Among|Off|Into|Onto|Except|Here|Yonder|Long|Many|Few|Less|Least|Best|Worst|Better|Worse|Whose|Which)$/;

/** Names that end in "ly"; other capitalised "-ly" words at the start of a sentence are adverbs. */
const LY_NAMES = /^(?:Emily|Dolly|Molly|Polly|Lily|Sally|Billy|Willy|Holly|Nelly|Kelly|Italy|July)$/;

/**
 * True when the pronoun at `index` has someone before it in `sentence` that it could
 * mean. "him", "them" and "her" as an object ("stared at her") need two people before
 * them, because the first is the one doing the staring.
 * @param {string} sentence
 * @param {number} index
 * @param {string} pronoun lower case
 */
function hasAntecedent(sentence, index, pronoun) {
  // People named inside a finished spoken line are not who "he cried" is about.
  const before = sentence.slice(0, index).replace(/"[^"]*"/g, " ");
  const after = sentence.slice(index + pronoun.length);
  const female = FEMALE.test(before);
  const male = MALE.test(before);
  const words = before.replace(/^["'( ]+/, "").split(/\s+/).filter(Boolean);
  const people = new Set();
  words.forEach((w, i) => {
    const bare = w.replace(/'s$/, "").replace(/[^A-Za-z]/g, "");
    if (!/^[A-Z][a-z]+$/.test(bare)) return;
    if (i === 0 && (NOT_A_NAME.test(bare) || (/ly$/.test(bare) && !LY_NAMES.test(bare)))) return;
    if (/^(?:Mr|Mrs|Miss|Dr|Sir|Lady|St|Aunt|Uncle|Captain|I)$/.test(bare)) return;
    // "Mrs. Medlock" is a woman whatever the surname; the title is what tells us.
    const title = i > 0 ? words[i - 1].replace(/[^A-Za-z]/g, "") : "";
    if (/^(?:Mrs|Miss|Lady|Aunt)$/.test(title)) return void people.add("mrs");
    if (/^(?:Mr|Sir|Dr|Uncle|Captain)$/.test(title)) return void people.add("mr");
    people.add(bare);
  });
  // "the captain", "my poor mother", "two old friends"
  for (const m of before.matchAll(/\b[a-z][a-z-]+\b/g)) {
    if (SOMEBODY.test(m[0]) || FEMALE.test(m[0]) || MALE.test(m[0])) people.add(m[0]);
  }

  const object =
    pronoun === "him" || pronoun === "them" || (pronoun === "her" && /^(?:[,.;:!?"')]|$| (?:and|but|or|to|in|on|at|with|for|from|by|as|that|when|if|so|a|an|the)\b)/.test(after));
  if (people.size < (object ? 2 : 1)) return false;
  const either = [...people].some((name) => !FEMALE.test(name) && !MALE.test(name));
  if (/^(?:he|him|his|himself)$/.test(pronoun)) return male || either;
  if (/^(?:she|her|hers|herself)$/.test(pronoun)) return female || either;
  return true;
}

/**
 * True when the first words of `text` can open a quote: a capital letter (after at most
 * a double quotation mark; a single one would be speech inside speech) and no word or
 * phrase that leans on what came before.
 * @param {string} text
 */
function opensWell(text) {
  if (!/^"?[A-Z]/.test(text)) return false;
  const spoken = text.startsWith('"');
  const opening = spoken ? text.slice(1) : text;
  const firstWord = /^[A-Za-z']+/.exec(opening)?.[0] ?? "";
  const firstBase = firstWord.split("'")[0];
  if (DEPENDENT_OPENERS.has(firstWord) || DEPENDENT_OPENERS.has(firstBase)) return false;
  if (spoken && (SPOKEN_OPENERS.has(firstWord) || SPOKEN_OPENERS.has(firstBase))) return false;
  return !DEPENDENT_PHRASE.test(opening);
}

/**
 * What scoring needs to know about one sentence. Passages are scored by adding these
 * up, so each sentence is only ever analysed once however many passages include it.
 * @typedef {object} SentenceFeatures
 * @property {number} words
 * @property {number} letters
 * @property {number} commas       commas and semicolons
 * @property {number} digits
 * @property {number} caps         words in capitals
 * @property {number} dialect      dialect spellings
 * @property {string[]} vivid      distinct vivid words
 * @property {string[]} meaningful distinct words that carry meaning rather than grammar
 * @property {number} speech       characters inside double quotation marks
 * @property {boolean} plain       ordinary prose with no offensive language
 * @property {boolean} endsWell    ends at ".", "!" or "?" and not on a trailing-off "..." or dash
 * @property {{ unresolved: number, backReferences: number, response: boolean, earlyIt: boolean } | null} opening
 */

/** @type {Map<string, SentenceFeatures>} */
const FEATURES = new Map();

/** The features of one sentence, worked out once and remembered. */
function featuresOf(/** @type {string} */ sentence) {
  const known = FEATURES.get(sentence);
  if (known) return known;
  const words = sentence.split(" ");
  const meaningful = new Set();
  let caps = 0;
  words.forEach((word, i) => {
    if (/^[^a-z]*[A-Z]{3,}[^a-z]*$/.test(word)) caps++;
    const bare = word.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, "");
    if (bare.length < 4) return;
    // Names are not vivid: skip capitalised words unless they start a sentence.
    if (/^[A-Z]/.test(bare) && i > 0 && !/[.!?]["')]*$/.test(words[i - 1])) return;
    const lower = bare.toLowerCase();
    if (!PLAIN_WORDS.has(lower)) meaningful.add(lower);
  });
  /** @type {SentenceFeatures} */
  const features = {
    words: words.length,
    letters: sentence.replace(/[^A-Za-z]/g, "").length,
    commas: (sentence.match(/[,;]/g) ?? []).length,
    digits: (sentence.match(/[0-9]/g) ?? []).length,
    caps,
    dialect: (sentence.match(DIALECT) ?? []).length,
    vivid: [...new Set((sentence.match(VIVID) ?? []).map((w) => w.toLowerCase()))],
    meaningful: [...meaningful],
    speech: (sentence.match(/"[^"]*"/g) ?? []).reduce((sum, s) => sum + s.length, 0),
    plain: !/[^A-Za-z0-9 .,;:!?'"()\-]/.test(sentence) && !hasFlaggedLanguage(sentence),
    endsWell: /[.!?]["')]*$/.test(sentence) && !/(?:\.\.\.|-)["')]*$/.test(sentence),
    opening: null,
  };
  FEATURES.set(sentence, features);
  return features;
}

/** How much a sentence leans on what came before it, if it were to open a passage. */
function openingOf(/** @type {string} */ sentence) {
  const features = featuresOf(sentence);
  if (features.opening) return features.opening;
  // Only the narration is checked: who "he" is inside a spoken line is the speaker's business.
  const narration = sentence.replace(/"[^"]*"/g, (speech) => " ".repeat(speech.length));
  let unresolved = 0;
  for (const m of narration.matchAll(/\b(?:he|she|him|his|her|hers|they|them|their|himself|herself)\b/gi)) {
    if (!hasAntecedent(sentence, m.index, m[0].toLowerCase())) unresolved++;
  }
  features.opening = {
    unresolved,
    backReferences: (sentence.match(BACK_REFERENCE) ?? []).length,
    response: RESPONSE.test(sentence),
    // "George snatched it up": an "it" this early has nothing to point at.
    earlyIt: /^(?:\S+ ){1,3}it\b/.test(narration.trimStart()),
  };
  return features.opening;
}

/**
 * @typedef {object} Candidate
 * @property {string} text
 * @property {number} first   global index of the first sentence used
 * @property {number} last    global index of the last sentence used
 * @property {number} offset  character offset of the passage in the book
 * @property {number} score
 */

/**
 * Where a passage sits in its book.
 * @typedef {object} Placement
 * @property {boolean} startsParagraph
 * @property {boolean} endsParagraph
 * @property {number} paragraphs    how many paragraphs it spans
 * @property {boolean} [opensBook]  it starts with the first words of the book
 */

/**
 * Scores a passage given as its sentences (see `scorePassage`).
 * @param {string[]} sentences the passage, sentence by sentence
 * @param {string} text        the same passage as one string
 * @param {Placement} where
 * @returns {number | null}
 */
function scoreSentences(sentences, text, where) {
  if (!opensWell(text)) return null;
  if (!featuresOf(sentences[sentences.length - 1]).endsWell) return null;

  let words = 0;
  let letters = 0;
  let commas = 0;
  let digits = 0;
  let caps = 0;
  let dialect = 0;
  let speech = 0;
  for (const sentence of sentences) {
    const f = featuresOf(sentence);
    if (!f.plain) return null;
    words += f.words;
    letters += f.letters;
    commas += f.commas;
    digits += f.digits;
    caps += f.caps;
    dialect += f.dialect;
    speech += f.speech;
  }
  // Dialect is hard to read alone; shouting and number-heavy lines are poor practice.
  if (dialect > Math.floor(words / 60) || caps > 1 || digits > 4) return null;
  if (!quotesBalanced(text) || !bracketsBalanced(text)) return null;

  const short = text.length <= LENGTH_GROUPS[0].max;
  let score = 0;
  if (where.startsParagraph) score += 3;
  if (where.endsParagraph) score += 2;
  score -= (where.paragraphs - 1) * 0.75;
  score -= caps * 1.5;
  score -= digits * 0.4;
  score -= dialect * 2;

  // Vivid words, and plenty of words that carry meaning rather than grammar.
  const vivid = new Set();
  const meaningful = new Set();
  for (const sentence of sentences) {
    const f = featuresOf(sentence);
    for (const w of f.vivid) vivid.add(w);
    for (const w of f.meaningful) meaningful.add(w);
  }
  score += Math.min(4, vivid.size) * 0.6;
  score += Math.max(-1.5, Math.min(2.5, (meaningful.size / words - 0.3) * 10));

  // A passage that is nothing but speech has no speaker and no scene.
  const speechShare = speech / text.length;
  if (speechShare > 0.97) {
    if (text.length <= LENGTH_GROUPS[1].max) return null;
    score -= 3;
  } else if (speechShare > 0.5) score -= where.paragraphs > 1 ? 2.5 : 1;

  // The opening sentence must not lean on what came before it.
  const opening = openingOf(sentences[0]);
  if (opening.unresolved > 0) {
    if (short) return null;
    score -= 2 + opening.unresolved;
  }
  if (short && opening.backReferences > 0) return null;
  score -= Math.min(3, opening.backReferences) * 1.25;
  if (opening.response) {
    if (short) return null;
    score -= 2.5;
  }
  if (opening.earlyIt) {
    if (short) return null;
    score -= 2;
  }
  if (/^"?It (?:is|was)\b/.test(text)) score -= 0.75;
  // "Nervous?" "I had not!" A clipped spoken opening answers something unseen.
  if (/^"[^"]{1,18}[!?]"/.test(text)) score -= 1.5;
  // "Nobody spoke." "I objected." A curt opening sentence is usually a reaction.
  if (!short && sentences[0].length < 32) score -= 1.5;
  // The first words of a book are the ones people know.
  if (where.opensBook) score += 3;

  // Long strings of clauses are tiring; so are very long words.
  score -= Math.max(0, commas / words - 0.14) * 20;
  const average = letters / words;
  if (average > 5.6) score -= (average - 5.6) * 2;

  return score;
}

/**
 * Scores a passage; higher reads better on its own. Returns null when the passage must
 * not be used at all: it does not start and end on a sentence, leans on what came
 * before, has unbalanced quotation marks, or contains offensive language, heavy dialect
 * or characters that are not plain prose.
 * @param {string} text paragraphs separated by "\n"
 * @param {Placement} where
 * @returns {number | null}
 */
export function scorePassage(text, where) {
  return scoreSentences(text.split("\n").flatMap((paragraph) => splitSentences(paragraph)), text, where);
}

/**
 * Picks the quotes for one book: `quota[group]` passages per length group, spread
 * through the book, never overlapping, each starting and ending on a sentence.
 * @param {Paragraph[][]} chapters
 * @param {Set<number>} blocked indexes (through the whole book) of paragraphs that must not be quoted
 * @param {Record<string, number>} quota
 * @returns {{ text: string, length: string, offset: number }[]}
 */
export function pickQuotes(chapters, blocked, quota) {
  /**
   * @typedef {object} Para
   * @property {string[]} sentences
   * @property {number} firstSentence global index of its first sentence
   * @property {number} offset
   * @property {boolean} usable
   * @property {boolean} continues  carries on the sentence of the paragraph before
   * @property {number} chapter
   */
  /** @type {Para[]} */
  const paras = [];
  let sentenceCount = 0;
  let offset = 0;
  chapters.forEach((chapter, c) => {
    for (const p of chapter) {
      const index = paras.length;
      const usable = !p.verse && !p.lossy && !blocked.has(index) && quotesBalanced(p.text) && bracketsBalanced(p.text);
      const sentences = usable ? splitSentences(p.text) : [p.text];
      // "...he would laugh, and say:" / "I beg your pardon," and offer them his handkerchief.
      const before = chapter[chapter.indexOf(p) - 1];
      const continues = before !== undefined && !/[.!?]["')\]]*$/.test(before.text);
      paras.push({ sentences, firstSentence: sentenceCount, offset, usable, continues, chapter: c });
      sentenceCount += sentences.length;
      offset += p.text.length + 1;
    }
  });
  const total = offset;

  // Short exchanges of speech make poor quotes: only the longer groups may span paragraphs,
  // and then the first paragraph must be more than a one-line lead-in.
  const maxParagraphs = { short: 1, medium: 1, long: 3, epic: 5 };
  /** @type {Record<string, Candidate[]>} */
  const candidates = { short: [], medium: [], long: [], epic: [] };
  const longest = LENGTH_GROUPS[LENGTH_GROUPS.length - 1].max;

  paras.forEach((para, p) => {
    if (!para.usable) return;

    // Runs of sentences inside one paragraph. A run cannot start with a sentence that
    // opens badly, nor reach past one that is not plain prose.
    const plain = para.sentences.map((sentence) => featuresOf(sentence).plain);
    let startOffset = para.offset;
    for (let a = 0; a < para.sentences.length; a++) {
      let text = "";
      /** @type {string[]} */
      const run = [];
      const canStart = !(a === 0 && para.continues) && opensWell(para.sentences[a]);
      for (let b = a; canStart && b < para.sentences.length && plain[b]; b++) {
        text += (b === a ? "" : " ") + para.sentences[b];
        run.push(para.sentences[b]);
        if (text.length > longest) break;
        const group = lengthGroup(text.length);
        if (!group) continue;
        const score = scoreSentences(run, text, {
          startsParagraph: a === 0,
          endsParagraph: b === para.sentences.length - 1,
          paragraphs: 1,
          opensBook: p === 0 && a === 0,
        });
        if (score === null) continue;
        candidates[group].push({
          text,
          first: para.firstSentence + a,
          last: para.firstSentence + b,
          offset: startOffset,
          score,
        });
      }
      startOffset += para.sentences[a].length + 1;
    }

    // Runs of whole paragraphs inside one chapter.
    let text = para.sentences.join(" ");
    const run = [...para.sentences];
    const canStart = !para.continues && text.length >= 100 && opensWell(text) && plain.every(Boolean);
    for (let q = p + 1; canStart && q < paras.length && q - p < 5; q++) {
      const next = paras[q];
      if (!next.usable || next.chapter !== para.chapter) break;
      text += `\n${next.sentences.join(" ")}`;
      run.push(...next.sentences);
      if (text.length > longest) break;
      const group = lengthGroup(text.length);
      if (!group || q - p + 1 > maxParagraphs[group]) continue;
      const score = scoreSentences(run, text, {
        startsParagraph: true,
        endsParagraph: true,
        paragraphs: q - p + 1,
        opensBook: p === 0,
      });
      if (score === null) continue;
      candidates[group].push({
        text,
        first: para.firstSentence,
        last: next.firstSentence + next.sentences.length - 1,
        offset: para.offset,
        score,
      });
    }
  });

  const used = new Uint8Array(sentenceCount);
  const usedText = new Set();
  const isFree = (/** @type {Candidate} */ c) => {
    if (usedText.has(c.text)) return false;
    for (let i = c.first; i <= c.last; i++) if (used[i]) return false;
    return true;
  };
  /** @type {{ text: string, length: string, offset: number }[]} */
  const picked = [];
  const take = (/** @type {Candidate} */ c, /** @type {string} */ group) => {
    for (let i = c.first; i <= c.last; i++) used[i] = 1;
    usedText.add(c.text);
    picked.push({ text: c.text, length: group, offset: c.offset });
  };
  const better = (/** @type {Candidate} */ a, /** @type {Candidate | null} */ b) =>
    b === null || a.score > b.score || (a.score === b.score && a.offset < b.offset);

  // Longest first: long passages need the most room, short ones fit anywhere.
  for (const group of [...LENGTH_GROUPS].reverse().map((g) => g.name)) {
    const want = quota[group] ?? 0;
    let got = 0;
    // One passage from each equal slice of the book, so quotes come from all of it.
    for (let slice = 0; slice < want; slice++) {
      const from = (total * slice) / want;
      const to = (total * (slice + 1)) / want;
      /** @type {Candidate | null} */
      let best = null;
      for (const c of candidates[group]) {
        if (c.offset >= from && c.offset < to && isFree(c) && better(c, best)) best = c;
      }
      if (best) {
        take(best, group);
        got++;
      }
    }
    // Slices with nothing usable are made up from the best of what is left.
    while (got < want) {
      /** @type {Candidate | null} */
      let best = null;
      for (const c of candidates[group]) if (isFree(c) && better(c, best)) best = c;
      if (!best) break;
      take(best, group);
      got++;
    }
  }
  return picked.sort((a, b) => a.offset - b.offset);
}

/** FNV-1a hash of a string, as 8 hex digits: a stable, order-independent id for a passage. */
function hashText(/** @type {string} */ text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

// ---------------------------------------------------------------------------
// Building everything
// ---------------------------------------------------------------------------

/**
 * Reads every raw book and builds all the content in memory.
 * @param {string} sourceDir folder holding pg<number>.txt
 * @param {(book: string, kind: string, text: string) => void} [trace]
 */
export function buildAll(sourceDir, trace = () => {}) {
  /** @type {{ id: string, title: string, author: string, year: number, pages: string[] }[]} */
  const books = [];
  /** @type {{ id: string, text: string, source: string, author: string, length: string }[]} */
  const quotes = [];
  /** @type {{ id: string, pages: number[] }[]} */
  const flaggedPages = [];

  BOOK_SOURCES.forEach((source, bookIndex) => {
    const raw = readFileSync(path.join(sourceDir, `pg${source.gutenberg}.txt`), "utf8");
    const chapters = cleanBook(raw, source, (kind, text) => trace(source.id, kind, text));
    const { pages, pagesOfParagraph } = paginateDetailed(chapters.map((ch) => ch.map((p) => p.text)));
    for (const page of pages) {
      if (page.length < PAGE_MIN || page.length > PAGE_MAX) {
        throw new Error(`${source.id}: a page of ${page.length} characters could not be avoided`);
      }
      if (/gutenberg/i.test(page)) throw new Error(`${source.id}: source boilerplate left in the text`);
    }
    books.push({ id: source.id, title: source.title, author: source.author, year: source.year, pages });

    // A page with offensive language is kept out of the quotes entirely.
    const flagged = pages.map((page) => hasFlaggedLanguage(page));
    flaggedPages.push({ id: source.id, pages: flagged.flatMap((f, i) => (f ? [i] : [])) });
    const blocked = new Set();
    pagesOfParagraph.forEach(([first, last], paragraph) => {
      for (let page = first; page <= last; page++) if (flagged[page]) blocked.add(paragraph);
    });

    // 150 per group over the books: everyone gets the whole share, and the remainder goes
    // to a different run of books for each group so no book is favoured overall.
    /** @type {Record<string, number>} */
    const quota = {};
    const share = Math.floor(QUOTES_PER_GROUP / BOOK_SOURCES.length);
    const extra = QUOTES_PER_GROUP - share * BOOK_SOURCES.length;
    LENGTH_GROUPS.forEach((group, g) => {
      const shifted = (bookIndex - g * 3 + BOOK_SOURCES.length * 4) % BOOK_SOURCES.length;
      quota[group.name] = share + (shifted < extra ? 1 : 0);
    });

    const seen = new Set();
    for (const q of pickQuotes(chapters, blocked, quota)) {
      let id = `${source.id}-${hashText(q.text).slice(0, 6)}`;
      if (seen.has(id)) id = `${source.id}-${hashText(q.text)}`;
      if (seen.has(id)) throw new Error(`${source.id}: two quotes share the id ${id}`);
      seen.add(id);
      quotes.push({ id, text: q.text, source: source.title, author: source.author, length: q.length });
    }
  });

  return { books, quotes, flaggedPages };
}

/**
 * The source of src/content/books.ts.
 * @param {ReturnType<typeof buildAll>["books"]} books
 * @param {ReturnType<typeof buildAll>["flaggedPages"]} flaggedPages
 */
function booksModule(books, flaggedPages) {
  const flaggedRows = flaggedPages
    .filter((f) => f.pages.length > 0)
    .map((f) => `  ${JSON.stringify(f.id)}: [${f.pages.join(", ")}],`)
    .join("\n");
  const rows = books
    .map((b) => {
      const chars = b.pages.reduce((sum, page) => sum + page.length, 0);
      return `  { id: ${JSON.stringify(b.id)}, title: ${JSON.stringify(b.title)}, author: ${JSON.stringify(b.author)}, year: ${b.year}, pages: ${b.pages.length}, chars: ${chars} },`;
    })
    .join("\n");
  const ranges = LENGTH_GROUPS.map((g) => `  ${g.name}: { min: ${g.min}, max: ${g.max} },`).join("\n");
  return `// Generated by scripts/build-quotes.mjs from data-src/books. Do not edit by hand:
// change the script and run \`node scripts/build-quotes.mjs\`.

/**
 * Public-domain books for the book-typing mode, and the types of the quote file.
 *
 * Only metadata lives here. The text of a book is a separate file, fetched when the
 * learner opens it: \`fetch(bookPath(id))\` gives a \`Book\`. Quotes are in
 * \`quotes.json\` beside this file: \`import quotes from "@/content/quotes.json"\` and
 * treat it as \`Quote[]\`.
 *
 * All text is printable ASCII plus "\\n" (the Enter key, between paragraphs).
 */

/** What the site knows about a book without loading its text. */
export interface BookMeta {
  /** Also the file name: public/books/<id>.json. */
  id: string;
  title: string;
  author: string;
  /** Year the book was first published. */
  year: number;
  /** Number of pages in the book file. */
  pages: number;
  /** Characters to type in the whole book. */
  chars: number;
}

/** A book file, as stored in public/books/<id>.json. */
export interface Book {
  id: string;
  title: string;
  author: string;
  /** Year the book was first published. */
  year: number;
  /** 700 to 1300 characters each, ending at the end of a paragraph or sentence. */
  pages: string[];
}

/** Length groups of the quote test, shortest first. */
export type QuoteLength = ${LENGTH_GROUPS.map((g) => JSON.stringify(g.name)).join(" | ")};

/** One passage in quotes.json. */
export interface Quote {
  /** "<book id>-<hash of the text>": stays the same for as long as the text does. */
  id: string;
  /** Whole sentences; paragraphs are separated by "\\n". */
  text: string;
  /** Title of the book it comes from. */
  source: string;
  author: string;
  length: QuoteLength;
}

/** The length groups in order, for menus. */
export const QUOTE_LENGTHS: readonly QuoteLength[] = [${LENGTH_GROUPS.map((g) => JSON.stringify(g.name)).join(", ")}];

/** Character range of each length group; both ends are included. */
export const QUOTE_LENGTH_RANGES: Readonly<Record<QuoteLength, { min: number; max: number }>> = {
${ranges}
};

/** Shortest page of a book, in characters. */
export const PAGE_MIN_CHARS = ${PAGE_MIN};
/** Longest page of a book, in characters. */
export const PAGE_MAX_CHARS = ${PAGE_MAX};

/** Every book, in the order the library shows them. */
export const BOOKS: readonly BookMeta[] = [
${rows}
];

/**
 * Pages that contain offensive racial language, a slur or swearing, by book id, as
 * indexes into \`Book.pages\` (the first page is 0). These books are old and a few pages
 * have such words; the text is left as the author wrote it. No quote comes from these
 * pages, and the book mode can skip them or warn before showing them.
 */
export const FLAGGED_PAGES: Readonly<Record<string, readonly number[]>> = {
${flaggedRows}
};

/** The length group for a passage of \`chars\` characters, or null if it fits none. */
export function quoteLengthOf(chars: number): QuoteLength | null {
  for (const length of QUOTE_LENGTHS) {
    const { min, max } = QUOTE_LENGTH_RANGES[length];
    if (chars >= min && chars <= max) return length;
  }
  return null;
}

/** Site path of a book's text file, to fetch when the book is opened. */
export function bookPath(id: string): string {
  return \`/books/\${id}.json\`;
}

/** The metadata of the book with this id, if there is one. */
export function findBook(id: string): BookMeta | undefined {
  return BOOKS.find((book) => book.id === id);
}
`;
}

/** The source of src/content/credits/books.ts. */
function creditsModule() {
  const rows = BOOK_SOURCES.map(
    (b) => `  {
    what: "Book text and quotes",
    title: ${JSON.stringify(b.title)},
    by: ${JSON.stringify(b.author)},
    licence: "Public domain",
    url: "https://www.gutenberg.org/ebooks/${b.gutenberg}",
    changes: CHANGES,
  },`,
  ).join("\n");
  return `// Generated by scripts/build-quotes.mjs. Do not edit by hand.
import type { Credit } from "./types";

const CHANGES =
  "Text normalised for typing: front matter, notes, illustrations and chapter headings removed; " +
  "curly quotes, long dashes and accented letters replaced with keyboard characters.";

/** One credit for each public-domain book used for quotes and book typing. */
export const BOOK_CREDITS: Credit[] = [
${rows}
];
`;
}

function main() {
  const args = process.argv.slice(2);
  const debug = args.find((a) => a.startsWith("--debug="))?.slice(8);
  const sample = args.find((a) => a.startsWith("--sample="))?.slice(9);
  const sourceDir = path.join(ROOT, "data-src/books");

  const { books, quotes, flaggedPages } = buildAll(sourceDir, (book, kind, text) => {
    if (debug === book || debug === "all") console.log(`[${kind}] ${text.replace(/\n/g, " / ").slice(0, 160)}`);
  });

  if (debug) return;
  if (sample) {
    const group = quotes.filter((q) => q.length === sample);
    const step = Number(args.find((a) => a.startsWith("--step="))?.slice(7) ?? 5);
    const first = Number(args.find((a) => a.startsWith("--from="))?.slice(7) ?? 0);
    group.forEach((q, i) => {
      if (i % step === first % step) console.log(`--- ${q.id} (${q.text.length})\n${q.text}\n`);
    });
    return;
  }

  const booksDir = path.join(ROOT, "public/books");
  mkdirSync(booksDir, { recursive: true });
  const wanted = new Set(books.map((b) => `${b.id}.json`));
  for (const file of readdirSync(booksDir)) {
    if (file.endsWith(".json") && !wanted.has(file)) rmSync(path.join(booksDir, file));
  }
  for (const book of books) {
    writeFileSync(path.join(booksDir, `${book.id}.json`), `${JSON.stringify(book)}\n`);
  }
  writeFileSync(path.join(ROOT, "src/content/books.ts"), booksModule(books, flaggedPages));
  writeFileSync(
    path.join(ROOT, "src/content/quotes.json"),
    `[\n${quotes.map((q) => `  ${JSON.stringify(q)}`).join(",\n")}\n]\n`,
  );
  writeFileSync(path.join(ROOT, "src/content/credits/books.ts"), creditsModule());

  for (const book of books) {
    const chars = book.pages.reduce((sum, page) => sum + page.length, 0);
    const mine = quotes.filter((q) => q.id.startsWith(`${book.id}-`));
    const counts = LENGTH_GROUPS.map((g) => mine.filter((q) => q.length === g.name).length).join("/");
    const flagged = flaggedPages.find((f) => f.id === book.id)?.pages ?? [];
    console.log(
      `${book.id.padEnd(22)} ${String(book.pages.length).padStart(4)} pages ${String(chars).padStart(7)} chars  quotes ${counts}` +
        (flagged.length ? `  pages kept out of quotes: ${flagged.join(",")}` : ""),
    );
  }
  const totals = LENGTH_GROUPS.map((g) => `${g.name} ${quotes.filter((q) => q.length === g.name).length}`).join(", ");
  console.log(`${books.length} books, ${quotes.length} quotes (${totals})`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
