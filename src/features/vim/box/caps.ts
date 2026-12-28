/** Keys as they are shown to the learner: one cap for each press, and one wide cap for a text that is typed. */
import { isTextKey, parseKeys } from "@/engine/vim/keys";
import type { Mode, VimKey } from "@/engine/vim/types";

export interface Cap {
  /** "text" is typed text, or a whole line after : / ?. */
  kind: "key" | "text";
  label: string;
  /** The same, to be read aloud. */
  name: string;
  /** The keys it stands for: from the first up to, but without, the last. */
  from: number;
  to: number;
}

const LABELS: Readonly<Record<string, string>> = {
  "<Esc>": "Esc",
  "<CR>": "Enter",
  "<BS>": "Backspace",
  "<Del>": "Delete",
  "<Tab>": "Tab",
  "<Up>": "↑",
  "<Down>": "↓",
  "<Left>": "←",
  "<Right>": "→",
  "<Home>": "Home",
  "<End>": "End",
  " ": "Space",
};

const NAMES: Readonly<Record<string, string>> = {
  "<Up>": "up arrow",
  "<Down>": "down arrow",
  "<Left>": "left arrow",
  "<Right>": "right arrow",
  "$": "dollar",
  "^": "caret",
  "%": "percent",
  "*": "star",
  "#": "hash",
  "&": "ampersand",
  "@": "at sign",
  "~": "tilde",
  "`": "backtick",
  "'": "single quote",
  '"': "double quote",
  ".": "dot",
  ",": "comma",
  ";": "semicolon",
  ":": "colon",
  "/": "slash",
  "\\": "backslash",
  "|": "bar",
  "?": "question mark",
  "!": "exclamation mark",
  "-": "minus",
  "+": "plus",
  "=": "equals",
  "_": "underscore",
  "(": "left bracket",
  ")": "right bracket",
  "[": "left square bracket",
  "]": "right square bracket",
  "{": "left curly bracket",
  "}": "right curly bracket",
  "<": "less than",
  ">": "greater than",
};

/** What stands on the key. */
export function keyLabel(key: VimKey): string {
  const chord = /^<C-(.)>$/u.exec(key);
  return chord ? `Ctrl ${chord[1].toUpperCase()}` : (LABELS[key] ?? key);
}

/** The key as a word, for a sentence or a screen reader. */
export function keyName(key: VimKey): string {
  const chord = /^<C-(.)>$/u.exec(key);
  if (chord) return `Ctrl ${NAMES[chord[1]] ?? chord[1]}`;
  if (/^[A-Z]$/.test(key)) return `capital ${key}`;
  return NAMES[key] ?? LABELS[key] ?? key;
}

/** Keys that take the next one as their object: a character, a slot or a mark. */
const TAKES_ONE: ReadonlySet<VimKey> = new Set([..."fFtTrm`'@zZ[]"]);
const OPERATORS: ReadonlySet<VimKey> = new Set([..."cdy<>=!"]);
const G_OPERATORS: ReadonlySet<VimKey> = new Set([..."uU~?qw@"]);
const OPENS_INSERT: ReadonlySet<VimKey> = new Set([..."iaIAoOsSCR"]);
const SELECTION_OPENS_INSERT: ReadonlySet<VimKey> = new Set([..."csCSRIA"]);
const SELECTION_ENDS: ReadonlySet<VimKey> = new Set([..."dDxXyYuU~JpPr<>=!", "<Del>", "<Esc>", "<C-a>", "<C-x>", "<C-c>"]);
const SELECTS: ReadonlySet<VimKey> = new Set(["v", "V", "<C-v>"]);
const LINE: ReadonlySet<VimKey> = new Set([":", "/", "?"]);

type Place = "normal" | "typing" | "line" | { selecting: VimKey };

/**
 * Which keys are text rather than commands. It reads the keys as Vim's grammar goes, without a text to run them on:
 * a cap must look the same wherever it is shown.
 */
