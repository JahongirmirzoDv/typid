/** Characters, words and columns: everything the practice Vim asks about one line of text. */
import type { Pos } from "./types";

const PAIR = /[\ud800-\udfff]/;

/** The characters of a line, to be read by index. A plain line is its own list. */
export function chars(line: string): ArrayLike<string> {
  return PAIR.test(line) ? [...line] : line;
}

export function len(line: string): number {
  return chars(line).length;
}

/** The character at a column, or "" past the end. */
export function charAt(line: string, col: number): string {
  return chars(line)[col] ?? "";
}

export function slice(line: string, from: number, to = Infinity): string {
  if (!PAIR.test(line)) return line.slice(from, to);
  return [...line].slice(from, to).join("");
}

/** The column of a place counted in UTF-16 units, and the other way round. */
export function colOf(line: string, unit: number): number {
  return PAIR.test(line) ? [...line.slice(0, unit)].length : unit;
}
export function unitOf(line: string, col: number): number {
  return PAIR.test(line) ? slice(line, 0, col).length : col;
}

export const isBlank = (ch: string): boolean => ch === " " || ch === "\t";

/** How many blanks a line starts with. */
export function indentLen(line: string): number {
  let n = 0;
  while (n < line.length && isBlank(line[n])) n += 1;
  return n;
}

export const isEmptyOrBlank = (line: string): boolean => indentLen(line) === line.length;

/** Marks of many kinds that words do not hold, by code point: [first, last, class]. 0 is a space, 1 a mark. */
const CLASSES: readonly (readonly [number, number, number])[] = [
  [0x37e, 0x37e, 1], [0x387, 0x387, 1], [0x55a, 0x55f, 1], [0x589, 0x589, 1], [0x5be, 0x5be, 1], [0x5c0, 0x5c0, 1],
  [0x5c3, 0x5c3, 1], [0x5f3, 0x5f4, 1], [0x60c, 0x60c, 1], [0x61b, 0x61b, 1], [0x61f, 0x61f, 1], [0x66a, 0x66d, 1],
  [0x6d4, 0x6d4, 1], [0x964, 0x965, 1], [0xe4f, 0xe4f, 1], [0x1680, 0x1680, 0], [0x2000, 0x200b, 0], [0x200c, 0x2027, 1],
  [0x2028, 0x2029, 0], [0x202a, 0x202e, 1], [0x202f, 0x202f, 0], [0x2030, 0x205e, 1], [0x205f, 0x205f, 0],
  [0x2060, 0x206f, 1], [0x2070, 0x207f, 0x2070], [0x2080, 0x2094, 0x2080], [0x20a0, 0x27ff, 1], [0x2800, 0x28ff, 0x2800],
  [0x2900, 0x2998, 1], [0x29d8, 0x29db, 1], [0x29fc, 0x29fd, 1], [0x2e00, 0x2e7f, 1], [0x3000, 0x3000, 0],
  [0x3001, 0x3020, 1], [0x3030, 0x3030, 1], [0x303d, 0x303d, 1], [0x3040, 0x309f, 0x3040], [0x30a0, 0x30ff, 0x30a0],
  [0x3300, 0x9fff, 0x4e00], [0xac00, 0xd7a3, 0xac00], [0xf900, 0xfaff, 0x4e00], [0xfd3e, 0xfd3f, 1], [0xfe30, 0xfe6b, 1],
  [0xff00, 0xff0f, 1], [0xff1a, 0xff20, 1], [0xff3b, 0xff40, 1], [0xff5b, 0xff65, 1], [0x1d000, 0x1d24f, 1],
  [0x1d400, 0x1d7ff, 1], [0x1f000, 0x1f2ff, 1], [0x1f300, 0x1f9ff, 1], [0x20000, 0x2fa1f, 0x4e00],
];

const EMOJI = /\p{Extended_Pictographic}|\p{Emoji_Presentation}/u;

