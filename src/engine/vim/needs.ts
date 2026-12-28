/** Which commands of the course somebody must have met to press a command of the engine. */
import type { VimKey } from "./types";

/** The parts of a command, as `CommandEvent` names them. */
export interface Parts {
  operator?: string | null;
  name: string;
  counted?: boolean;
}

const MOVES: Readonly<Record<string, string>> = {
  h: "hjkl", j: "hjkl", k: "hjkl", l: "hjkl", w: "word-forward", b: "word-back", e: "word-end", W: "big-words", B: "big-words", E: "big-words", ge: "word-end-back",
  "0": "line-start", "^": "line-text", $: "line-end", gg: "file-ends", G: "file-ends", "{": "paragraph-move", "}": "paragraph-move",
  f: "find", t: "till", F: "find-back", T: "find-back", ";": "find-repeat", ",": "find-repeat", "%": "match-pair",
  "/": "search", "?": "search-back", n: "search-next", N: "search-next", "*": "star", "#": "star",
  H: "screen-lines", M: "screen-lines", L: "screen-lines", "<C-d>": "half-page", "<C-u>": "half-page", "<C-f>": "full-page", "<C-b>": "full-page",
};

const THINGS: Readonly<Record<string, string>> = {
  iw: "inner-word", aw: "a-word", iW: "inner-big-word", aW: "inner-big-word", 'i"': "inner-quotes", "i'": "inner-quotes", "i`": "inner-quotes", 'a"': "a-quotes", "a'": "a-quotes", "a`": "a-quotes",
  "i(": "inner-parens", "a(": "a-parens", "i[": "square-angle", "a[": "square-angle", "i<": "square-angle", "a<": "square-angle", "i{": "inner-braces", "a{": "a-braces",
  ip: "paragraph-object", ap: "paragraph-object", is: "sentence-object", as: "sentence-object", it: "tag-object", at: "tag-object",
};

const ALONE: Readonly<Record<string, string>> = {
  i: "insert", a: "append", I: "insert-line", A: "append-line", o: "open-below", O: "open-above", x: "delete-char", r: "replace-char", s: "substitute-char", R: "replace-mode",
  D: "delete-to-end", C: "change-to-end", J: "join", p: "paste", P: "paste-before", u: "undo", "<C-r>": "redo", ".": "dot", "~": "toggle-case", "<C-a>": "count-up", "<C-x>": "count-up",
};

const LINE_MOVES = new Set(["j", "k", "G", "gg"]);
/** Moves for which an action has a skill of its own, beside the one for moves in general. */
const AIMED: Readonly<Record<string, string>> = {
  f: "operate-find", t: "operate-find", F: "operate-find", T: "operate-find", "%": "operate-pair", "/": "operate-search", "?": "operate-search", n: "operate-search", N: "operate-search",
};
const ACTIONS: Readonly<Record<string, string>> = { d: "delete-move", c: "change-move", y: "copy-move", gu: "case-operator", gU: "case-operator", "g~": "case-operator" };
const ON_LINES: Readonly<Record<string, string>> = { d: "delete-line", c: "change-line", y: "copy-line", gu: "case-operator", gU: "case-operator", "g~": "case-operator", ">": "indent-line", "<": "indent-line" };

/** The ids of the skills, the one it is about first. Null for a command that the course does not teach. */
export function needsOf({ operator = null, name, counted = false }: Parts): string[] | null {
  const thing = THINGS[name];
  const go = MOVES[name];
  if (operator === null) {
    if (go) return counted ? (go === "file-ends" ? ["go-to-line"] : ["count-move", go]) : [go];
    return ALONE[name] ? [ALONE[name]] : null;
  }
  const count = counted ? ["count-operator"] : [];
  if (name === "line") return ON_LINES[operator] ? [...count, ON_LINES[operator]] : null;
  if (operator === "c" && name === "iw") return [...count, "change-word"];
  const action = operator === ">" || operator === "<" ? "indent-object" : ACTIONS[operator];
  if (!action || (!thing && !go)) return null;
  // A count is the news where there is one. For capitals and for the indent it is the action, for all others the thing.
  if (thing) return [...(counted ? ["outer-object"] : []), ...("cdy".includes(operator) ? [thing, action] : [action, thing])];
  if (AIMED[name]) return [...count, AIMED[name], go, action];
  return [...count, operator === "d" && LINE_MOVES.has(name) ? "delete-lines-move" : action, go];
}

export const allMet = (ids: readonly string[] | null, met: ReadonlySet<string>): boolean => ids !== null && ids.every((id) => met.has(id));

/** How many keys of a command are digits of a count, which cost two each when ways are compared. */
export function countDigits(keys: readonly VimKey[]): number {
  const text = /^(?:"."?)?(\d*)(?:"."?)?(?:g[uU~]|[dcy<>])?(\d*)/.exec(keys.filter((k) => k.length === 1).join(""));
  if (!text) return 0;
  // A lone 0 is a move.
  return (text[1].startsWith("0") ? 0 : text[1].length) + (text[2].startsWith("0") ? 0 : text[2].length);
}
