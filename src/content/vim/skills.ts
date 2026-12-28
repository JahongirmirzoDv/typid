/**
 * Every command the Vim course teaches, in the order it is taught. The lessons,
 * the command list, reviews, tips and the learner's own map of commands all read
 * this list. Ids are stored with a learner's progress: never rename or reuse one.
 */
import type { SkillKind, SkillLevel, SkillMatch, VimLight, VimSkill } from "./types";

type Extra = Pick<VimSkill, "cards" | "browserKey" | "refused" | "lights">;

function skill(
  id: string,
  keys: string,
  sample: string,
  name: string,
  does: string,
  kind: SkillKind,
  level: SkillLevel,
  match: readonly SkillMatch[] | null,
  extra: Extra = {},
): VimSkill {
  return { id, keys, sample, name, does, kind, level, ...(match ? { match } : {}), ...extra };
}

/** Taught with cards. `refused`: what the box answers with the name of the unit that explains it. */
const cards = (...refused: string[]): Extra => ({ cards: true, refused });
/** Used all the time and never a choice between two ways, so there is no Choose light. */
const noChoice: Extra = { lights: ["know", "do"] };
/** Nothing in the text shows that it was used. */
const knowOnly: Extra = { lights: ["know"] };
const ANY_MOVE = ["w", "b", "e", "W", "B", "E", "ge", "0", "^", "$", "h", "l", "}", "{"] as const;
const LINE_MOVES = ["j", "k", "G", "gg"] as const;
/** A ":s" line up to its first delimiter, which is group 1: ranges first, then the s. */
const S_LINE = String.raw`^(?:[%\d.,$+\-]|'[a-z<>])*s([^\w\s])`;
const S_PART = String.raw`(?:\\.|(?!\1)[^\\])*`;

