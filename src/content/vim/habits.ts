/**
 * Slow ways that nearly everybody falls into, and the command that does it better.
 * The coach names them after a task, the unit "Drop the slow habits" and the practice
 * mode "Drop the slow way" train them. Ids are stored with a learner's notes: never
 * rename or reuse one.
 */
export interface VimHabit {
  id: string;
  /** "Many small steps along the line" */
  name: string;
  /** What it looks like in keys, for the list: "llllll". */
  slow: string;
  /** The better way in keys: "w  f,". */
  better: string;
  /** The skills that replace it, best first. The coach speaks only when one of them has been met. */
  skills: readonly string[];
  /** One plain sentence with what to do instead. */
  say: string;
  /**
   * What the coach says instead of `say` when it shows the short way for a task: one sentence for each command that way
   * may use, the first that fits. It names no other command, so that a learner finds it in the keys below. Left out:
   * `say`, for each of `skills`.
   */
  ways?: Readonly<Record<string, string>>;
}

/** The same sentence for several commands. */
const each = (say: string, ...skills: string[]): Record<string, string> => Object.fromEntries(skills.map((id) => [id, say]));

const FIND = "`f` and a letter jumps right onto that letter.";
const TILL = "`t` and a letter jumps to just before that letter.";
const FIND_BACK = "You can jump back to a letter at once, too.";
const SEARCH = "`/` and a bit of the text takes you there at once.";
const COUNT = "A number in front of a move does all the steps at once.";
const LINE_END = "`$` takes you to the end of the line at once.";
const LINE_START = "`0` takes you to the start of the line at once.";
const CIW = "`ciw` takes the whole word, from anywhere inside it, and lets you type the new one.";
const COLON = "One line that starts with a colon swaps the text, wherever it stands.";
const BRACKET = "One key jumps to the other bracket of the pair.";
const BRACKETS = "You can take all that is between the brackets at once.";
const NEXT_MATCH = "One key takes you to the next match of your search.";

const ALONG_THE_LINE = {
  find: FIND,
  till: TILL,
  "find-back": FIND_BACK,
  "word-forward": "`w` jumps a whole word at a time.",
  "word-back": "`b` jumps back a whole word at a time.",
  "word-end": "`e` jumps to the end of the word at once.",
  "word-end-back": "`ge` jumps back to the end of the word before.",
  "big-words": "Big words end only at a space, so one jump takes you further.",
  "line-end": LINE_END,
  "line-start": LINE_START,
  "line-text": "`^` takes you to the first letter of the line at once.",
  "append-line": "`A` jumps to the end of the line and starts typing.",
  "insert-line": "`I` jumps to the start of the line and starts typing.",
  "match-pair": BRACKET,
  search: SEARCH,
  "search-next": NEXT_MATCH,
  star: "One key takes you to the next place with the same word.",
  "count-move": COUNT,
  "change-word": CIW,
  "change-match": "`cgn` finds the next match by itself and changes it.",
  substitute: COLON,
};

const UP_AND_DOWN = {
  "go-to-line": "The number of the line and `G` take you there at once.",
  "file-ends": "One jump takes you to the top or the bottom of the text.",
  "paragraph-move": "You can jump over a whole block of lines at once.",
  "match-pair": BRACKET,
  search: SEARCH,
  "search-next": NEXT_MATCH,
  "half-page": "You can move half a screen at once.",
  "full-page": "You can move a whole screen at once.",
  "screen-lines": "One key takes you to the top, the middle or the bottom of the screen.",
  "jump-back": "One key takes you back to where you were.",
  "last-jump": "You can go back to where you were before the jump.",
  marks: "Leave a mark, and you can come back to it at once.",
  "last-change": "You can go back to your last change at once.",
  "count-move": COUNT,
};

