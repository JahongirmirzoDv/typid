/**
 * Contracts of the practice Vim: a modal editor as a pure machine. `press` takes
 * a state and one key and gives the next state, with an event for every command
 * that ended. No DOM, no clock, no chance: the same keys always do the same.
 *
 * It behaves like Vim 9.1 with Vim's own defaults and the few settings in
 * `DEFAULT_OPTIONS` (docs/VIM.md, "Which Vim"). Real Vim is the judge:
 * `scripts/vim-judge.mjs` asks it, and `golden/` keeps its answers.
 */

/**
 * One key as Vim's help writes it: a character ("a", "$", " ", "é"), or a name:
 * "<Esc>" "<CR>" "<BS>" "<Del>" "<Tab>" "<Up>" "<Down>" "<Left>" "<Right>" "<Home>"
 * "<End>", or with Ctrl "<C-r>" (always the small letter). "<C-[>" is "<Esc>" and
 * "<C-m>" is "<CR>", as in Vim. In a text of keys the character "<" is "<lt>".
 */
export type VimKey = string;

/** Counted from 0. `col` counts characters (code points), not bytes or UTF-16 units. */
export interface Pos {
  line: number;
  col: number;
}

export type Mode =
  | "normal"
  /** Normal, for one command, from Insert (Ctrl-o). */
  | "insert-normal"
  | "insert"
  | "replace"
  | "visual"
  | "visual-line"
  | "visual-block"
  /** Typing after ":". */
  | "command"
  /** Typing after "/" or "?". */
  | "search";

export type RegisterKind = "char" | "line" | "block";

export interface Register {
  /** Lines are joined by "\n"; a register of whole lines ends without one. */
  text: string;
  kind: RegisterKind;
}

export interface VimOptions {
  shiftwidth: number;
  autoindent: boolean;
  ignorecase: boolean;
  smartcase: boolean;
  hlsearch: boolean;
  /** Lines the window shows: what Ctrl-d, Ctrl-f, H, M, L and zz go by. */
  height: number;
}

/**
 * One press plays back at most this many keys, and a text grows to at most this many characters. Past that the
 * whole press fails: the state is as before it, with the message "That would never end, so it was stopped."
 */
export const MAX_REPLAYED = 20_000;
export const MAX_CHARS = 200_000;

export const DEFAULT_OPTIONS: Readonly<VimOptions> = {
  shiftwidth: 2,
  autoindent: true,
  ignorecase: false,
  smartcase: false,
  hlsearch: true,
  height: 20,
};

/** What a page may read of a state. The engine keeps more in it; treat the whole as read-only. */
export interface VimState {
  readonly lines: readonly string[];
  readonly cursor: Pos;
  readonly mode: Mode;
  /** The other end of the selection in the Visual modes, else null. */
  readonly anchor: Pos | null;
  /** In visual-block: `$` was pressed, so the block reaches the end of every line. */
  readonly blockToEnd: boolean;
  /** Keys of a command that is not finished yet, as Vim shows them: "2d", "\"a", "f". */
  readonly pending: string;
  /** What is typed after ":", "/" or "?", without that character. Empty in other modes. */
  readonly commandLine: string;
  /** ":", "/" or "?" while one of them is open, else "". */
  readonly prompt: "" | ":" | "/" | "?";
  /** By name: "\"", "0"–"9", "-", "a"–"z", "+", "/", ":", ".". A missing one is empty. */
  readonly registers: Readonly<Record<string, Register>>;
  /** By name: "a"–"z", "`" (before the last jump), ".", "<", ">", "[", "]", "^". */
  readonly marks: Readonly<Record<string, Pos>>;
  /** The register a macro is being recorded into, else null. */
  readonly recording: string | null;
  /** The last search pattern, for marking its matches; null when there is none or after :noh. */
  readonly searchShown: string | null;
  /** First line in the window. */
  readonly top: number;
  /** What Vim would say in the last line: "E486: Pattern not found: x", "3 fewer lines". Empty for none. */
  readonly message: string;
  /** A list Vim shows over the text (:reg, :marks), line by line, until the next key. Empty for none. */
  readonly output: readonly string[];
  /** Set once :q, :wq and the like would have left Vim. The page decides what then happens. */
  readonly quit: "saved" | "unsaved" | null;
  /** True when the text differs from what was last saved with :w (or from the start). */
  readonly modified: boolean;
  readonly options: Readonly<VimOptions>;
}

