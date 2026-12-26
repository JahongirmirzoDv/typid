/**
 * Turning ordinary text into things a session can show: cleaning it down to
 * characters a keyboard can type, and cutting it into tokens.
 */
import type { Separator, Token, WordSource } from "../types";

/** How many spaces a tab is worth, in cleaned text and in code indentation. */
const TAB_WIDTH = 2;

/** Characters with a typeable stand-in that Unicode decomposition does not give. */
const REPLACEMENTS: Readonly<Record<string, string>> = {
  // Single quotes, apostrophes and primes.
  "\u2018": "'",
  "\u2019": "'",
  "\u201A": "'",
  "\u201B": "'",
  "\u2032": "'",
  "\u02BC": "'",
  "\u2039": "'",
  "\u203A": "'",
  // Double quotes.
  "\u201C": '"',
  "\u201D": '"',
  "\u201E": '"',
  "\u201F": '"',
  "\u2033": '"',
  "\u00AB": '"',
  "\u00BB": '"',
  // Hyphens and dashes of every length, and the minus sign.
  "\u2010": "-",
  "\u2011": "-",
  "\u2012": "-",
  "\u2013": "-",
  "\u2014": "-",
  "\u2015": "-",
  "\u2212": "-",
  "\u2026": "...",
  // Spaces that are not the space bar's.
  "\u00A0": " ",
  "\u2000": " ",
  "\u2001": " ",
  "\u2002": " ",
  "\u2003": " ",
  "\u2004": " ",
  "\u2005": " ",
  "\u2006": " ",
  "\u2007": " ",
  "\u2008": " ",
  "\u2009": " ",
  "\u200A": " ",
  "\u202F": " ",
  "\u205F": " ",
  "\u3000": " ",
  "\t": " ".repeat(TAB_WIDTH),
  // Letters that are not a base letter plus an accent.
  "\u00DF": "ss",
  "\u00E6": "ae",
  "\u00C6": "AE",
  "\u0153": "oe",
  "\u0152": "OE",
  "\u00F8": "o",
  "\u00D8": "O",
  "\u0111": "d",
  "\u0110": "D",
  "\u0142": "l",
  "\u0141": "L",
  "\u00FE": "th",
  "\u00DE": "Th",
  "\u00F0": "d",
  "\u00D0": "D",
  "\u0131": "i",
};

/**
 * Rewrites text so it can be typed on a plain keyboard: curly quotes become
 * straight, long dashes become "-", the ellipsis character becomes "...",
 * non-breaking spaces become spaces, a tab becomes two spaces, accented letters
 * lose their accents, and every line break becomes "\n". Any character still
 * outside printable ASCII and newline is removed.
 */
export function normalizeTypeable(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[^\x20-\x7E\n]/g, (ch) => REPLACEMENTS[ch] ?? ch)
    // Splitting a letter from its accent leaves the accent to be removed with the rest.
    .normalize("NFD")
    .replace(/[^\x20-\x7E\n]/g, "");
}

/** The width in spaces of the whitespace that starts a line. */
function indentOf(line: string): number {
  let width = 0;
  for (const ch of line) {
    if (ch === "\t") width += TAB_WIDTH;
    else if (/\s/.test(ch)) width += 1;
    else break;
  }
  return width;
}

/**
 * Cuts text into tokens for a session. Words are whatever sits between
 * whitespace, and the last token always has an empty separator.
 *
 * - By default every run of whitespace, line breaks included, is one space.
 * - `keepNewlines`: the last word of a line is followed by Enter ("\n"); blank
 *   lines are skipped.
 * - `indent` (for code): lines are kept as with `keepNewlines`, and a line's
 *   leading whitespace becomes the `indent` of its first token, which is shown
 *   but not typed. A tab counts as two spaces.
 */
export function tokenize(text: string, opts: { keepNewlines?: boolean; indent?: boolean } = {}): Token[] {
  const byLine = opts.keepNewlines === true || opts.indent === true;
  const lines = byLine ? text.split(/\r\n?|\n/) : [text];
  const out: Token[] = [];

  for (const line of lines) {
    const words = line.split(/\s+/).filter((w) => w.length > 0);
    words.forEach((word, i) => {
      const sep: Separator = byLine && i === words.length - 1 ? "\n" : " ";
      const token: Token = { text: word, sep };
      if (opts.indent && i === 0) {
        const width = indentOf(line);
        if (width > 0) token.indent = width;
      }
      out.push(token);
    });
  }

  if (out.length > 0) out[out.length - 1].sep = "";
  return out;
}

/**
 * Keeps only the words of `text` whose every character is in `allowed`, for
 * building practice text from sentences while only some keys are known.
 * Punctuation counts: "sad," is dropped unless "," is allowed. With
 * `lowercase` the text is lower-cased first, so "Dad" survives as "dad".
 * Words come back joined by single spaces; line breaks are kept and lines left
 * with no words are dropped.
 */
export function restrictTo(text: string, allowed: ReadonlySet<string>, opts: { lowercase?: boolean } = {}): string {
  const source = opts.lowercase ? text.toLowerCase() : text;
  const fits = (word: string): boolean => {
    for (const ch of word) if (!allowed.has(ch)) return false;
    return true;
  };
  return source
    .split(/\r\n?|\n/)
    .map((line) =>
      line
        .split(/\s+/)
        .filter((w) => w.length > 0 && fits(w))
        .join(" "),
    )
    .filter((line) => line.length > 0)
    .join("\n");
}

/**
 * A word source that hands out the given tokens once, in order, and is then
 * exhausted. Use it to give a fixed text to code that expects a stream.
 */
export function fixedSource(tokens: readonly Token[]): WordSource {
  let at = 0;
  return {
    next(count: number): Token[] {
      const out = tokens.slice(at, at + Math.max(0, count)).map((t) => ({ ...t }));
      at += out.length;
      return out;
    },
  };
}
