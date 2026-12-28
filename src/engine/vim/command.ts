/** Reads the keys of one Normal or Visual command: ["x] [count] operator [count] move. */
import type { VimKey } from "./types";

export type Force = "" | "v" | "V" | "<C-v>";

/** One whole command, before anything is done. */
export interface Command {
  register: string | null;
  /** The counts multiplied, or null when none was typed. */
  count: number | null;
  /** The operator that waits for this move, by its long name. */
  operator: string | null;
  /** v, V or Ctrl-v between the operator and the move. */
  force: Force;
  name: string;
  arg: string | null;
  /** `beep`: Vim would not take these keys. `unknown`: Vim would, this box does not. `cancel`: Esc half-way. */
  bad: "" | "beep" | "unknown" | "cancel";
}

const MAX_COUNT = 999_999_999;

const OPERATORS = ["d", "c", "y", ">", "<", "gu", "gU", "g~", "=", "!", "gq", "gw", "g?", "g@", "zf", "gc"];
/** Real operators that the box reads to their end and then refuses. Vim itself has gc only from its package "comment", other editors have it at once. */
export const REFUSED_OPERATORS: ReadonlySet<string> = new Set(["=", "!", "gq", "gw", "g?", "g@", "zf", "gc"]);

/** Commands of one key that take one more. */
const WITH_ARG = "fFtT'`";
/** The same, but only when no operator waits: these end it at once. */
const WITH_ARG_ALONE = "rm@";

const G_KNOWN = new Set([
  "gg", "ge", "gE", "g_", "gj", "gk", "gJ", "gI", "gi", "gp", "gP", "gn", "gN", "gv", "g;", "g,", "g*", "g#", "g&", "g<C-a>", "g<C-x>", "g<Down>", "g<Up>",
]);
const Z_KNOWN = new Set(["zz", "zt", "zb", "z<CR>", "z.", "z-"]);
const BRACKETS_KNOWN = new Set(["[(", "[{", "])", "]}", "]p", "[p", "]P", "[P"]);
const MOVES = new Set([
  "h", "j", "k", "l", "w", "W", "b", "B", "e", "E", "0", "^", "$", "G", "{", "}", "(", ")", "%", "f", "F", "t", "T", ";", ",", "'", "`", "/", "?", "n", "N", "*", "#",
  "H", "M", "L", "|", "+", "-", "_", " ", "<BS>", "<CR>", "<Up>", "<Down>", "<Left>", "<Right>", "<Home>", "<End>", "<C-n>", "<C-p>", "<C-j>", "gg", "ge", "gE", "g_", "gj", "gk", "g<Down>", "g<Up>",
  "gn", "gN", "g*", "g#", "[(", "[{", "])", "]}",
]);
const PLAIN = new Set([
  "i", "a", "I", "A", "o", "O", "s", "S", "x", "X", "D", "C", "Y", "p", "P", "J", "u", "U", "~", ".", "&", "v", "V", "R", ":", "ZZ", "ZQ", "<Del>", "<C-v>", "<C-q>", "<C-r>", "<C-a>",
  "<C-x>", "<C-d>", "<C-u>", "<C-f>", "<C-b>", "<C-e>", "<C-y>", "<C-g>", "<C-o>", "<C-i>", "<Tab>", "gp", "gP", "gJ", "gI", "gi", "gv", "g;", "g,", "g&", "zz", "zt", "zb", "z<CR>", "z.", "z-", "]p", "[p", "]P", "[P",
]);
const VISUAL_ONLY = new Set(["g<C-a>", "g<C-x>"]);

/** The name an object goes by, from the key after i or a. */
const OBJECTS: Readonly<Record<string, string>> = {
  w: "w", W: "W", s: "s", p: "p", t: "t", "(": "(", ")": "(", b: "(", "{": "{", "}": "{", B: "{", "[": "[", "]": "[", "<": "<", ">": "<", '"': '"', "'": "'", "`": "`",
};

export interface Around {
  visual: boolean;
  /** A register is being recorded: q ends it and takes no name. */
  recording: boolean;
  /** Keys of a macro are being played: q does nothing there. */
  playing: boolean;
}