/**
 * A command that ended. For one that opens Insert or Replace mode this comes at the Esc.
 * The keys of a macro or of `:norm` give their own events, with `replayed`.
 */
export interface CommandEvent {
  type: "command";
  /** All keys as pressed, text typed in Insert mode included. */
  keys: readonly VimKey[];
  /** How many of `keys` were text typed in Insert or Replace mode (Esc is a command key). */
  typed: number;
  /** The mode the command started in. */
  mode: Mode;
  /** As typed: "A stays "A". */
  register: string | null;
  /** The counts multiplied (2d3w: 6), or null when none was typed. */
  count: number | null;
  /**
   * The operator: "d", "c", "y", ">", "<", "gu", "gU", "g~", or null. `name` says what it worked on.
   */
  operator: string | null;
  /**
   * The motion, object or plain command, as typed: "w", "iw", "f", "/", "gg", "x", "p", ".", "u", "v", "i",
   * "o", "ZZ", "<C-r>". One name for each thing: ib i) i( are "i(", ab a) are "a(", iB i} are "i{", aB a} are
   * "a{", i] is "i[", i> is "i<"; the two ends of a move stay two ("{" and "}"). A doubled operator (dd, yy, >>,
   * gUU) is "line". D C S Y s X x ~ say themselves, with no operator.
   *
   * In the Visual modes an operator or an edit of the selection has the name "selection", and `operator` is its long
   * form: d x X <Del> are "d", c s are "c", u U ~ are "gu" "gU" "g~", and the others are their key ("y", "r", "J",
   * "p", "P", "I", "A", ">", "<", "<C-a>", "g<C-a>"). Moves, objects, o, O and Esc there are named as anywhere.
   *
   * A ":" line has its command's short name, however it was typed: ":s" ":&" ":g" ":v" (also for :g!) ":norm" ":m"
   * ":t" (also for :co) ":d" ":y" ":pu" ":j" ":>" ":<" ":sort" ":w" ":q" ":wq" ":x" ":noh" ":reg" ":marks" ":set"
   * ":u" ":red", and ":" for a bare line number or range. Starting a recording is "q" with the register as `arg`,
   * and stopping it "q" with null. Esc on a half-typed command or in a Visual mode is "<Esc>"; with nothing to
   * drop it is "<Esc>" with `failed`.
   */
  name: string;
  /**
   * The character of f F t T r m ' ` q @, or the whole line after : / ?. For a ":" begun from a selection the line
   * starts with the '<,'> that Vim filled in; those five characters are not in `keys`.
   */
  arg: string | null;
  /** Vim would have beeped: nothing to do, not found, not a command. A counted macro that a failing step ended is not failed when at least one of its keys did something. */
  failed: boolean;
  /** It is a command of real Vim that this practice box does not know. Always with `failed`. */
  unknown: boolean;
  /** The text changed. */
  changed: boolean;
  /** The cursor before and after. */
  from: Pos;
  to: Pos;
  /** It came from a macro, :norm or :g, not from the learner's fingers. A dot gives only its own event. */
  replayed: boolean;
}

/**
 * A special key pressed while typing in Insert or Replace mode: "<BS>", "<C-w>", "<C-u>", "<C-r>", "<Left>", "<CR>",
 * and "<Esc>", which comes just before the command event that it ends.
 */
export interface InsertKeyEvent {
  type: "insert-key";
  key: VimKey;
  /** The register after <C-r>, else null. */
  arg: string | null;
  replayed: boolean;
}

export type VimEvent = CommandEvent | InsertKeyEvent | { type: "mode"; from: Mode; to: Mode };

export interface Pressed {
  state: VimState;
  events: VimEvent[];
}
