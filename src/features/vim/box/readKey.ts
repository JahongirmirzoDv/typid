/**
 * What a key press means in the practice box, as the browser tells it (docs/VIM.md, "The box"). Characters come from
 * `beforeinput`, because only that knows the learner's keyboard, dead keys and phones. Named keys and Ctrl chords come
 * from `keydown`.
 */
import { codeToChar } from "@/content/keyboard";
import { qwerty } from "@/content/layouts";
import type { Layout } from "@/content/types";
import { parseKeys } from "@/engine/vim/keys";
import type { Mode, VimKey } from "@/engine/vim/types";

/** The parts of a `KeyboardEvent` that matter. `altGraph` is `getModifierState("AltGraph")`. */
export interface KeyDown {
  key: string;
  code: string;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altGraph: boolean;
  isComposing: boolean;
  repeat: boolean;
}

export interface TextInput {
  inputType: string;
  data: string | null;
}

/** Something to tell the learner about their keyboard. */
export type KeyNote =
  /** A dead key was pressed: one more key is wanted. */
  | "dead"
  /** The letters are not a–z, so the place of the key was read. */
  | "alphabet"
  /** A letter such as ö was read by its place. */
  | "place"
  /** An input method wrote a word where commands are pressed. */
  | "method"
  /** Something was pasted where commands are pressed. */
  | "paste";

export type Read =
  | { do: "keys"; keys: VimKey[]; note?: KeyNote }
  /** Nothing yet. The browser goes on, and a character may follow. */
  | { do: "wait"; note?: KeyNote }
  /** The browser must not act on it, and neither does the box. */
  | { do: "nothing"; note?: KeyNote }
  /** Not ours. */
  | { do: "browser" }
  /** The focus goes on to the next button. */
  | { do: "leave" };

export const MAX_PASTE = 2000;

const NOTHING: Read = { do: "nothing" };
const WAIT: Read = { do: "wait" };
const BROWSER: Read = { do: "browser" };

const NAMED: Readonly<Record<string, VimKey>> = {
  Escape: "<Esc>",
  Enter: "<CR>",
  Backspace: "<BS>",
  Delete: "<Del>",
  ArrowUp: "<Up>",
  ArrowDown: "<Down>",
  ArrowLeft: "<Left>",
  ArrowRight: "<Right>",
  Home: "<Home>",
  End: "<End>",
  Tab: "<Tab>",
};
const PAGE: Readonly<Record<string, VimKey>> = { PageDown: "<C-f>", PageUp: "<C-b>" };

/** The mark a dead key leaves on a letter, and the character it types with Space. */
const ACCENTS: Readonly<Record<string, string>> = { "\u0300": "`", "\u0301": "'", "\u0302": "^", "\u0303": "~", "\u0308": '"' };

/** Text goes in as it is, rather than as commands. */
const isTyping = (mode: Mode) => mode === "insert" || mode === "replace";
/** Every character is a command, or a part of one. */
const isCommanding = (mode: Mode) => !isTyping(mode) && mode !== "command" && mode !== "search";

const isForeignLetter = (ch: string) => /^\p{L}$/u.test(ch) && !/^[a-z]$/i.test(ch);
const asKeys = (keys: VimKey[], note?: KeyNote): Read => (keys.length === 0 ? NOTHING : note ? { do: "keys", keys, note } : { do: "keys", keys });
const typed = (text: string): VimKey[] => [...text.replace(/\r\n?/g, "\n")].map((ch) => (ch === "\n" ? "<CR>" : ch === "\t" ? "<Tab>" : ch));

export class KeyReader {
  /** For a learner who types a layout that the system does not know: the character is looked up by the key. */
  emulate: Layout | null = null;

  private composing = false;
  /** What the open composition held at the last event, as far as it was typed already. */
  private composed = "";
  /** The keyboard of a phone: it names no keys, and builds every word as a composition. */
  private phone = true;
  /** The key before was a dead one, so an accent on the next letter came from it. */
  private dead = false;

  keyDown(e: KeyDown, mode: Mode): Read {
    this.phone = e.code === "" && (e.key === "Unidentified" || e.key === "");
    if (e.isComposing || e.key === "Process" || e.key === "Unidentified" || e.key === "") return WAIT;
    if (e.key === "Dead") {
      this.dead = true;
      return { do: "wait", note: "dead" };
    }
    if (e.metaKey || /^F\d+$/.test(e.key)) return BROWSER;

    if (e.key === "Tab") {
      if (e.ctrlKey || e.altKey) return BROWSER;
      return isTyping(mode) && !e.shiftKey ? asKeys(["<Tab>"]) : { do: "leave" };
    }
    if (e.key === "Backspace" && (e.ctrlKey || e.altKey) && !isCommanding(mode)) return asKeys(["<C-w>"]);
    if (NAMED[e.key]) return (e.ctrlKey || e.altKey) && /^(?:Arrow|Home|End)/.test(e.key) ? NOTHING : asKeys([NAMED[e.key]]);
    if (PAGE[e.key]) return isCommanding(mode) && !e.ctrlKey ? asKeys([PAGE[e.key]]) : e.ctrlKey ? BROWSER : NOTHING;
    if (e.key === "Insert") return NOTHING;
    if ([...e.key].length > 1) return BROWSER;

    const layout = this.emulate;
    // AltGr is a way to type a character. Windows reports it as Ctrl with Alt.
    if (e.altGraph || e.altKey) return WAIT;
    if (e.ctrlKey) return this.chord(e, mode);

    const emulated = layout && e.key !== " " ? codeToChar(layout, e.code, e.shiftKey) : null;
    if (emulated) return asKeys([emulated]);
    // A Mac sends no text while a letter is held down, only the presses.
    if (e.repeat && isCommanding(mode) && !this.dead && /^[\x20-\x7e]$/.test(e.key)) return asKeys([e.key]);
    if (isCommanding(mode) && isForeignLetter(e.key) && !this.dead) {
      const there = codeToChar(qwerty, e.code, e.shiftKey);
      if (there) return asKeys([there], /\p{Script=Latin}/u.test(e.key) ? "place" : "alphabet");
    }
    return WAIT;
  }

