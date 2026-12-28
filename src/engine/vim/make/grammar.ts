/**
 * The language of Vim in plain words: actions, and what they can be done to. "Say it" reads it from the words to the
 * keys, "What does it do?" from the keys to the text.
 */
import type { Rng } from "@/engine/rng";
import { createVim } from "../index";
import { allMet, needsOf } from "../needs";
import { numberWord, play, signName, type Met, type Spot } from "./common";

/** How much text a command needs around it. */
export type Room = "line" | "lines" | "whole";

/** A move or a thing, found at a place where the words about it are true. */
export interface Aim {
  /** After the action: "iw", "t,". */
  keys: string;
  /** What an action is done to: "the word you are in". */
  what: string;
  /** Said after "Delete …." to tell it from what is nearly the same. */
  tail?: string;
  /** The same after "Copy ….", where nothing goes away. */
  copyTail?: string;
  /** For the list of parts: "the word you are in". */
  part: string;
  /** Moves and things that must do something else here, or the words would fit two commands. */
  apart: readonly string[];
  /** What somebody could take it for. */
  near: readonly string[];
}

export interface Target {
  /** As the engine names it: "iw", "f". */
  name: string;
  counted?: boolean;
  room: Room;
  actions: readonly string[];
  find(spot: Spot, rng: Rng): Aim | null;
}

export interface Action {
  keys: string;
  weight: number;
  say(what: string): string;
  part: string;
}

export const ACTIONS: readonly Action[] = [
  { keys: "d", weight: 5, say: (x) => `Delete ${x}.`, part: "delete" },
  { keys: "c", weight: 5, say: (x) => `Change ${x}.`, part: "delete and type" },
  { keys: "y", weight: 4, say: (x) => `Copy ${x}.`, part: "copy" },
  { keys: "gU", weight: 2, say: (x) => `Make ${x} all capitals.`, part: "make capitals" },
  { keys: "gu", weight: 1, say: (x) => `Make ${x} all small letters.`, part: "make small letters" },
  { keys: ">", weight: 2, say: (x) => `Move ${x} one step to the right.`, part: "move to the right" },
  { keys: "<", weight: 1, say: (x) => `Move ${x} one step to the left.`, part: "move to the left" },
];

const DCY = ["d", "c", "y"];
const DY = ["d", "y"];
const CASE = ["gU", "gu"];
const SHIFT = [">", "<"];

const isLetter = (ch: string | undefined): boolean => ch !== undefined && /[A-Za-z]/.test(ch);

/** The next word begins right after one blank, and is a word of letters: here w and "the next word" mean the same. */
const plainNext = (s: Spot): boolean => s.kind === 2 && s.row[s.word.to + 1] === " " && isLetter(s.row[s.word.to + 2]);

/** Signs and letters in a line that f and t can aim at, the first of each behind the cursor. */
function signAhead(s: Spot, rng: Rng, least: number): string | null {
  const rest = s.row.slice(s.col + 1);
  const good = [...new Set(rest)].filter((ch) => signName(ch) !== null && rest.indexOf(ch) >= least);
  const signs = good.filter((ch) => !/[a-z]/.test(ch));
  return good.length === 0 ? null : signs.length > 0 && rng.next() < 0.85 ? rng.pick(signs) : rng.pick(good);
}
function signBehind(s: Spot, rng: Rng, least: number): string | null {
  const rest = s.row.slice(0, s.col);
  const good = [...new Set(rest)].filter((ch) => signName(ch) !== null && rest.length - 1 - rest.lastIndexOf(ch) >= least);
  const signs = good.filter((ch) => !/[a-z]/.test(ch));
  return good.length === 0 ? null : signs.length > 0 && rng.next() < 0.85 ? rng.pick(signs) : rng.pick(good);
}
/** "the comma", or "the next comma" where there is more than one ahead. */
const theSign = (ch: string, text: string, which: string): string => `the ${text.split(ch).length > 2 ? `${which} ` : ""}${signName(ch)}`;