const WHOLE_PIECE = {
  "case-operator": "You can make capitals or small letters without typing the word again.",
  "change-word": CIW,
  "inner-word": "`iw` is the whole word, from anywhere inside it.",
  "a-word": "`aw` is the whole word with its space, from anywhere inside it.",
  "inner-big-word": "You can take everything up to the next space at once.",
  "inner-quotes": "You can take all that is between the quotes at once.",
  "a-quotes": "You can take the quotes and all that is in them at once.",
  ...each(BRACKETS, "inner-parens", "square-angle", "inner-braces"),
  ...each("You can take the brackets and all that is in them at once.", "a-parens", "a-braces", "operate-pair"),
  "sentence-object": "You can take the whole sentence at once.",
  "tag-object": "You can take all that is inside the tag at once.",
  "operate-find": "Name the letter where the piece ends, and the whole piece goes at once.",
  "delete-to-end": "You can delete the rest of the line at once.",
  "change-to-end": "You can change the rest of the line at once.",
  "change-line": "You can empty the whole line and type at once.",
  "change-move": "`c` and a move deletes the whole piece and lets you type at once.",
  "delete-move": "`d` and a move deletes the whole piece at once.",
  "visual-act": "Select the whole piece first. Then one key does it to all of it.",
  substitute: COLON,
};

const C_TYPES = "`c` deletes and lets you type at once, and one dot repeats both.";
/** A named thing needs no selection first. */
const NAMED_THINGS = [
  "change-word", "inner-word", "a-word", "inner-big-word", "inner-quotes", "a-quotes", "inner-parens", "a-parens", "square-angle",
  "inner-braces", "a-braces", "paragraph-object", "sentence-object", "tag-object", "case-operator",
];

