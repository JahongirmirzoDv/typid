/**
 * Keys as text, the way Vim's help writes them: "ci\"new<Esc>", "<C-v>jI# <Esc>".
 * In such a text a "<" that begins no known name is itself, and "<lt>" is always "<".
 */
import type { VimKey } from "./types";

/** By their small-letter names, with the other spellings people use. */
const NAMED: Readonly<Record<string, VimKey>> = {
  esc: "<Esc>",
  cr: "<CR>",
  enter: "<CR>",
  return: "<CR>",
  bs: "<BS>",
  del: "<Del>",
  tab: "<Tab>",
  up: "<Up>",
  down: "<Down>",
  left: "<Left>",
  right: "<Right>",
  home: "<Home>",
  end: "<End>",
  space: " ",
  lt: "<",
  bar: "|",
};

/** Ctrl chords that are another key by a second name. */
const SAME_AS: Readonly<Record<string, VimKey>> = { "[": "<Esc>", m: "<CR>", h: "<BS>", i: "<C-i>" };

const NAME = /^<(?:([a-z]+)|c-(.))>/iu;

function readNamed(text: string): { key: VimKey; length: number } | null {
  const found = NAME.exec(text);
  if (!found) return null;
  const [whole, name, ctrl] = found;
  if (ctrl !== undefined) {
    const letter = ctrl.toLowerCase();
    return { key: SAME_AS[letter] ?? `<C-${letter}>`, length: whole.length };
  }
  const key = NAMED[name.toLowerCase()];
  return key === undefined ? null : { key, length: whole.length };
}

/** The keys of a text, one entry for each press. */
export function parseKeys(text: string): VimKey[] {
  const keys: VimKey[] = [];
  for (let at = 0; at < text.length; ) {
    const named = text[at] === "<" ? readNamed(text.slice(at)) : null;
    const key = named?.key ?? String.fromCodePoint(text.codePointAt(at) as number);
    keys.push(key);
    at += named?.length ?? key.length;
  }
  return keys;
}

/** True for a key that types one character, false for named keys and Ctrl chords. */
export function isTextKey(key: VimKey): boolean {
  return key.length === 1 || (key[0] !== "<" && [...key].length === 1);
}

/** The keys as text again. A "<" is written "<lt>" only where it would read as the start of a name. */
export function formatKeys(keys: readonly VimKey[]): string {
  let out = "";
  for (let i = keys.length - 1; i >= 0; i--) {
    const key = keys[i];
    out = (key === "<" && readNamed(key + out) ? "<lt>" : key) + out;
  }
  return out;
}