export const VIM_SKILLS: readonly VimSkill[] = [
  // ---------------------------------------------------------------- start
  skill("esc", "Esc", "ix<Esc>", "Back to Normal mode", "Takes you back to Normal mode from any other mode.", "mode", "essential", [{ insert: "<Esc>" }, { name: "<Esc>", visual: true }], noChoice),
  skill("insert", "i", "ix<Esc>", "Type before the cursor", "Starts typing in front of the character under the cursor.", "mode", "essential", [{ operator: null, name: "i" }], noChoice),
  skill("hjkl", "h j k l", "ljhk", "Step by step", "Moves one step left, down, up or right.", "move", "essential", [{ operator: null, name: ["h", "j", "k", "l"] }], noChoice),
  skill("delete-char", "x", "x", "Delete a character", "Deletes the character under the cursor.", "edit", "essential", [{ name: "x" }]),
  skill("append", "a", "as<Esc>", "Type after the cursor", "Starts typing after the character under the cursor.", "mode", "essential", [{ operator: null, name: "a" }]),
  skill("undo", "u", "xu", "Undo", "Takes back the last change.", "edit", "essential", [{ name: "u" }], noChoice),
  skill("cancel", "Esc", "2d<Esc>", "Cancel a command", "Drops a command you started but do not want.", "mode", "essential", [{ name: "<Esc>", visual: false }], noChoice),
  skill("redo", "Ctrl-r", "xu<C-r>", "Redo", "Brings back a change you took back.", "edit", "essential", [{ name: "<C-r>" }], noChoice),
  skill("open-below", "o", "os<Esc>", "New line below", "Opens an empty line under this one and starts typing.", "mode", "essential", [{ operator: null, name: "o", visual: false }]),
  skill("delete-line", "dd", "dd", "Delete the line", "Deletes the whole line, and keeps it ready to paste.", "operator", "essential", [{ operator: "d", name: "line" }]),
  skill("paste", "p", "ddp", "Paste after", "Puts back what you deleted or copied: whole lines under this one, a word after the cursor.", "register", "essential", [{ operator: null, name: "p" }]),
  skill("save-quit", ":w  :q  :wq  :q!", ":wq<CR>", "Save and leave", "Saves the file, leaves Vim, does both, or leaves without saving.", "ex", "essential", [{ name: [":w", ":q", ":wq", ":x", "ZZ", "ZQ"] }], noChoice),
  skill("change-word", "ciw", "ciwx<Esc>", "Change a word", "Deletes the whole word you are in and lets you type a new one.", "object", "essential", [{ operator: "c", name: "iw" }]),
  skill("dot", ".", ".", "Do it again", "Repeats your last change, wherever the cursor is now.", "edit", "essential", [{ name: "." }]),

  // ---------------------------------------------------------------- move
  skill("word-forward", "w", "w", "Next word", "Jumps to the start of the next word.", "move", "essential", [{ operator: null, name: "w" }]),
  skill("word-back", "b", "b", "Word back", "Jumps back to the start of a word.", "move", "essential", [{ operator: null, name: "b" }]),
  skill("word-end", "e", "e", "End of word", "Jumps to the last letter of a word.", "move", "essential", [{ operator: null, name: "e" }]),
  skill("line-start", "0", "0", "Start of line", "Jumps to the first column of the line.", "move", "essential", [{ operator: null, name: "0" }]),
  skill("line-end", "$", "$", "End of line", "Jumps to the last character of the line.", "move", "essential", [{ operator: null, name: "$" }]),
  skill("line-text", "^", "^", "First letter of line", "Jumps to the first character that is not a space.", "move", "essential", [{ operator: null, name: "^" }]),
  skill("count-move", "3w  5j", "3w", "Move many at once", "A number in front of a move repeats it.", "move", "essential", [{ operator: null, name: ["w", "b", "e", "j", "k", "h", "l", "W", "B", "E", "}", "{", "<CR>", "+", "-"], counted: true }]),
  skill("big-words", "W B E", "WBE", "Big words", "Like w b e, but only spaces end a word.", "move", "common", [{ operator: null, name: ["W", "B", "E"] }]),
  skill("word-end-back", "ge", "ge", "End of the word before", "Jumps back to the last letter of the word before.", "move", "expert", [{ operator: null, name: "ge" }]),
  skill("file-ends", "gg  G", "ggG", "Top and bottom", "Jumps to the first or the last line.", "move", "essential", [{ operator: null, name: ["gg", "G"], counted: false }]),
  skill("go-to-line", "12G", "12G", "Go to a line", "Jumps to the line with that number.", "move", "essential", [{ operator: null, name: ["G", "gg"], counted: true }, { name: ":" }]),
  skill("paragraph-move", "{  }", "}{", "By paragraph", "Jumps to the empty line before or after a block of text.", "move", "common", [{ operator: null, name: ["{", "}"] }]),
  skill("search", "/text", "/the<CR>", "Search", "Jumps to the next place where the text stands.", "search", "essential", [{ operator: null, name: "/" }]),
  skill("search-next", "n  N", "/the<CR>nN", "Next match, match before", "Goes on to the next match, or back to the one before.", "search", "essential", [{ operator: null, name: ["n", "N"] }]),
  skill("half-page", "Ctrl-d  Ctrl-u", "<C-d><C-u>", "Half a screen", "Moves half a screen down or up.", "move", "essential", [{ name: ["<C-d>", "<C-u>"] }]),

  // ---------------------------------------------------------------- type
  skill("append-line", "A", "Ax<Esc>", "Type at the end", "Jumps to the end of the line and starts typing.", "mode", "essential", [{ operator: null, name: "A" }]),
  skill("insert-line", "I", "Ix<Esc>", "Type at the start", "Jumps to the first letter of the line and starts typing.", "mode", "essential", [{ operator: null, name: "I" }]),
  skill("open-above", "O", "Os<Esc>", "New line above", "Opens an empty line above this one and starts typing.", "mode", "essential", [{ operator: null, name: "O", visual: false }]),
  skill("replace-char", "r{char}", "rx", "Swap one character", "Puts another character in place of this one. You stay in Normal mode.", "edit", "essential", [{ operator: null, name: "r" }]),
  skill("substitute-char", "s", "sx<Esc>", "Replace and type", "Deletes one character and starts typing.", "edit", "common", [{ operator: null, name: "s" }]),
  skill("replace-mode", "R", "Rx<Esc>", "Type over", "Every letter you type takes the place of the one that was there.", "mode", "expert", [{ operator: null, name: "R" }]),
  skill("insert-delete-word", "Ctrl-w (typing)", "ione two<C-w>", "Delete a word", "While typing, deletes the word before the cursor.", "edit", "common", [{ insert: "<C-w>" }], { browserKey: true }),
  skill("insert-delete-line", "Ctrl-u (typing)", "ione two<C-u>", "Delete the line", "While typing, deletes what you typed on this line.", "edit", "common", [{ insert: "<C-u>" }]),

  // ---------------------------------------------------------------- grammar
  skill("delete-move", "d + move", "dw", "Delete over a move", "Deletes from the cursor to where the move goes: dw, de, db, d0, d}.", "operator", "essential", [{ operator: "d", name: ANY_MOVE }]),
  skill("delete-to-end", "D", "D", "Delete to the end", "Deletes from the cursor to the end of the line.", "operator", "essential", [{ name: "D" }, { operator: "d", name: "$" }]),
  skill("count-operator", "3dd  d2w", "3dd", "Do it to more", "A number makes an action reach further.", "operator", "essential", [{ operator: ["d", "c", "y", ">", "<"], counted: true }]),
  skill("delete-lines-move", "dj  dG  dgg", "dj", "Delete lines by moving", "With j, k, G or gg, whole lines go.", "operator", "common", [{ operator: "d", name: LINE_MOVES }]),
  skill("change-move", "c + move", "cwx<Esc>", "Change over a move", "Deletes over a move and starts typing: cw, cb, c0. cw keeps the space after the word.", "operator", "essential", [{ operator: "c", name: [...ANY_MOVE, ...LINE_MOVES] }]),
  skill("change-line", "cc", "ccx<Esc>", "Retype the line", "Empties the line, keeps its indent, and starts typing.", "operator", "essential", [{ operator: "c", name: "line" }, { name: "S" }]),
  skill("change-to-end", "C", "Cx<Esc>", "Change to the end", "Deletes to the end of the line and starts typing.", "operator", "essential", [{ name: "C" }, { operator: "c", name: "$" }]),
  skill("copy-line", "yy", "yy", "Copy the line", "Copies the whole line.", "operator", "essential", [{ operator: "y", name: "line" }, { name: "Y" }]),
  skill("copy-move", "y + move", "yw", "Copy over a move", "Copies from the cursor to where the move goes.", "operator", "essential", [{ operator: "y", name: [...ANY_MOVE, ...LINE_MOVES] }]),
  skill("paste-before", "P", "ywP", "Paste before", "Puts the text before the cursor, or whole lines above.", "register", "essential", [{ operator: null, name: "P" }]),
  skill("join", "J", "J", "Join lines", "Pulls the next line up onto this one, with one space between.", "edit", "common", [{ operator: null, name: "J" }, { operator: "J", name: "selection" }]),

  // ---------------------------------------------------------------- aim
  skill("find", "f{char}", "f,", "Jump onto a character", "Jumps forward onto the next one of that character in the line.", "move", "essential", [{ operator: null, name: "f" }]),
  skill("find-repeat", ";  ,", "f,;,", "Next one, one before", "Repeats the jump, or goes back the other way.", "move", "essential", [{ name: [";", ","] }]),
  skill("till", "t{char}", "t,", "Jump up to a character", "Stops just before the character.", "move", "essential", [{ operator: null, name: "t" }]),
  skill("find-back", "F{char}  T{char}", "F,", "Jump backwards", "Like f and t, towards the start of the line.", "move", "common", [{ operator: null, name: ["F", "T"] }]),
  skill("operate-find", "dt,  cf)  ct\"", "dt,", "Act up to a character", "Deletes or changes up to the character you name.", "operator", "essential", [{ operator: ["d", "c", "y"], name: ["f", "t", "F", "T"] }]),
  skill("match-pair", "%", "%", "The other bracket", "Jumps between the two brackets of a pair.", "move", "common", [{ operator: null, name: "%" }]),
  skill("operate-pair", "d%  c%", "d%", "Act on a pair", "Deletes or changes from one bracket to the other.", "operator", "common", [{ operator: ["d", "c", "y"], name: "%" }]),

  // ---------------------------------------------------------------- objects
  skill("inner-word", "diw  yiw", "diw", "Inside a word", "iw is the word you are in, from anywhere inside it.", "object", "essential", [{ operator: ["d", "y", "gu", "gU", "g~"], name: "iw" }]),
  skill("a-word", "daw", "daw", "A word and its space", "aw is the word with the space beside it.", "object", "essential", [{ name: "aw" }]),
  skill("inner-big-word", "diW  ciW", "diW", "Inside a big word", "iW is everything up to the next space.", "object", "common", [{ name: ["iW", "aW"] }]),
  skill("inner-quotes", "ci\"  ci'", "ci\"x<Esc>", "Inside quotes", "The text between the quotes, from inside them or from the start of the line before the first quote.", "object", "essential", [{ name: ["i\"", "i'", "i`"] }]),
  skill("a-quotes", "da\"", "da\"", "Quotes and all", "The text with its quotes and a space.", "object", "common", [{ name: ["a\"", "a'", "a`"] }]),
  skill("inner-parens", "ci(", "di(", "Inside brackets", "Everything between ( and ), over many lines too.", "object", "essential", [{ name: "i(" }]),
  skill("a-parens", "da(", "da(", "Brackets and all", "Everything between ( and ) with the brackets.", "object", "common", [{ name: "a(" }]),
  skill("square-angle", "ci[  ci<", "di[", "Square and angle brackets", "The same with [ ] and < >.", "object", "common", [{ name: ["i[", "a[", "i<", "a<"] }]),
  skill("inner-braces", "di{", "di{", "Inside a block", "Everything between { and }: whole lines when the block has more than one.", "object", "essential", [{ name: "i{" }]),
  skill("a-braces", "da{", "da{", "Block and all", "The lines between { and } with the braces.", "object", "common", [{ name: "a{" }]),
  skill("outer-object", "c2i(", "d2i(", "The next pair out", "A number picks the bracket pair around this one.", "object", "expert", [{ name: ["i(", "a(", "i{", "a{", "i[", "a["], counted: true }]),
  skill("paragraph-object", "dip  dap", "dap", "A paragraph", "ip is the block of lines, ap also takes the empty line after it.", "object", "essential", [{ name: ["ip", "ap"] }]),
  skill("sentence-object", "dis  das", "das", "A sentence", "is is one sentence, as also takes its space.", "object", "expert", [{ name: ["is", "as"] }]),
  skill("tag-object", "dit  cit", "dit", "Inside a tag", "The text between an HTML tag and its end.", "object", "common", [{ name: ["it", "at"] }]),
  skill("indent-line", ">>  <<", ">>", "Move a line in or out", "Moves the line one step to the right or left.", "operator", "essential", [{ operator: [">", "<"], name: "line" }]),
  skill("indent-object", ">ip  >i{", ">ip", "Move a block in or out", "Moves all lines of a thing.", "operator", "common", [{ operator: [">", "<"], name: ["ip", "ap", "i{", "a{", "i(", "a(", "it", "j", "k", "G", "}", "{", "selection"] }]),
  skill("auto-indent", "=ip  gg=G", "=ip", "Tidy the indent", "Lets Vim set the indent by its rules for that kind of file.", "operator", "common", null, cards("=")),

  // ---------------------------------------------------------------- search
  skill("settings", "vimrc  :set", ":set number<CR>", "Your own settings", "A small file that Vim reads each time it starts.", "app", "essential", null, cards()),
  skill("star", "*  #", "*", "This word again", "Jumps to the next place with the word under the cursor. # goes to the place before.", "search", "essential", [{ operator: null, name: ["*", "#"] }]),
  skill("no-highlight", ":noh", ":noh<CR>", "Hide the matches", "Turns off the coloured matches until the next search.", "ex", "common", [{ name: ":noh" }], knowOnly),
  skill("search-back", "?text", "?the<CR>", "Search upwards", "Searches towards the top.", "search", "common", [{ operator: null, name: "?" }]),
  skill("operate-search", "d/text", "d/the<CR>", "Act up to a match", "Deletes or changes from here up to the text you name.", "search", "common", [{ operator: ["d", "c", "y"], name: ["/", "?", "n", "N"] }]),
  skill("change-match", "cgn", "/the<CR>cgnx<Esc>", "Change the next match", "Changes the next match. After it, the dot does the one after.", "search", "common", [{ operator: ["c", "d"], name: ["gn", "gN"] }]),
  skill("search-patterns", "^ $ . \\< \\>", "/^the<CR>", "Search by shape", "Signs that stand for a line's start or end, any character, or a word's edge.", "search", "common", [{ name: ["/", "?"], line: /^\^|\$$|\\[<>vcC+=?{]|\.\*|\[[^\]]+\]/ }]),

  // ---------------------------------------------------------------- visual
  skill("visual", "v", "v", "Select characters", "Starts a selection that grows as you move.", "visual", "essential", [{ operator: null, name: "v" }]),
  skill("visual-lines", "V", "V", "Select lines", "Selects whole lines.", "visual", "essential", [{ operator: null, name: "V" }]),
  skill("visual-act", "v…d  v…c", "ved", "Act on a selection", "One key does something to all that is selected.", "visual", "essential", [{ name: "selection" }]),
  skill("visual-object", "vip  vi(", "vip", "Select a thing", "Selects a word, a paragraph or what is in brackets.", "visual", "common", [{ operator: null, visual: true, name: ["iw", "aw", "iW", "aW", "ip", "ap", "i(", "a(", "i{", "a{", "i[", "a[", "i<", "a<", "i\"", "a\"", "i'", "a'", "i`", "a`", "it", "at", "is", "as"] }]),
  skill("visual-swap-end", "o (selecting)", "vo", "The other end", "Jumps to the other end of the selection, to make that side longer.", "visual", "common", [{ name: "o", visual: true }]),
  skill("reselect", "gv", "ve<Esc>gv", "Select it again", "Selects the last selection once more.", "visual", "common", [{ name: "gv" }]),
  skill("block", "Ctrl-v", "<C-v>", "Select a column", "Selects a box over many lines. Where Ctrl-v pastes, use Ctrl-q.", "visual", "common", [{ operator: null, name: "<C-v>" }]),
  skill("block-insert", "Ctrl-v … I", "<C-v>jIx<Esc>", "Type on many lines", "Types the same text in front of every line of the box.", "visual", "common", [{ operator: "I", name: "selection" }]),
  skill("block-append", "Ctrl-v … $A", "<C-v>j$Ax<Esc>", "Type at many ends", "Types the same text at the end of every line of the box.", "visual", "common", [{ operator: "A", name: "selection" }]),

  // ---------------------------------------------------------------- registers
  skill("yank-register", "\"0p", "yw\"0p", "Your last copy", "Pastes what you copied last, even after deleting something.", "register", "essential", [{ register: "0" }]),
  skill("visual-paste", "P  p (selecting)", "ywviwP", "Paste over", "Puts your copy in place of the selection. P keeps your copy. p takes the replaced text instead, and that is how two things swap.", "register", "common", [{ operator: ["p", "P"], name: "selection" }]),
  skill("black-hole", "\"_d", "\"_dd", "Delete for good", "Deletes without touching what you copied.", "register", "common", [{ register: "_" }]),
  skill("named-register", "\"ay  \"ap", "\"ayy", "Slots with names", "Twenty-six places to keep text, from a to z.", "register", "common", [{ register: "named" }]),
  skill("append-register", "\"Ay", "\"Ayy", "Add to a slot", "A capital letter adds to what the slot holds.", "register", "expert", [{ register: "append" }]),
  skill("show-registers", ":reg", ":reg<CR>", "See the slots", "Shows what every slot holds.", "ex", "common", [{ name: ":reg" }], knowOnly),
  skill("insert-register", "Ctrl-r 0 (typing)", "ywA<C-r>0<Esc>", "Paste while typing", "While typing, puts in what a slot holds.", "register", "common", [{ insert: "<C-r>" }]),
  skill("clipboard", "\"+y  \"+p", "\"+yy", "The computer's clipboard", "Copies to other programs and pastes from them.", "register", "essential", [{ register: "+" }]),

  // ---------------------------------------------------------------- travel
  skill("full-page", "Ctrl-f  Ctrl-b", "<C-f><C-b>", "A whole screen", "Moves a whole screen down or up.", "move", "common", [{ name: ["<C-f>", "<C-b>"] }]),
  skill("scroll-to", "zz  zt  zb", "zz", "Bring the line here", "Puts your line in the middle, at the top or at the bottom of the screen.", "move", "common", [{ name: ["zz", "zt", "zb"] }]),
  skill("screen-lines", "H  M  L", "HML", "Top, middle, bottom", "Jumps to the top, the middle or the bottom line on the screen.", "move", "common", [{ operator: null, name: ["H", "M", "L"] }]),
  skill("jump-back", "Ctrl-o  Ctrl-i", "G<C-o><C-i>", "Back where you were", "Goes back through your jumps, and forward again.", "move", "essential", [{ name: ["<C-o>", "<C-i>"] }]),
  skill("last-jump", "``", "G``", "Before the last jump", "Goes back to where you were before you jumped. Again: back to here.", "move", "common", [{ name: ["`", "'"], line: /^[`']$/ }]),
  skill("marks", "ma  `a  'a", "maj`a", "Leave a mark", "Marks a place with a letter, and jumps back to it.", "move", "common", [{ name: ["m", "`", "'"], line: /^[a-z]$/ }]),
  skill("last-change", "g;  gi", "xg;", "Back to your last change", "g; goes to the place, gi also starts typing there.", "move", "common", [{ name: ["g;", "g,", "gi"] }]),

  // ---------------------------------------------------------------- shape
  skill("toggle-case", "~", "~", "Small or capital", "Swaps small and capital for one letter and steps on.", "edit", "common", [{ operator: null, name: "~" }, { operator: "g~", name: "selection" }]),
  skill("case-operator", "gU  gu + thing", "gUiw", "Make it all capitals", "gU makes capitals, gu makes small letters, over a move or a thing.", "operator", "common", [{ operator: ["gu", "gU", "g~"] }]),
  skill("count-up", "Ctrl-a  Ctrl-x", "<C-a>", "Count up and down", "Adds one to the number under the cursor or the next one on the line, or takes one away.", "edit", "common", [{ operator: null, name: ["<C-a>", "<C-x>"] }, { operator: ["<C-a>", "<C-x>"], name: "selection" }]),
  skill("count-list", "g Ctrl-a (selecting)", "VGg<C-a>", "Number a list", "Adds 1 to the first line, 2 to the next, 3 to the one after: a column of 0s becomes 1, 2, 3.", "visual", "expert", [{ operator: ["g<C-a>", "g<C-x>"], name: "selection" }]),
  skill("format-text", "gqip", "gqip", "Break long lines", "Breaks a paragraph into lines that fit the width.", "operator", "common", null, cards("gq", "gw")),

  // ---------------------------------------------------------------- ex
  skill("substitute", ":s/old/new/", ":s/a/b/<CR>", "Swap on this line", "Puts new text in place of the first match on the line.", "ex", "essential", [{ name: ":s" }]),
  skill("substitute-flag-g", ":s/old/new/g", ":s/a/b/g<CR>", "Every one on the line", "With g at the end, every match on the line changes.", "ex", "essential", [{ name: ":s", line: new RegExp(`${S_LINE}${S_PART}\\1${S_PART}\\1[&ceinp]*g`) }]),
  skill("substitute-all", ":%s/old/new/g", ":%s/a/b/g<CR>", "In the whole file", "% stands for all lines.", "ex", "essential", [{ name: ":s", line: /^%/ }]),
  skill("ranges", ":3,8s  :.,$d", ":3,8d<CR>", "Choose the lines", "Two line numbers say from where to where. A dot is this line and $ the last.", "ex", "essential", [{ name: [":s", ":d", ":m", ":t", ":norm", ":sort", ":w", ":y", ":g", ":v", ":j", ":>", ":<"], line: /^(?!'<,'>)(?:[\d.$+-]|'[a-z])*[,;]/ }]),
  skill("range-selection", ":'<,'>s", "V:s/a/b/<CR>", "Only the selected lines", "Select lines, press : and Vim fills in the range.", "ex", "common", [{ line: /^'<,'>/ }]),
  skill("substitute-flags", "flags c and i", ":%s/a/b/gc<CR>", "Ask first, or any case", "c asks at every match, i takes small and capital letters alike.", "ex", "common", null, cards()),
  skill("substitute-groups", "\\(…\\) \\1 & \\r", ":s/a/&&/<CR>", "Use what matched", "& puts back all that matched, \\1 the part in the first brackets, \\r starts a new line.", "ex", "common", [{ name: ":s", line: new RegExp(`${S_LINE}${S_PART}\\1${String.raw`(?:\\[^\dr]|(?!\1)[^\\&])*(?:&|\\[\dr])`}`) }]),
  skill("repeat-ex", "&  @:", ":s/a/b/<CR>j@:", "That line command again", "@: runs the last : command again, & the last swap on this line.", "ex", "common", [{ name: ["&", "g&", ":&"] }, { name: "@", line: /^:$/ }]),
  skill("global", ":g/text/d", ":g/a/d<CR>", "On every line with it", "Runs a command on all lines that hold the text.", "ex", "common", [{ name: ":g" }]),
  skill("global-not", ":v/text/d", ":v/a/d<CR>", "On every line without it", "Runs a command on all lines that do not hold the text.", "ex", "common", [{ name: ":v" }]),
  skill("normal", ":norm A;", ":%norm A;<CR>", "Press keys on many lines", "Presses the same Normal keys on every line you name.", "ex", "expert", [{ name: ":norm" }, { name: [":g", ":v"], line: /^[^gv]*(?:g!?|v)([^\w\s])(?:\\.|(?!\1)[^\\])*\1\s*norm/ }]),
  skill("move-copy-lines", ":m  :t", ":m0<CR>", "Move and copy lines", ":m moves lines to under the line you name, :t copies them.", "ex", "common", [{ name: [":m", ":t"] }]),
  skill("sort", ":sort", ":sort<CR>", "Sort lines", "Puts lines in order. With u it drops doubles, with n it goes by number.", "ex", "common", [{ name: ":sort" }]),
  skill("shell-filter", ":%!sort", ":%!sort<CR>", "Through another program", "Sends lines through a program and puts back what it answers.", "ex", "expert", null, cards("!", ":!")),

  // ---------------------------------------------------------------- macros
  skill("record", "qa … q", "qaq", "Record your keys", "Keeps everything you press until you press q again.", "macro", "common", [{ name: "q", line: /^[a-z0-9]$/ }]),
  skill("play", "@a  @@", "qaxq@a", "Play them", "Presses all those keys for you. @@ plays the last one again.", "macro", "common", [{ name: "@", line: /^[a-z@]$/ }]),
  skill("play-count", "5@a", "qaxq3@a", "Play many times", "Plays it again and again, and stops by itself when a step fails.", "macro", "common", [{ name: "@", counted: true }]),
  skill("macro-recipe", "0 … j", "qa0xjq2@a", "A recording that always works", "Start at a fixed place, move by words and searches, end on the next line.", "macro", "common", [{ name: "@", proof: true }]),
  skill("macro-lines", ":'<,'>norm @a", "qaxq:%norm @a<CR>", "Play on every line", "Plays it once on each line you name, also when one of them fails.", "macro", "expert", [{ name: [":norm", ":g", ":v"], line: /norm(?:al)?!?\s+\d*@[a-z@]$/ }]),
  skill("macro-append", "qA … q", "qaxqqAxq", "Add to a recording", "A capital letter adds more keys at its end.", "macro", "expert", [{ name: "q", line: /^[A-Z]$/ }]),

  // ---------------------------------------------------------------- master
  skill("files", ":e  :ls  :b", ":e notes.txt<CR>", "Open and switch files", "Opens a file, lists the open ones, and goes to one of them.", "app", "essential", null, cards(":e", ":ls", ":b", ":bn", ":bp", ":bd", ":r")),
  skill("last-file", "Ctrl-^", "<C-^>", "The file before", "Flips between this file and the one before.", "app", "common", null, cards("<C-^>")),
  skill("windows", ":sp  :vs  Ctrl-w", ":vs<CR>", "Split the screen", "Shows two places or two files at once, and moves between them.", "app", "common", null, { ...cards("<C-w>", ":sp", ":vs", ":split", ":vsplit"), browserKey: true }),
  skill("help", ":h", ":h iw<CR>", "Ask Vim itself", "Opens the manual at the command you name.", "app", "essential", null, cards(":h", ":help")),
  skill("complete", "Ctrl-n (typing)", "<C-n>", "Finish the word", "While typing, offers words that are already in the file.", "app", "common", null, { ...cards("<C-n>", "<C-p>"), browserKey: true }),
  skill("folds", "za  zR  zM", "za", "Fold text away", "Hides the lines of a block, and shows them again.", "app", "expert", null, cards("za", "zo", "zc", "zR", "zM", "zf")),
  skill("many-files", ":vimgrep  :cdo", ":cdo s/a/b/<CR>", "Change many files", "Finds a text in many files and runs a command at each place.", "app", "expert", null, cards(":vimgrep", ":cdo", ":cnext", ":copen")),
];

const BY_ID: ReadonlyMap<string, VimSkill> = new Map(VIM_SKILLS.map((s) => [s.id, s]));

export function vimSkill(id: string): VimSkill | undefined {
  return BY_ID.get(id);
}

/** What a learner can show for a command (docs/VIM.md, "What Typid knows about a command"). */
export function lightsOf(skill: VimSkill): readonly VimLight[] {
  if (skill.cards || skill.browserKey) return ["know"];
  return skill.lights ?? ["know", "do", "choose"];
}