/** 0 for a blank or nothing, 1 for a mark, 2 for a letter of a word, more for scripts that Vim keeps apart. */
export function charClass(ch: string): number {
  if (ch === "" || ch === " " || ch === "\t" || ch === "\u00a0") return 0;
  const code = ch.codePointAt(0) as number;
  if (code < 0x80) return /\w/.test(ch) ? 2 : 1;
  if (code < 0x100) return (code >= 0xc0 || code === 0xb5) ? 2 : 1;
  if (code >= 0x203c && EMOJI.test(ch)) return 3;
  for (const [first, last, cls] of CLASSES) {
    if (code < first) return 2;
    if (code <= last) return cls;
  }
  return 2;
}

/** Letters, digits, "_" and their relatives beyond ASCII: what `\<` `\>` and `*` go by. */
export const isWordChar = (ch: string): boolean => charClass(ch) > 1;

/** Cells a character takes on the screen, which columns are counted in for moves up and down and for blocks. */
export function cells(ch: string, at: number): number {
  if (ch === "\t") return 8 - (at % 8);
  const code = ch.codePointAt(0) as number;
  if (code < 0x20 || code === 0x7f) return 2;
  if (code < 0x1100) return code >= 0x80 && code < 0xa0 ? 4 : 1;
  const wide =
    code <= 0x115f || (code >= 0x2e80 && code <= 0xa4cf && code !== 0x303f) || (code >= 0xac00 && code <= 0xd7a3) ||
    (code >= 0xf900 && code <= 0xfaff) || (code >= 0xfe30 && code <= 0xfe6f) || (code >= 0xff00 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6) || (code >= 0x20000 && code <= 0x3fffd) || (code >= 0x231a && /\p{Emoji_Presentation}/u.test(ch));
  return wide ? 2 : 1;
}

const PLAIN = /^[\x20-\x7e\u00a1-\u02ff]*$/;

/** The first and the last cell of the character at a column. Past the end: the cell after the line. */
export function cellsAt(line: string, col: number): { start: number; end: number } {
  if (PLAIN.test(line)) {
    const at = Math.min(col, line.length);
    return { start: at, end: at };
  }
  const c = chars(line);
  let start = 0;
  for (let i = 0; i < col && i < c.length; i++) start += cells(c[i], start);
  return { start, end: col < c.length ? start + cells(c[col], start) - 1 : start };
}

/** The cells of a whole line. */
export function width(line: string): number {
  return cellsAt(line, Infinity).start;
}

/** The cell the cursor stands on: the last one of a tab, the first of any other character. */
export function cursorCell(line: string, col: number, inserting = false): number {
  const { start, end } = cellsAt(line, col);
  return !inserting && charAt(line, col) === "\t" ? end : start;
}

/** The column of the character that covers a cell; the length of the line when it is shorter. */
export function colAtCell(line: string, cell: number): number {
  if (PLAIN.test(line)) return Math.min(cell, line.length);
  const c = chars(line);
  let at = 0;
  for (let i = 0; i < c.length; i++) {
    at += cells(c[i], at);
    if (at > cell) return i;
  }
  return c.length;
}

/** Blanks that fill this many cells. The course writes spaces, never tabs. */
export const spaces = (n: number): string => " ".repeat(Math.max(0, n));

export const samePos = (a: Pos, b: Pos): boolean => a.line === b.line && a.col === b.col;
/** True when `a` stands before `b` in the text. */
export const before = (a: Pos, b: Pos): boolean => a.line < b.line || (a.line === b.line && a.col < b.col);

/** Swaps, raises or lowers the letters of a text the way Vim does: one character stays one character. */
export function changeCase(text: string, how: "gu" | "gU" | "g~"): string {
  let out = "";
  for (const ch of text) {
    const up = ch.toUpperCase();
    const low = ch.toLowerCase();
    const one = (s: string) => ([...s].length === 1 ? s : ch);
    if (how === "gU") out += ch === "ß" ? "ẞ" : one(up);
    else if (how === "gu") out += one(low);
    else out += ch === "ß" ? "ẞ" : low !== ch ? one(low) : one(up);
  }
  return out;
}