/**
 * A word further on that a search for it finds first, and that is said nowhere before it. Never the first of a line:
 * an action up to there stops at the end of the line before.
 */
export function wordAhead(s: Spot, rng: Rng): string | null {
  const rest = [s.row.slice(s.col + 1), ...s.lines.slice(s.line + 1)].join("\n");
  const words = Array.from(rest.matchAll(/(?<![A-Za-z])[A-Za-z]{4,9}(?![A-Za-z])/g)).filter((m) => m.index > 8 && rest[m.index - 1] !== "\n" && rest.indexOf(m[0]) === m.index);
  return words.length === 0 ? null : rng.pick(words.slice(0, 8))[0];
}

/** Whether a thing is there at all, and the cursor is in it or on one of its ends. Other editors find no pair from outside. */
export function isInside(s: Spot, thing: string): boolean {
  const state = createVim({ lines: s.lines, cursor: s });
  const all = play(state, `da${thing}`);
  if (!all.fine) return false;
  const { line, col } = all.state.cursor;
  return line < s.line || (line === s.line && col <= s.col);
}
/** The text that an action would take, or null. */
export function takes(s: Spot, keys: string): string | null {
  const { state, fine } = play(createVim({ lines: s.lines, cursor: s }), `y${keys}`);
  return fine ? (state.registers['"']?.text ?? "") : null;
}

const QUOTES: Readonly<Record<string, string>> = { '"': "quotes", "'": "single quotes", "`": "backticks" };
function inQuotes(s: Spot, quote: string): boolean {
  if (s.row.includes('"""') || s.ch === quote) return false;
  const at = Array.from(s.row.matchAll(new RegExp(quote, "g")), (m) => m.index);
  const before = at.filter((i) => i < s.col).length;
  // An apostrophe is no quote.
  if (at.length % 2 === 1 || before % 2 === 0 || at.some((i) => isLetter(s.row[i - 1]) && isLetter(s.row[i + 1]))) return false;
  return at[before] - at[before - 1] > 3;
}

const PAIRS: Readonly<Record<string, string>> = { "(": "round brackets", "[": "square brackets", "<": "angle brackets", "{": "braces" };

const target = (name: string, room: Room, actions: readonly string[], find: Target["find"], counted = false): Target => ({ name, room, actions, find, ...(counted ? { counted } : {}) });

/** The block of lines around a place: its first and its last line. */
function blockOf(s: Spot): { from: number; to: number } {
  let from = s.line;
  let to = s.line;
  while (from > 0 && s.lines[from - 1] !== "") from--;
  while (to + 1 < s.lines.length && s.lines[to + 1] !== "") to++;
  return { from, to };
}

const SPACES_STAY = " The spaces stay.";