function readText(keys: readonly VimKey[], from: Mode): boolean[] {
  const text = keys.map(() => false);
  let at = 0;
  let recording = false;

  const count = () => {
    if (/^[1-9]$/.test(keys[at] ?? "")) while (/^\d$/.test(keys[at] ?? "")) at++;
  };
  /** The rest of a : / ? line, with its Enter. */
  const line = () => {
    while (at < keys.length && keys[at] !== "<CR>" && keys[at] !== "<Esc>") {
      text[at] = isTextKey(keys[at]);
      at++;
    }
    return keys[at++] !== "<Esc>";
  };
  /** What an operator works on. False when it was dropped. */
  const target = (operator: VimKey): boolean => {
    count();
    const key = keys[at++];
    if (key === undefined || key === "<Esc>" || key === "<C-c>") return false;
    if (key === operator) return true;
    if (SELECTS.has(key)) return target(operator);
    if (LINE.has(key)) {
      text[at - 1] = true;
      return line();
    }
    if (key === "i" || key === "a" || key === "g" || TAKES_ONE.has(key)) at++;
    return true;
  };

  /** One command, and where it leaves us. */
  const command = (place: Place): Place => {
    const selecting = typeof place === "object" ? place.selecting : null;
    count();
    if (keys[at] === '"') {
      at += 2;
      count();
    }
    const key = keys[at++];
    if (key === undefined) return place;
    if (LINE.has(key)) {
      text[at - 1] = true;
      line();
      return key === ":" ? "normal" : place;
    }
    if (key === "q") {
      if (!recording) at++;
      recording = !recording;
      return place;
    }
    if (SELECTS.has(key)) return selecting === key ? "normal" : { selecting: key };
    if (key === "g") {
      const second = keys[at++];
      if (second === "v") return { selecting: "v" };
      if (second === "i" || second === "I") return "typing";
      if (second === undefined || !G_OPERATORS.has(second)) return selecting && second?.startsWith("<C-") ? "normal" : place;
      if (!selecting) {
        if (keys[at] === second) at++;
        else target("");
      }
      return "normal";
    }
    if (selecting) {
      if (key === "i" || key === "a") at++;
      if (key === "r" || TAKES_ONE.has(key)) at++;
      return SELECTION_OPENS_INSERT.has(key) ? "typing" : SELECTION_ENDS.has(key) ? "normal" : place;
    }
    if (OPERATORS.has(key)) return target(key) && key === "c" ? "typing" : "normal";
    if (TAKES_ONE.has(key)) at++;
    return OPENS_INSERT.has(key) ? "typing" : "normal";
  };

  let place: Place =
    from === "insert" || from === "replace"
      ? "typing"
      : from === "command" || from === "search"
        ? "line"
        : from === "visual"
          ? { selecting: "v" }
          : from === "visual-line"
            ? { selecting: "V" }
            : from === "visual-block"
              ? { selecting: "<C-v>" }
              : "normal";

  while (at < keys.length) {
    if (place === "line") {
      line();
      place = "normal";
    } else if (place === "typing") {
      const key = keys[at];
      if (key === "<Esc>" || key === "<C-c>") place = "normal";
      if (key === "<C-r>") at++;
      else if (isTextKey(key)) text[at] = true;
      at++;
      if (key === "<C-o>") {
        const after = command("normal");
        place = after === "normal" ? "typing" : after;
      }
    } else place = command(place);
  }
  return text;
}

/** The caps for some keys. `from` is the mode in which the first is pressed. */
export function capsOf(input: string | readonly VimKey[], from: Mode = "normal"): Cap[] {
  const keys = typeof input === "string" ? parseKeys(input) : input;
  const text = readText(keys, from);
  const caps: Cap[] = [];
  for (let at = 0; at < keys.length; ) {
    let to = at + 1;
    if (text[at]) while (to < keys.length && text[to]) to++;
    const label = keys.slice(at, to).join("");
    // A space on its own cannot be seen, and a : with nothing after it is only a key so far.
    const wide = text[at] && label !== " " && !(LINE.has(label) && to === keys.length);
    caps.push(wide ? { kind: "text", label, name: `type “${label}”`, from: at, to } : { kind: "key", label: keyLabel(label), name: keyName(label), from: at, to });
    at = to;
  }
  return caps;
}

export function describeCaps(caps: readonly Cap[]): string {
  return caps.map((cap) => cap.name).join(", ");
}
