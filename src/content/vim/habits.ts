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
}

export const VIM_HABITS: readonly VimHabit[] = [
  { id: "steps-sideways", name: "Many small steps along the line", slow: "llllll", better: "w  e  f{char}", skills: ["word-forward", "word-back", "find", "line-end"], say: "Jump by words with w and b, or name the letter you want with f." },
  { id: "steps-down", name: "Many small steps up or down", slow: "jjjjjj", better: "6j  }  /text", skills: ["count-move", "paragraph-move", "search", "go-to-line"], say: "Put a number in front, jump over the block with }, or search for what you see there." },
  { id: "arrow-keys", name: "Arrow keys in Normal mode", slow: "→ → ↓", better: "h j k l", skills: ["hjkl"], say: "h j k l do the same, and your hand stays at home." },
  { id: "arrows-typing", name: "Arrow keys while typing", slow: "i … ← ← ←", better: "Esc b", skills: ["esc", "word-back"], say: "Go back to Normal mode first. There every move is one key." },
  { id: "many-words", name: "The same word move again and again", slow: "wwwwww", better: "6w  f{char}  /text", skills: ["find", "count-move", "search"], say: "Aim at the place itself with f and its letter, or put a number in front." },
  { id: "delete-one-by-one", name: "Deleting letter by letter", slow: "xxxxxx", better: "dw  daw  dt{char}", skills: ["delete-move", "a-word", "operate-find"], say: "Delete the whole word with dw, or up to a letter with dt." },
  { id: "lines-one-by-one", name: "Deleting line by line", slow: "dddddddd", better: "4dd  dap", skills: ["count-operator", "paragraph-object"], say: "Put a number in front of dd, or delete the whole block with dap." },
  { id: "backspace-typing", name: "Holding Backspace while typing", slow: "⌫ ⌫ ⌫ ⌫ ⌫ ⌫", better: "Ctrl-w  Ctrl-u", skills: ["insert-delete-word", "insert-delete-line"], say: "Ctrl-w deletes the whole word you typed, Ctrl-u all of it. In a browser, press Ctrl-Backspace for Ctrl-w." },
  { id: "end-then-append", name: "To the end, then typing", slow: "$a", better: "A", skills: ["append-line"], say: "A goes to the end of the line and starts typing, in one key." },
  { id: "start-then-insert", name: "To the start, then typing", slow: "^i  0i", better: "I", skills: ["insert-line"], say: "I goes to the first letter of the line and starts typing, in one key." },
  { id: "end-then-enter", name: "To the end, then Enter", slow: "A Enter", better: "o", skills: ["open-below"], say: "o opens a new line below from anywhere in the line." },
  { id: "up-then-open", name: "Up a line, then a new one below", slow: "ko", better: "O", skills: ["open-above"], say: "O opens a new line above." },
  { id: "delete-then-insert", name: "Deleting, then typing", slow: "dwi  diwi", better: "cw  ciw", skills: ["change-move", "change-word"], say: "c deletes and lets you type at once, and one dot repeats both." },
  { id: "delete-end-append", name: "Deleting to the end, then typing", slow: "Da  d$a", better: "C", skills: ["change-to-end"], say: "C deletes to the end of the line and lets you type at once." },
  { id: "back-then-word", name: "To the start of the word first", slow: "bcw  bdw", better: "ciw  diw", skills: ["change-word", "inner-word"], say: "iw is the whole word from anywhere inside it. No need to go to its start." },
  { id: "find-same-again", name: "The same jump typed again", slow: "f,f,f,", better: "f,;;", skills: ["find-repeat"], say: "; repeats the jump." },
  { id: "find-then-back", name: "Onto the letter, then one step back", slow: "f,h", better: "t,", skills: ["till"], say: "t stops just before the letter." },
  { id: "select-then-act", name: "Selecting what has a name", slow: "viwd  vi\"c", better: "diw  ci\"", skills: ["inner-word", "inner-quotes", "inner-parens"], say: "Say it without selecting. Then the dot can repeat it for any length." },
  { id: "lines-then-delete", name: "Selecting lines to delete them", slow: "Vjjd", better: "3dd", skills: ["count-operator", "delete-lines-move"], say: "A number with dd, or dj, does it without selecting." },
  { id: "same-change-again", name: "The same change typed again", slow: "ciwnew Esc … ciwnew Esc", better: "ciwnew Esc … .", skills: ["dot"], say: "The dot makes your last change again." },
  { id: "same-change-many", name: "Many dots in a row", slow: "n.n.n.n.n.", better: ":%s/old/new/g", skills: ["substitute-all"], say: "When every place changes, one line does them all." },
  { id: "undo-too-far", name: "Typing back what was undone", slow: "uuuu …", better: "Ctrl-r", skills: ["redo"], say: "Ctrl-r brings back what one u too many took away." },
  { id: "type-the-search", name: "Typing the word you are on", slow: "/total Enter", better: "*", skills: ["star"], say: "* searches for the word under the cursor." },
  { id: "lost-copy", name: "Copying again after a delete", slow: "dd … yy again", better: "\"0p", skills: ["yank-register"], say: "Your last copy is still in slot 0: \"0p pastes it." },
];

const BY_ID: ReadonlyMap<string, VimHabit> = new Map(VIM_HABITS.map((h) => [h.id, h]));

export function vimHabit(id: string): VimHabit | undefined {
  return BY_ID.get(id);
}