export const VIM_HABITS: readonly VimHabit[] = [
  { id: "steps-sideways", name: "Many small steps along the line", slow: "llllll", better: "w  b  f{char}", skills: ["word-forward", "word-back", "find", "line-end"], say: "Jump by words with w and b, or name the letter you want with f.", ways: ALONG_THE_LINE },
  { id: "steps-down", name: "Many small steps up or down", slow: "jjjjjj", better: "6j  }  /text", skills: ["count-move", "paragraph-move", "search", "go-to-line"], say: "Put a number in front, jump over the block with }, or search for what you see there.", ways: UP_AND_DOWN },
  { id: "arrow-keys", name: "Arrow keys in Normal mode", slow: "→ → ↓", better: "h j k l", skills: ["hjkl"], say: "h j k l do the same, and your hand stays at home." },
  { id: "arrows-typing", name: "Arrow keys while typing", slow: "i … ← ← ←", better: "Esc b", skills: ["esc", "word-back"], say: "Go back to Normal mode first. There every move is one key." },
  { id: "many-words", name: "The same word move again and again", slow: "wwwwww", better: "6w  f{char}  /text", skills: ["find", "count-move", "search"], say: "Aim at the place itself with f and its letter, or put a number in front.", ways: { find: FIND, till: TILL, "find-back": FIND_BACK, "line-end": LINE_END, "line-start": LINE_START, search: SEARCH, "count-move": COUNT } },
  { id: "delete-one-by-one", name: "Deleting letter by letter", slow: "xxxxxx", better: "dw  daw  dt{char}", skills: ["delete-move", "a-word", "operate-find"], say: "Delete the whole word with dw, or up to a letter with dt.", ways: WHOLE_PIECE },
  { id: "lines-one-by-one", name: "Deleting line by line", slow: "dddddddd", better: "4dd  dap", skills: ["count-operator", "paragraph-object"], say: "Put a number in front of dd, or delete the whole block with dap.", ways: { "count-operator": "A number in front takes all the lines at once.", "delete-lines-move": "`d` and a move down or up takes all the lines at once.", "paragraph-object": "You can take the whole block of lines at once.", global: "One line with `:g` deletes every line that has the text." } },
  { id: "backspace-typing", name: "Holding Backspace while typing", slow: "⌫ ⌫ ⌫ ⌫ ⌫ ⌫", better: "Ctrl-w  Ctrl-u", skills: ["insert-delete-word", "insert-delete-line"], say: "Ctrl-w deletes the whole word you typed, Ctrl-u all of it. In a browser, press Ctrl-Backspace for Ctrl-w.", ways: { "insert-delete-word": "`Ctrl-w` deletes the whole word you typed. In a browser, press Ctrl-Backspace.", "insert-delete-line": "`Ctrl-u` deletes all that you typed on this line." } },
  { id: "end-then-append", name: "To the end, then typing", slow: "$a", better: "A", skills: ["append-line"], say: "A goes to the end of the line and starts typing, in one key." },
  { id: "start-then-insert", name: "To the start, then typing", slow: "^i  0i", better: "I", skills: ["insert-line"], say: "I goes to the first letter of the line and starts typing, in one key." },
  { id: "end-then-enter", name: "To the end, then Enter", slow: "A Enter", better: "o", skills: ["open-below"], say: "o opens a new line below from anywhere in the line." },
  { id: "up-then-open", name: "Up a line, then a new one below", slow: "ko", better: "O", skills: ["open-above"], say: "O opens a new line above." },
  { id: "delete-then-insert", name: "Deleting, then typing", slow: "dwi  diwi", better: "cw  ciw", skills: ["change-move", "change-word"], say: "c deletes and lets you type at once, and one dot repeats both.", ways: { ...each(C_TYPES, "change-word", "change-move", "change-line"), "change-to-end": "`C` deletes to the end of the line and lets you type at once." } },
  { id: "delete-end-append", name: "Deleting to the end, then typing", slow: "Da  d$a", better: "C", skills: ["change-to-end"], say: "C deletes to the end of the line and lets you type at once." },
  { id: "back-then-word", name: "To the start of the word first", slow: "bcw  bdw", better: "ciw  diw", skills: ["change-word", "inner-word"], say: "iw is the whole word from anywhere inside it. No need to go to its start.", ways: { "change-word": CIW, "inner-word": WHOLE_PIECE["inner-word"], "a-word": WHOLE_PIECE["a-word"] } },
  { id: "find-same-again", name: "The same jump typed again", slow: "f,f,f,", better: "f,;;", skills: ["find-repeat"], say: "; repeats the jump." },
  { id: "find-then-back", name: "Onto the letter, then one step back", slow: "f,h", better: "t,", skills: ["till"], say: "t stops just before the letter." },
  { id: "select-then-act", name: "Selecting what has a name", slow: "viwd  vi\"c", better: "diw  ci\"", skills: ["inner-word", "inner-quotes", "inner-parens"], say: "Say it without selecting. Then the dot can repeat it for any length.", ways: each("Say it without selecting. Then the dot can repeat it for any length.", ...NAMED_THINGS) },
  { id: "lines-then-delete", name: "Selecting lines to delete them", slow: "Vjjd", better: "3dd", skills: ["count-operator", "delete-lines-move"], say: "A number with dd, or dj, does it without selecting.", ways: { "count-operator": "A number in front takes all the lines, without selecting them.", "delete-lines-move": "`d` and a move down or up takes whole lines, without selecting them.", "paragraph-object": "You can take the whole block of lines without selecting it." } },
  { id: "same-change-again", name: "The same change typed again", slow: "ciwnew Esc … ciwnew Esc", better: "ciwnew Esc … .", skills: ["dot"], say: "The dot makes your last change again.", ways: { dot: "The dot makes your last change again.", "block-insert": "You can type the same text on many lines at once.", "substitute-all": "When every place changes, one line does them all." } },
  { id: "same-change-many", name: "Many dots in a row", slow: "n.n.n.n.n.", better: ":%s/old/new/g", skills: ["substitute-all"], say: "When every place changes, one line does them all." },
  { id: "undo-too-far", name: "Typing back what was undone", slow: "uuuu …", better: "Ctrl-r", skills: ["redo"], say: "Ctrl-r brings back what one u too many took away." },
  { id: "type-the-search", name: "Typing the word you are on", slow: "/total Enter", better: "*", skills: ["star"], say: "* searches for the word under the cursor.", ways: { star: "One key searches for the word you are on." } },
  { id: "lost-copy", name: "Copying again after a delete", slow: "dd … yy again", better: "\"0p", skills: ["yank-register"], say: "Your last copy is still in slot 0: \"0p pastes it." },
];

const BY_ID: ReadonlyMap<string, VimHabit> = new Map(VIM_HABITS.map((h) => [h.id, h]));

export function vimHabit(id: string): VimHabit | undefined {
  return BY_ID.get(id);
}

/** What the coach says for each command that a short way may use, the best first. */
export function waysOf(habit: VimHabit): readonly (readonly [skill: string, say: string])[] {
  return habit.ways ? Object.entries(habit.ways) : habit.skills.map((id) => [id, habit.say]);
}