/** The command these keys make, or null while more keys are needed. */
export function readCommand(keys: readonly VimKey[], around: Around): Command | null {
  const out: Command = { register: null, count: null, operator: null, force: "", name: "", arg: null, bad: "" };
  const as = (name: string, bad: Command["bad"] = "", arg: string | null = null): Command => ({ ...out, name, bad, arg });
  // With the key that was waiting for more: a selection then stays.
  const cancel = (arg: string | null = null): Command => as("<Esc>", "cancel", arg);
  let at = 0;
  for (;;) {
    let digits = "";
    while (at < keys.length && (/^[1-9]$/.test(keys[at]) || (digits !== "" && (keys[at] === "0" || keys[at] === "<Del>")))) {
      digits = keys[at] === "<Del>" ? digits.slice(0, -1) : digits + keys[at];
      at += 1;
    }
    if (digits !== "") out.count = Math.min(MAX_COUNT, (out.count ?? 1) * Math.min(MAX_COUNT, Number(digits)));
    if (at >= keys.length) return null;
    const key = keys[at];
    at += 1;
    if (key === "<Esc>" || key === "<C-c>") return at === 1 && !around.visual ? as("<Esc>") : at === 1 ? as("<Esc>") : cancel();

    if (key === '"' && out.operator === null) {
      if (at >= keys.length) return null;
      const name = keys[at];
      at += 1;
      if (name === "<Esc>" || name === "<C-c>") return cancel(key);
      if (name === "=") return as('"=', "unknown");
      if (!/^[a-zA-Z0-9"\-_+*./:%#]$/.test(name)) return as('"', "beep", name);
      out.register = name;
      continue;
    }

    // One key, or two for those that begin with g z Z [ or ].
    let name = key;
    if ("gz[]".includes(key) && key.length === 1) {
      if (at >= keys.length) return null;
      if (keys[at] === "<Esc>" || keys[at] === "<C-c>") return cancel(key);
      name = key + keys[at];
      at += 1;
    } else if (key === "Z" && out.operator === null) {
      if (at >= keys.length) return null;
      if (keys[at] === "<Esc>" || keys[at] === "<C-c>") return cancel(key);
      name = key + keys[at];
      at += 1;
    } else if (key === "<C-w>" && out.operator === null) {
      return at >= keys.length ? null : as(key, "unknown", keys[at]);
    }

    if (out.operator !== null) {
      const op = out.operator;
      // The same operator again, or its last letter (gUU), stands for the line.
      if (name === op || (op.length === 2 && op[0] === "g" && name === op[1])) return as("line");
      if (OPERATORS.includes(name) || name === "u" || name === "U" || name === "~") return as(name, "beep");
      if (name === "v" || name === "V" || name === "<C-v>" || name === "<C-q>") {
        out.force = name === "<C-q>" ? "<C-v>" : name;
        continue;
      }
      if (name === "i" || name === "a") {
        const object = readObject(name);
        if (object === "more") return null;
        return object;
      }
      if (name === ":") return as(name, "unknown");
      if (MOVES.has(name)) return withArg(name);
      if (name === "gv") return as(name, "unknown");
      return as(name, "beep");
    }

    if (around.visual) {
      if (name === "i" || name === "a") {
        const object = readObject(name);
        if (object === "more") return null;
        return object;
      }
      if (OPERATORS.includes(name)) return as(name, REFUSED_OPERATORS.has(name) ? "unknown" : "");
      if (VISUAL_ONLY.has(name) || MOVES.has(name) || PLAIN.has(name) || name === "r" || name === "m" || name === "q" || name === "@") return withArg(name);
      return other(name);
    }

    if (OPERATORS.includes(name)) {
      out.operator = name;
      continue;
    }
    if (MOVES.has(name) || PLAIN.has(name) || name === "r" || name === "m" || name === "q" || name === "@") return withArg(name);
    return other(name);
  }

  function readObject(kind: string): Command | "more" {
    if (at >= keys.length) return "more";
    const what = keys[at];
    if (what === "<Esc>" || what === "<C-c>") return cancel(kind);
    const object = OBJECTS[what];
    return object === undefined ? as(kind + what, "beep") : as(kind + object);
  }

  function withArg(name: string): Command | null {
    const needs = name.length === 1 && (WITH_ARG.includes(name) || (WITH_ARG_ALONE.includes(name) && out.operator === null) || (name === "q" && !around.recording && !around.playing));
    if (!needs) return as(name === "<Tab>" ? "<C-i>" : name === "<C-q>" ? "<C-v>" : name);
    if (at >= keys.length) return null;
    const arg = keys[at];
    if (arg === "<Esc>" || arg === "<C-c>") return cancel(name);
    if (name === "r" && (arg === "<C-v>" || arg === "<C-k>" || arg === "<C-q>")) {
      // Ctrl-v takes the next key as it is.
      if (at + 1 >= keys.length) return null;
      return arg === "<C-k>" ? as(name, "unknown", arg) : as(name, "", `<C-v>${keys[at + 1]}`);
    }
    if (name === "q" && ":/?".includes(arg)) return as(`q${arg}`, "unknown");
    if (name === "@" && arg === "=") return as(name, "unknown", arg);
    return as(name, "", arg);
  }

  /** Keys that begin nothing known here: a command of real Vim, or none at all. */
  function other(name: string): Command {
    const twoKeys = /^[gzZ[\]]./u.test(name);
    if (twoKeys) {
      const known = G_KNOWN.has(name) || Z_KNOWN.has(name) || BRACKETS_KNOWN.has(name);
      return as(name, known || (name[0] === "Z") ? "beep" : "unknown");
    }
    return as(name, /^(?:K|Q|<C-(?:\^|\]|t|z|l|n|p|\\|s)>)$/.test(name) ? "unknown" : "beep");
  }
}