  private chord(e: KeyDown, mode: Mode): Read {
    const own = this.emulate ? codeToChar(this.emulate, e.code, false) : null;
    const key = (own ?? (/^[\x20-\x7e]$/.test(e.key) ? e.key : (codeToChar(qwerty, e.code, false) ?? e.key))).toLowerCase();
    if (key === "^") return asKeys(["<C-^>"]);
    // Ctrl-Shift is for the browser's own tools, and Ctrl with a number or a sign for its tabs and its zoom.
    if (e.shiftKey || !/^[a-z[\]\\]$/.test(key)) return BROWSER;
    if (key === "v" && isTyping(mode)) return BROWSER;
    if (key === "q" && isCommanding(mode)) return asKeys(["<C-v>"]);
    if (key === "j") return asKeys([isCommanding(mode) ? "j" : "<CR>"]);
    return asKeys(chordOf(key));
  }

  beforeInput(e: TextInput, mode: Mode): Read {
    switch (e.inputType) {
      case "insertText":
        return this.characters(e.data ?? "", mode);
      case "insertCompositionText":
        return this.phone ? this.compose(e.data ?? "", mode) : WAIT;
      case "deleteCompositionText":
        return WAIT;
      case "insertLineBreak":
      case "insertParagraph":
        return asKeys(["<CR>"]);
      case "deleteContentBackward":
        return asKeys(["<BS>"]);
      case "deleteContentForward":
        return asKeys(["<Del>"]);
      case "deleteWordBackward":
        return asKeys([isCommanding(mode) ? "<BS>" : "<C-w>"]);
      case "insertFromPaste":
        if (!isTyping(mode)) return { do: "nothing", note: "paste" };
        return asKeys(typed([...(e.data ?? "")].slice(0, MAX_PASTE).join("")));
      default:
        return NOTHING;
    }
  }

  compositionStart(): void {
    this.composing = true;
    this.composed = "";
  }

  compositionEnd(data: string, mode: Mode): Read {
    if (!this.composing) return NOTHING;
    const read = this.phone ? this.compose(data, mode) : this.finished(data, mode);
    this.composing = false;
    this.composed = "";
    return read;
  }

  /** Forgets what is half done, when the box loses the focus or starts again. */
  reset(): void {
    this.composing = false;
    this.composed = "";
    this.dead = false;
  }

  private characters(data: string, mode: Mode): Read {
    const wasDead = this.dead;
    this.dead = false;
    if (!isCommanding(mode)) return asKeys(typed(data));
    const chars = wasDead ? [...data].flatMap(apart) : [...data];
    // Two may come from a dead key. More is a word that a phone offered, and must not run as commands.
    return chars.length > 2 ? NOTHING : asKeys(typed(chars.join("")));
  }

  /** The word of an input method, or a character built with a dead key. */
  private finished(data: string, mode: Mode): Read {
    if (isCommanding(mode) && !this.dead) return data === "" ? NOTHING : { do: "nothing", note: "method" };
    return this.characters(data, mode);
  }

  /** Types what is new in the word that a phone is building, and takes back what is gone. */
  private compose(next: string, mode: Mode): Read {
    const before = [...this.composed];
    const now = [...next];
    this.composed = next;
    let same = 0;
    while (same < before.length && same < now.length && before[same] === now[same]) same++;
    const added = typed(now.slice(same).join(""));
    if (isCommanding(mode)) return asKeys(added);
    return asKeys([...before.slice(same).map(() => "<BS>"), ...added]);
  }
}

/** Ctrl with a key, under the name the engine knows: Ctrl-[ is Esc, Ctrl-m Enter and Ctrl-h Backspace. */
export function chordOf(key: string): VimKey[] {
  return parseKeys(`<C-${key.toLowerCase()}>`);
}

/** "â" as "^" and "a", when a dead key made it. */
function apart(ch: string): string[] {
  const [letter, accent] = ch.normalize("NFD");
  const sign = accent === undefined ? undefined : ACCENTS[accent];
  return sign === undefined ? [ch] : [sign, letter];
}
