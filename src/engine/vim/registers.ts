/** The registers: what copies and deletes leave behind, and how they are read back. */
import type { Ed, Slot } from "./state";
import type { VimKey } from "./types";

/** Names that text can be written to. "*" is the same clipboard as "+". */
export const canWrite = (name: string): boolean => /^[a-zA-Z0-9"\-_+*]$/.test(name);
export const canRead = (name: string): boolean => /^[a-zA-Z0-9"\-_+*./:%#]$/.test(name);

const place = (ed: Ed, name: string): string => (name === '"' ? ed.unnamed : name === "*" ? "+" : name.toLowerCase());

export function readRegister(ed: Ed, name: string | null): Slot | null {
  return ed.registers[place(ed, name ?? '"')] ?? null;
}

/** Puts a text in a register and, unless told not to, lets `"` stand for it from now on. */
export function setRegister(ed: Ed, name: string, slot: Slot, unnamed = true): void {
  if (unnamed) ed.unnamed = name;
  ed.registers = { ...ed.registers, [name]: slot, ...(ed.unnamed === name ? { '"': slot } : {}) };
}

/** Adds to what a register holds: a capital letter was named. */
function appended(old: Slot | undefined, more: Slot): Slot {
  if (!old) return more;
  if (more.kind === "line" || old.kind === "line") return { text: `${old.text}\n${more.text}`, kind: "line" };
  if (old.kind === "block") return { text: `${old.text}\n${more.text}`, kind: "block", width: Math.max(old.width ?? 0, more.width ?? 0) };
  return { text: old.text + more.text, kind: "char" };
}

/** Writes to the register a command named; a capital letter adds to it. */
function writeNamed(ed: Ed, name: string, slot: Slot): void {
  const to = name === '"' ? "0" : place(ed, name);
  setRegister(ed, to, /[A-Z]/.test(name) ? appended(ed.registers[to], slot) : slot);
}

export function storeYank(ed: Ed, name: string | null, slot: Slot): void {
  if (name === "_") return;
  writeNamed(ed, name ?? "0", slot);
}

/** A delete: whole lines and long pieces go to "1 and push the older ones on, small ones go to "-. */
export function storeDelete(ed: Ed, name: string | null, slot: Slot, big: boolean, small: boolean): void {
  if (name === "_") return;
  if (name !== null) writeNamed(ed, name, slot);
  // What goes to a register with a name goes to "1 too, however small it is.
  if (big || name !== null) {
    const next: Record<string, Slot> = { ...ed.registers };
    for (let n = 9; n > 1; n--) {
      const from = ed.registers[n - 1];
      if (from) next[n] = from;
      else delete next[n];
    }
    ed.registers = next;
    setRegister(ed, "1", slot);
    // `"` may stand for a number that has just moved on.
    const now = ed.registers[ed.unnamed];
    if (now) ed.registers = { ...ed.registers, '"': now };
  }
  if (name === null && small) setRegister(ed, "-", slot);
}

// ---------------------------------------------------------------- keys in a register

/** Keys that are no character, as Vim writes them into a recording. */
const CODES: Readonly<Record<string, string>> = {
  "<BS>": "\u0080kb", "<Del>": "\u0080kD", "<Up>": "\u0080ku", "<Down>": "\u0080kd", "<Left>": "\u0080kl", "<Right>": "\u0080kr",
  "<Home>": "\u0080kh", "<End>": "\u0080@7", "<Esc>": "\u001b", "<CR>": "\r", "<Tab>": "\t", "<C-i>": "\t",
};
const NAMES: ReadonlyMap<string, VimKey> = new Map(Object.entries(CODES).filter(([key]) => key !== "<C-i>").map(([key, code]) => [code, key]));

/** A key as the text a recording keeps. */
export function codeOf(key: VimKey): string {
  const code = CODES[key];
  if (code !== undefined) return code;
  const ctrl = /^<C-(.)>$/u.exec(key);
  return ctrl ? String.fromCharCode(ctrl[1].toUpperCase().charCodeAt(0) & 0x1f) : key;
}

/** The keys that a text stands for when it is played. */
export function keysOf(text: string): VimKey[] {
  const keys: VimKey[] = [];
  for (let at = 0; at < text.length; ) {
    const special = text[at] === "\u0080" ? NAMES.get(text.slice(at, at + 3)) : undefined;
    if (special) {
      keys.push(special);
      at += 3;
      continue;
    }
    const ch = String.fromCodePoint(text.codePointAt(at) as number);
    at += ch.length;
    if (ch === "\n") keys.push("<CR>");
    else if (ch === "\b") keys.push("<BS>");
    else if (ch < " ") keys.push(NAMES.get(ch) ?? `<C-${String.fromCharCode(ch.charCodeAt(0) + 64).toLowerCase()}>`);
    else keys.push(ch);
  }
  return keys;
}