export const TARGETS: readonly Target[] = [
  // ---------------------------------------------------------------- moves
  target("w", "line", DY, (s) =>
    plainNext(s) ? { keys: "w", what: "from here to the next word", part: "to the start of the next word", apart: ["e"], near: ["e", "aw", "b", "2w", "$", "iw"] } : null,
  ),
  target("e", "line", DCY, (s) =>
    s.kind === 2 && s.col < s.word.to - 1 && plainNext(s)
      ? { keys: "e", what: "from here to the end of this word", part: "to the end of this word", apart: ["w"], near: ["w", "iw", "b", "$", "aw"] }
      : null,
  ),
  target("b", "line", DCY, (s) =>
    s.kind === 2 && s.col >= s.word.from + 2 && s.big.from === s.word.from
      ? { keys: "b", what: "from here back to the start of this word", part: "back to the start of this word", apart: ["iw"], near: ["iw", "w", "e", "0", "aw"] }
      : null,
  ),
  target("W", "line", DY, (s) =>
    s.kind !== 0 && s.word.to < s.big.to && s.row[s.big.to + 1] === " "
      ? { keys: "W", what: "from here to the next big word", part: "to the next big word, over signs and all", apart: ["w", "E"], near: ["w", "E", "e", "$", "iw"] }
      : null,
  ),
  target("E", "line", DCY, (s) =>
    s.kind !== 0 && s.word.to < s.big.to && s.row[s.big.to + 1] === " "
      ? { keys: "E", what: "from here to the end of this big word", part: "to the end of this big word, signs and all", apart: ["e", "W"], near: ["e", "W", "w", "iw", "$"] }
      : null,
  ),
  target("B", "line", DCY, (s) =>
    s.kind !== 0 && s.big.from < s.word.from && s.col > s.big.from + 2
      ? { keys: "B", what: "from here back to the start of this big word", part: "back to the start of this big word", apart: ["b"], near: ["b", "iw", "iW", "0", "W"] }
      : null,
  ),
  target("0", "line", DCY, (s) =>
    s.col >= s.indent + 4 ? { keys: "0", what: "from here back to the start of the line", part: "back to the start of the line", apart: ["b"], near: ["b", "$", "^", "iw", "line"] } : null,
  ),
  target("^", "line", DCY, (s) =>
    s.indent > 0 && s.col >= s.indent + 4
      ? { keys: "^", what: "from here back to the first letter of the line", part: "back to the first letter of the line", apart: ["0", "b"], near: ["0", "b", "$", "iw"] }
      : null,
  ),
  target("$", "line", DCY, (s) =>
    s.kind !== 0 && s.row.length - s.col >= 5 && s.big.to < s.row.length - 1
      ? { keys: "$", what: "from here to the end of the line", part: "to the end of the line", apart: ["E"], near: ["w", "0", "e", "line", "aw"] }
      : null,
  ),
  target("}", "whole", DCY, (s) => {
    const { to } = blockOf(s);
    if (to + 1 >= s.lines.length || s.col === 0) return null;
    return { keys: "}", what: "from here to the next empty line", part: "to the next empty line", apart: ["$"], near: ["$", "{", "ip", "ap"] };
  }),
  target("{", "whole", DCY, (s) => {
    const { from } = blockOf(s);
    return from === 0 || s.col === 0 ? null : { keys: "{", what: "from here back to the empty line above", part: "back to the empty line above", apart: ["0"], near: ["0", "}", "ip", "ap"] };
  }),
  target("j", "lines", DY, (s) => (s.line + 1 < s.lines.length ? { keys: "j", what: "this line and the one below", part: "this line and the one below", apart: ["line"], near: ["line", "k", "2j", "$"] } : null)),
  target("k", "lines", DY, (s) => (s.line > 0 ? { keys: "k", what: "this line and the one above", part: "this line and the one above", apart: ["line"], near: ["line", "j", "0", "2k"] } : null)),
  target("G", "lines", DY, (s) =>
    s.line > 0 && s.line + 1 < s.lines.length ? { keys: "G", what: "this line and all lines below it", part: "to the last line, whole lines", apart: ["line"], near: ["gg", "line", "k", "$"] } : null,
  ),
  target("gg", "lines", DY, (s) =>
    s.line > 0 && s.line + 1 < s.lines.length ? { keys: "gg", what: "this line and all lines above it", part: "to the first line, whole lines", apart: ["line"], near: ["G", "line", "j", "0"] } : null,
  ),

  // ---------------------------------------------------------------- aimed
  target("t", "line", DCY, (s, rng) => {
    const ch = signAhead(s, rng, 3);
    if (ch === null || s.kind === 0) return null;
    const it = theSign(ch, s.row.slice(s.col + 1), "next");
    return { keys: `t${ch}`, what: `from here up to ${it}`, tail: ` The ${signName(ch)} stays.`, copyTail: ` Leave the ${signName(ch)} out.`, part: `up to ${it}, which stays`, apart: [`f${ch}`], near: [`f${ch}`, "w", "$", "iw"] };
  }),
  target("f", "line", DCY, (s, rng) => {
    const ch = signAhead(s, rng, 3);
    if (ch === null || s.kind === 0) return null;
    const it = theSign(ch, s.row.slice(s.col + 1), "next");
    return { keys: `f${ch}`, what: `from here to ${it}, and the ${signName(ch)} too`, part: `to ${it}, and it goes too`, apart: [`t${ch}`], near: [`t${ch}`, "w", "$", "iw"] };
  }),
  target("T", "line", DCY, (s, rng) => {
    const ch = signBehind(s, rng, 3);
    if (ch === null) return null;
    const it = theSign(ch, s.row.slice(0, s.col), "last");
    return { keys: `T${ch}`, what: `from here back to ${it}`, tail: ` The ${signName(ch)} stays.`, copyTail: ` Leave the ${signName(ch)} out.`, part: `back to ${it}, which stays`, apart: [`F${ch}`], near: [`F${ch}`, "b", "0", "iw"] };
  }),
  target("F", "line", DCY, (s, rng) => {
    const ch = signBehind(s, rng, 3);
    if (ch === null) return null;
    const it = theSign(ch, s.row.slice(0, s.col), "last");
    return { keys: `F${ch}`, what: `from here back to ${it}, and the ${signName(ch)} too`, part: `back to ${it}, and it goes too`, apart: [`T${ch}`], near: [`T${ch}`, "b", "0", "iw"] };
  }),
  target("%", "line", DCY, (s) =>
    "([{)]}".includes(s.ch) && s.ch !== "" && (takes(s, "%") ?? "").length > 3
      ? { keys: "%", what: "from this bracket to the other one of its pair", part: "to the other bracket of the pair", apart: ["w"], near: ["w", "W", "$", "e"] }
      : null,
  ),
  target("/", "lines", DCY, (s, rng) => {
    const word = s.kind === 0 ? null : wordAhead(s, rng);
    return word === null ? null : { keys: `/${word}<CR>`, what: `from here up to the word "${word}"`, part: `up to the next "${word}"`, apart: ["w"], near: ["w", "$", "aw", "e"] };
  }),

  // ---------------------------------------------------------------- things
  target("iw", "line", [...DCY, ...CASE], (s) =>
    midWord(s) ? { keys: "iw", what: "the word you are in", tail: SPACES_STAY, part: "the word you are in", apart: ["aw", "e", "b"], near: ["aw", "w", "e", "b", "iW", "$"] } : null,
  ),
  target("aw", "line", DY, (s) =>
    midWord(s) && s.row[s.word.to + 1] === " "
      ? { keys: "aw", what: "the word you are in, with the space beside it", part: "the word you are in and the space beside it", apart: ["iw", "w"], near: ["iw", "w", "e", "b", "2w"] }
      : null,
  ),
  target("iW", "line", DCY, (s) =>
    midBig(s) ? { keys: "iW", what: "the big word you are in", tail: SPACES_STAY, part: "the big word you are in", apart: ["iw", "aW", "E", "B"], near: ["iw", "aW", "W", "aw", "B"] } : null,
  ),
  target("aW", "line", DY, (s) =>
    midBig(s) && s.row[s.big.to + 1] === " "
      ? { keys: "aW", what: "the big word you are in, with the space beside it", part: "the big word you are in and the space beside it", apart: ["iW", "aw", "W"], near: ["iW", "aw", "W", "iw"] }
      : null,
  ),
  ...Object.entries(QUOTES).flatMap(([q, name]) => [
    target(`i${q}`, "line", [...DCY, "gU"], (s) =>
      inQuotes(s, q) ? { keys: `i${q}`, what: `the text inside the ${name}`, part: `the text inside the ${name}`, apart: [`a${q}`, "iw"], near: [`a${q}`, "iw", `t${q}`, "aw", "$"] } : null,
    ),
    target(`a${q}`, "line", DY, (s) => {
      if (!inQuotes(s, q)) return null;
      const what = `the ${name} and all that is in them${/^ | $/.test(takes(s, `a${q}`) ?? "") ? ", with the space beside them" : ""}`;
      return { keys: `a${q}`, what, part: what, apart: [`i${q}`], near: [`i${q}`, "aw", `t${q}`, "iw", "$"] };
    }),
  ]),
  ...Object.entries(PAIRS).flatMap(([p, name]) => {
    const room = p === "{" ? "whole" : "line";
    return [
      target(`i${p}`, room, p === "{" ? [...DCY, ">"] : DCY, (s) =>
        isInside(s, p) && (takes(s, `i${p}`) ?? "").length > 2
          ? { keys: `i${p}`, what: `everything inside the ${name}`, part: `everything inside the ${name}`, apart: [`a${p}`, "iw", "iW"], near: [`a${p}`, "iw", "$", "iW", "line"] }
          : null,
      ),
      target(`a${p}`, room, DY, (s) =>
        isInside(s, p) ? { keys: `a${p}`, what: `the ${name} and all that is in them`, part: `the ${name} and all that is in them`, apart: [`i${p}`], near: [`i${p}`, "aw", "$", "iw", "line"] } : null,
      ),
    ];
  }),
  target(
    "i(",
    "line",
    DCY,
    (s) => {
      const outer = takes(s, "2i(");
      return outer !== null && outer !== takes(s, "i(") && play(createVim({ lines: s.lines, cursor: s }), "d2a(").state.cursor.col <= s.col
        ? { keys: "2i(", what: "everything inside the outer round brackets", part: "everything inside the second pair out", apart: ["i(", "2a("], near: ["i(", "a(", "2a(", "iw"] }
        : null;
    },
    true,
  ),
  target("it", "line", DCY, (s) =>
    isInside(s, "t") && (takes(s, "it") ?? "").length > 2 ? { keys: "it", what: "the text between the tags", part: "the text between the tags", apart: ["at", "iw"], near: ["at", "iw", "aw", "$"] } : null,
  ),
  target("at", "line", DY, (s) => (isInside(s, "t") ? { keys: "at", what: "the tags and all that is between them", part: "the tags and all that is between them", apart: ["it"], near: ["it", "iw", "$", "aw"] } : null)),
  target("ip", "whole", [...DCY, ...SHIFT], (s) => {
    const { from, to } = blockOf(s);
    // Without an empty line somewhere, it is not a block but the whole text.
    return to === from || !s.lines.includes("") ? null : { keys: "ip", what: "this block of lines", tail: " The empty lines stay.", part: "this block of lines", apart: ["ap", "line"], near: ["ap", "line", "}", "j"] };
  }),
  target("ap", "whole", DY, (s) => {
    const { from, to } = blockOf(s);
    return to === from || to + 1 >= s.lines.length ? null : { keys: "ap", what: "this block of lines and the empty line after it", part: "this block of lines and the empty line after it", apart: ["ip", "}"], near: ["ip", "line", "}", "j"] };
  }),
  target("is", "line", DCY, (s) =>
    wholeSentence(s) ? { keys: "is", what: "the sentence you are in", tail: SPACES_STAY, part: "the sentence you are in", apart: ["as", "$", "line"], near: ["as", "$", "iw", "0"] } : null,
  ),
  target("as", "line", DY, (s) =>
    wholeSentence(s) && (takes(s, "as") ?? "").endsWith(" ")
      ? { keys: "as", what: "the sentence you are in, with the space after it", part: "the sentence you are in and the space after it", apart: ["is"], near: ["is", "$", "aw", "0"] }
      : null,
  ),

  // ---------------------------------------------------------------- whole lines, and numbers
  target("line", "lines", [...DCY, ...CASE, ...SHIFT], () => ({ keys: "line", what: "this line", part: "the whole line", apart: ["$"], near: ["$", "j", "0", "iw", "k"] })),
  target(
    "line",
    "whole",
    [...DY, ...SHIFT],
    (s, rng) => {
      const n = 2 + rng.int(4);
      return s.line + n > s.lines.length || s.lines.slice(s.line, s.line + n).includes("")
        ? null
        : { keys: `${n}line`, what: `${numberWord(n)} lines, from this one down`, part: `${numberWord(n)} lines`, apart: ["line", `${n + 1}line`], near: ["line", `${n + 1}line`, n > 2 ? `${n - 1}line` : "k", "ip"] };
    },
    true,
  ),
  target(
    "w",
    "line",
    DCY,
    (s, rng) => {
      const n = 2 + rng.int(2);
      // Only where words are words: no signs on the way.
      if (s.col !== s.word.from || s.kind !== 2 || !new RegExp(`^(?:[A-Za-z]+ ){${n}}[A-Za-z]`).test(s.row.slice(s.col))) return null;
      return { keys: `${n}w`, what: `${numberWord(n)} words, from here on`, part: `${numberWord(n)} words on`, apart: ["w", `${n + 1}w`], near: ["w", `${n + 1}w`, `${n}e`, "$"] };
    },
    true,
  ),
];

function midWord(s: Spot): boolean {
  return s.kind === 2 && s.col > s.word.from && s.col < s.word.to;
}
function midBig(s: Spot): boolean {
  return s.kind !== 0 && s.col > s.big.from && s.col < s.big.to && (s.word.from > s.big.from || s.word.to < s.big.to);
}
function wholeSentence(s: Spot): boolean {
  const text = takes(s, "is");
  if (text === null || s.kind === 0) return false;
  return /^[A-Z][^.!?\n]{6,}[.!?]$/.test(text) && s.row.includes(text) && s.row.trim() !== text;
}

/** The keys of an action on a move or a thing. "line" stands for the doubled key, and D and C are how one says d$ and c$. */
export function sentenceKeys(action: string, aim: string): string {
  if (aim === "$" && (action === "d" || action === "c")) return action.toUpperCase();
  const [, count, name] = /^(\d*)([\s\S]*)$/.exec(aim) as RegExpExecArray;
  if (name === "line") return action.length === 2 ? `${count}${action}${action[1]}` : `${count}${action}${action}`;
  // Over a word c goes only to its end, as ce does, and cw is what everybody presses.
  if (action === "c" && name === "e") return `${action}${count}w`;
  return action + aim;
}

/** What somebody must have met for an action on a target. */
function sentenceNeeds(action: string, { name, counted }: Pick<Target, "name" | "counted">): string[] | null {
  if (name === "$" && (action === "d" || action === "c")) return [action === "d" ? "delete-to-end" : "change-to-end"];
  return needsOf({ operator: action, name: action === "c" && name === "e" ? "w" : name, counted });
}

export interface Sentence {
  action: Action;
  target: Target;
  skills: readonly string[];
}

/** Every pair of an action and a move or thing that the learner has met both parts of. */
export function sentencesFor(met: Met): Sentence[] {
  return ACTIONS.flatMap((action) =>
    TARGETS.flatMap((target) => {
      const skills = target.actions.includes(action.keys) ? sentenceNeeds(action.keys, target) : null;
      return allMet(skills, met) ? [{ action, target, skills: skills as string[] }] : [];
    }),
  );
}

export function sentenceSay(action: Action, aim: Aim): string {
  const span = aim.what.startsWith("from ") && !"dcy".includes(action.keys);
  const tail = "dc".includes(action.keys) ? (aim.tail ?? "") : action.keys === "y" ? (aim.copyTail ?? "") : "";
  // "Move three lines one step to the right, from this one down."
  const [what, from] = "<>".includes(action.keys) ? aim.what.split(", from ") : [aim.what];
  const said = action.say(`${span ? "the text " : ""}${what}`) + tail;
  return from ? said.replace(/\.$/, `, from ${from}.`) : said;
}
