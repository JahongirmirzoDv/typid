/**
 * Plays random keys on random texts in real Vim and in the practice engine of `src/engine/vim/`, and prints the
 * shortest cases where the two do not agree.
 *
 *   node scripts/vim-fuzz.mjs                          20,000 cases, a seed for today
 *   node scripts/vim-fuzz.mjs --seed 7 --cases 5000    these
 *   node scripts/vim-fuzz.mjs visual ex                only these themes
 *   node scripts/vim-fuzz.mjs --show 30 --shrink 60    prints more of them, and takes 60 seconds to make them short
 *   node scripts/vim-fuzz.mjs --save                   keeps what it finds in golden/found.json
 *
 * It ends with code 1 when anything differs.
 *
 * KNOWN DIFFERENCES. The course never asks for these, and they are left out here (see `leftOut`):
 * - Commands that the engine refuses as unknown.
 * - A dot before any change: the judge's Vim has an empty g@ to repeat, which sets marks. The engine beeps, as a Vim
 *   that has just been opened.
 * - U before any change, for the same kind of reason: filling in the text was a change to the judge's Vim.
 * - Deleting in Replace mode in front of the place where the typing began: Vim may put back a letter that was replaced
 *   long ago, even in a case before.
 * - p over a selection from a register that holds nothing: the judge empties them by making them "no lines", and Vim
 *   then breaks the line where they would go.
 * - "+ where the " belongs to something else (t"+, or typed text): the judge plays "+ as "y, and the y would be a
 *   command or a letter.
 * - 3v before anything was done with a selection, and A on a v$ selection as the first such thing: Vim goes by numbers
 *   that are left over from an earlier selection, and the judge's Vim has played other cases before.
 * - Letters outside ASCII are in the texts but are only typed with r: Vim keeps places in bytes, so after typing é a gi,
 *   Ctrl-u or u may land inside a letter or one too far.
 * - Backspace in Visual mode: Vim on a Mac deletes the selection with it, elsewhere it moves left. The engine moves.
 * - "%", "$" or "." right behind the '<,'> of a selection: Vim skips it and then takes it for the name of the command.
 * - A line past the end with ";" behind it: Vim stays there with its cursor, and goes on oddly.
 * - gj, gk, scrolling and the first line shown when a line has more than 100 letters: the judge's window breaks such
 *   a line in two. The engine never does.
 * - The first line shown after 40o, 40O or 40. (only that; the text is compared): Vim sometimes scrolls once for all
 *   the lines, else line by line. The same when a recording puts lines in and takes them out again.
 * - A put from a register that was never filled: Vim says E353, but the judge's Vim starts with an empty text in it.
 * - Ctrl-t, Ctrl-d and Ctrl-o while typing for a block: Vim then copies text from the wrong place to the other lines.
 * - The same for Backspace, Ctrl-w and Ctrl-u in front of the place where the typing began, and Del at the end of a line.
 * - Deleting while typing for a block in a text with letters outside ASCII, and I or A on a V selection there: Vim
 *   counts their bytes.
 * - M or L right after zb or z-: Vim finds the last line of the window when it draws it, and the judge plays the keys
 *   without drawing. A person at the keyboard gets what the engine does.
 * - gv, marks (`a `. `<) and the places of Ctrl-o, Ctrl-i, gi, g; and g, in a changed text with letters outside ASCII: Vim keeps the place in bytes. In such a text
 *   the same goes for u, Ctrl-r (redo) and U, and for deleting in Replace mode or in front of the place where the typing began.
 * - J on a block at the end of the text: the wanted column then has nothing to do with the cursor.
 * - A selection that ends with the cursor on a tab: Vim then remembers the wrong end of the tab for j and k.
 * - u in a text with tabs: when the cursor stays where it is, Vim does not notice that the tab under it is back, and the
 *   wanted column is that of the letter that was there.
 * - :w and :x inside :g: the judge's text has no file, so its Vim stops there with an error.
 * - A range that goes backwards (:5,2d): Vim asks whether to turn it round. The engine only says E493.
 * - Ctrl-r - right after an arrow key or a Ctrl-o command while typing: Vim forgets to tell the dot of it.
 * - A c command after Ctrl-o in a recording: played back, Vim stays in Insert mode after its Esc. Typed, it does not.
 * - The wanted column (for j and k) in two cases: after <End> while typing with a count (2a), and after Ctrl-o P. Vim
 *   takes the letter under the cursor then.
 * - gv after an operator that Ctrl-v made a block (yCtrl-v is): Vim has overwritten the ends of the last selection.
 * - x of a block, <End> and a dot, on a line shorter than the block: the register gets one blank more in Vim.
 * - viwip on a tab: Vim's wanted column is the end of the tab.
 * - A :g whose command is no command but a stray backslash (E10): the wanted column.
 * - N after a search backwards with an offset that goes past the end of the text (?t?e1): it lands on another match.
 * - R<CR> with a count and 4g~~ before it, near the end of the text: the first line shown.
 * - <End> and then Ctrl-o k while typing, on a line of blanks: the wanted column.
 * - A search for a line break (/\n) in the last line, and then dn.
 * - $ and then an action made a block over a text object ($ and d<C-v>ap): Vim's block goes to the ends of the lines.
 *   (These eight are so rare that the fuzz does not leave them out.)
 * - Keys that end with Ctrl-r while typing: the judge's Vim would wait for the name of the register for ever.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import { askVim } from "./build-vim-golden.mjs";
import { vimVersion } from "./vim-judge.mjs";

// The engine's files name each other without ".ts", as the site's bundler wants it. Node needs the ending.
registerHooks({
  resolve: (name, context, next) => next(/^\.\.?\//.test(name) && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});
// Node remarks on every file that has no "type" of its own.
process.removeAllListeners("warning");
const { createRng } = await import("../src/engine/rng.ts");
const { createVim, parseKeys, press } = await import("../src/engine/vim/index.ts");
const { differences } = await import("../src/engine/vim/golden.compare.ts");

// ---------------------------------------------------------------- choosing
let rng = createRng(1);
const chance = (p) => rng.next() < p;
const upTo = (n) => rng.int(n);
const one = (list) => list[upTo(list.length)];
/** One of some kinds of thing, each with its weight: [[3, make], [1, other]]. */
const pick = (kinds) => {
  let at = rng.next() * kinds.reduce((n, [w]) => n + w, 0);
  for (const [w, make] of kinds) if ((at -= w) < 0) return typeof make === "function" ? make() : make;
  return "";
};
const many = (from, to, make) => Array.from({ length: from + upTo(to - from + 1) }, () => make());
const words = (s) => s.split(" ");

// ---------------------------------------------------------------- texts
const WORDS = words("one two three cat dog a I it's red, end. x3 foo_bar so-so (b) \"hi there\" 'q' 42 -7 é日本 naïve Ärger [k] {v} <b>t</b> ok! what? 0x1f 007 --- a.b");
const CODE = [
  "function add(a, b) {", "  return a + b;", "}", "if (x > 10) {", "  log(\"big\", x);", "  }", "const list = [1, [2, 3], 4];", "let s = 'it\\'s';", "for (const y of ys) f(y);", "    deep(call(one), two);", "", "// note", "x += 1;",
  "obj = { a: { b: 1 }, c: 2 };", "call(", "  one,", "  two", ");",
];
const HTML = ["<ul>", "  <li>one</li>", "  <li class=\"a\">two <b>bold</b> x</li>", "</ul>", "<p>text <i>it</i></p>", "<br/>", "<div>", "</div>", "plain"];
const LISTS = ["- red", "- green 10", "  - deep 3", "1. first", "2. second", "3 cats", "a 9", "b 10", "", "pear", "apple", "Fig"];
const PROSE = ["The end.  It is over.", "Who? Me! (Yes.) Ok", "one two one two", "", "", "She said \"no\" and \"yes\".", "  indented. Next one", "a", "last line here"];

const lineOf = () => `${pick([[6, ""], [2, "  "], [1, "    "], [0.3, "\t"]])}${many(0, 6, () => one(WORDS)).join(pick([[8, " "], [1, "  "]]))}${chance(0.05) ? "  " : ""}`;
function text(tall = false) {
  const from = pick([[4, null], [2, [CODE]], [1, [HTML]], [1, [LISTS]], [1, [PROSE]]]);
  const count = tall ? 25 + upTo(40) : pick([[2, 1], [3, 2], [6, () => 3 + upTo(4)], [1, () => 7 + upTo(4)]]);
  const lines = many(count, count, () => (chance(0.1) ? "" : tall ? `${one(["", "  "])}${one(WORDS)} ${upTo(99)}` : from ? one(from[0]) : lineOf()));
  const line = upTo(lines.length);
  const c = [...lines[line]];
  const col = upTo(Math.max(1, c.length));
  lines[line] = [...c.slice(0, col), "▮", ...c.slice(col)].join("");
  return lines.join("\n");
}

// ---------------------------------------------------------------- keys
/** The text of the case that is being made: its letters are worth looking for. */
let now = "";
const letter = () => {
  const c = one([...now.replace(/[▮\n]/g, "")]) ?? "a";
  return c === "<" ? "<lt>" : c === "\t" ? "<Tab>" : c;
};
const count = (p = 0.2) => (chance(p) ? String(pick([[6, () => 2 + upTo(3)], [1, () => 5 + upTo(8)]])) : "");
const wordIn = () => one(now.replace("▮", "").match(/\w+/g) ?? ["one"]);
const escaped = (s) => s.replace(/[\\/.*$^~[\]?]/g, "\\$&").replace(/</g, "<lt>");

const pattern = () =>
  pick([
    [8, wordIn],
    [2, () => wordIn().slice(0, 2)],
    [2, () => escaped(letter().replace("<lt>", "<").replace("<Tab>", "a"))],
    [1, () => `\\<lt>${wordIn()}\\>`],
    [1, () => `${wordIn()}\\|${wordIn()}`],
    [1, () => one(["^", "$", "\\w\\+", "\\d\\+", "\\s", ".$", "^\\s*", "\\u", "[aeiou]", "[^a-z ]", "o.", "\\a\\{2}", "\\v(o|e)+", "\\v<lt>\\w", "e\\zs.", "\\w\\ze\\W", "a*", "\\s\\+$", "^$", "\\Vo", "\\cO", ".\\{-}e", "n\\n", "\\n"])],
  ]);
const look = () => `${one(["/", "/", "?"])}${pattern()}`;
const searchKeys = () => {
  const s = look();
  return `${s}${chance(0.15) ? `${s[0]}${one(["e", "e+1", "e-1", "b+1", "s-1", "+1", "-1", "0", "b", "+", "2"])}` : ""}<CR>`;
};

const MOVES = words("h l j k w b e ge W B E gE 0 ^ $ g_ ( ) { } % [( ]) [{ ]} gg G + - _ <BS> <Space> <CR> ; , gj gk <Left> <Right> <Up> <Down> <Home> <End>");
const move = () =>
  pick([
    [10, () => count() + one(words("w b e h l j k W B E 0 $ ^"))],
    [6, () => { const m = one(MOVES); return (/^(0|\^|<Home>)$/.test(m) ? "" : count()) + m; }],
    [4, () => count(0.15) + one(["f", "t", "F", "T"]) + letter()],
    [1, () => `${1 + upTo(12)}|`],
    [1, () => `${1 + upTo(6)}G`],
    [1.5, () => count(0.1) + searchKeys()],
    [1, () => count(0.1) + one(["n", "N", "*", "#", "g*", "g#"])],
    [0.6, () => one(["``", "''", "`[", "`]", "'[", "']", "`<lt>", "`>", "`.", "'.", "`a", "'a", "`^"])],
    [0.3, () => count(0.5) + one(["H", "L"])],
    [0.2, "M"],
    [0.2, () => `${10 * upTo(11)}%`.replace(/^0/, "")],
  ]);
const KINDS = words("w w w W s p p \" ' ` ( ) b { } B [ ] < > t t");
const object = () => (one(["i", "a"]) + one(KINDS)).replace("<", "<lt>");
const register = (p = 0.08) => (chance(p) ? `"${one(words("a a b A B _ - 1 2 0 +"))}` : "");
const OPERATORS = words("d d d c c y y > < gu gU g~").map((x) => x.replace("<", "<lt>"));

const typedText = () => many(1, 3, () => pick([[8, () => one(words("X new a.b ok, ( } \" 1 it's X\u00a0Y"))], [2, " "], [1, "<CR>"], [0.5, "<Tab>"], [1, "<BS>"], [0.2, "<BS><BS><BS>"]])).join("").replace(/\u00a0/g, " ");
const insertKeys = () =>
  many(1, 5, () =>
    pick([
      [8, typedText],
      [1, "<C-w>"],
      [0.7, "<C-u>"],
      [0.6, "<C-t>"],
      [0.6, "<C-d>"],
      [0.6, "<Del>"],
      [0.6, () => one(["<Left>", "<Right>", "<Up>", "<Down>", "<Home>", "<End>"])],
      [0.6, () => `<C-r>${one(words("0 \" a - 1"))}`],
      [0.7, () => `<C-o>${pick([[3, move], [2, change], [1, () => one(["p", "P", "u", "D", "dd", "yy"])]])}`],
    ]),
  ).join("");
/** What is typed after a command that starts Insert mode. */
const typing = (wild = 0.1) => (chance(wild) ? insertKeys() : typedText()) + "<Esc>";

const operator = () => {
  const op = one(OPERATORS);
  const reg = register();
  const what = pick([
    [4, () => count(0.15) + (op.length > 1 && op[0] === "g" ? op + op[1] : op + op)],
    [8, () => count(0.1) + op + pick([[0.4, () => one(["v", "V", "<C-v>"])], [8, ""]]) + move()],
    [6, () => count(0.05) + op + count(0.1) + object()],
  ]);
  return reg + what + (op === "c" ? typing() : "");
};
const change = () =>
  pick([
    [3, () => register() + count() + one(["x", "X", "D", "J", "gJ", "~", "x", "<Del>"])],
    [1, () => count(0.15) + "r" + pick([[8, () => one(words("X é 1"))], [1, "<CR>"], [0.4, "<Tab>"]])],
    [2, () => count(0.1) + one(["s", "S", "C"]) + typing()],
    [4, () => count(0.12) + one(["i", "a", "I", "A", "o", "O", "o", "gI", "gi"]) + typing(0.2)],
    [0.7, () => count(0.2) + "R" + typing(0.2)],
    [0.7, "Y"],
  ]);
const put = () => register(0.15) + count() + one(["p", "P", "p", "P", "gp", "gP", "]p", "]P", "[p"]);
const again = () => count(0.12) + ".";
const undo = () => pick([[5, () => count(0.1) + "u"], [2, () => count(0.1) + "<C-r>"], [0.7, "U"]]);

const inVisual = () =>
  pick([
    [10, move],
    [4, () => count(0.1) + object()],
    [1, () => one(["o", "O"])],
    [0.3, () => one(["v", "V", "<C-v>"])],
    [0.2, "gv"],
    [0.3, () => one(["gn", "gN"])],
  ]);
const visual = () => {
  const start = one(["v", "v", "V", "<C-v>", "<C-v>", "gv"]);
  const moves = many(0, 3, inVisual).join("") + (chance(0.15) ? "$" : "");
  const act = pick([
    [6, () => register(0.1) + one(["d", "y", "x", "d", "y"])],
    [2, () => register() + one(["D", "X", "Y"])],
    [2, () => one(["c", "s", "C", "S", "R"]) + typing()],
    [3, () => count(0.1) + one(["I", "A", "I", "A"]) + typing()],
    [2, () => "r" + pick([[8, "X"], [1, "<CR>"]])],
    [3, () => count(0.1) + one([">", "<lt>", "J", "gJ", "~", "u", "U"])],
    [2, () => register(0.2) + count(0.1) + one(["p", "P"])],
    [0.3, () => one(["g~", "gu", "gU"])],
    [1, "<Esc>"],
    [0.4, ""],
    [1, () => exLine(true)],
  ]);
  return start + moves + act;
};

const address = () => pick([[4, () => String(upTo(8))], [2, "."], [2, "$"], [1, () => one(["+1", "-1", "+", "-", ".+1", "$-1", "2+1"])], [0.5, () => `/${wordIn()}/`], [0.2, "'a"]]);
const range = () => pick([[5, ""], [3, "%"], [4, () => `${address()},${address()}`], [2, address], [0.3, () => `${address()};${address()}`]]);
const swap = () => {
  const p = pattern();
  const into = pick([[5, () => one(words("X new")) ], [1, ""], [1, "&&"], [1, "[&]"], [1, () => one(["\\u&", "\\U&", "\\U&\\E!", "\\0-", "\\r", "a\\rb", "\\n", "\\t", "\\l&", "\\u\\L&"])]]);
  const p2 = chance(0.15) ? `\\(${wordIn().slice(0, 1)}\\)\\(.\\)` : p;
  return `s/${p2}/${p2 === p ? into : one(["\\2\\1", "\\1", "\\2-\\1"])}/${pick([[4, ""], [5, "g"], [0.5, "i"], [0.5, "gi"], [0.4, "e"], [0.3, "I"], [0.3, "n"]])}`;
};
const simpleKeys = () => pick([[3, () => one(["x", "dw", "dd", "A;", "I- ", "~", "J", "ciwX", "$x", "wd$", "yyp", ">>", "xp", "0x", "rX"])], [1, () => count() + one(["x", "w", "dw"])]]);
const exCommand = () =>
  pick([
    [6, swap],
    [3, () => "d" + (chance(0.1) ? " a" : "") + (chance(0.05) ? ` ${1 + upTo(3)}` : "")],
    [2, () => `${one(["m", "t", "co"])}${one(["0", "$", ".", "1", "2", "3", "-1", "+1", "-2", "'a"])}`],
    [2, () => `norm ${simpleKeys()}`],
    [1, () => one(["j", "j!", ">", "<lt>", ">>", "y", "pu", "pu!"])],
    [1.5, () => `sort${one(["", "!", " u", " n", " i", " nu", " iu", " n!", "! n"])}`],
    [2, () => `${one(["g", "g", "v", "g!"])}/${pattern()}/${pick([[4, "d"], [2, swap], [2, () => `norm ${simpleKeys()}`], [1, () => one(["m0", "t.", "j", "m$", ">", "t0", "-1d", "+1d"])]])}`],
    [0.6, () => one(["u", "red"])],
  ]);
const exLine = (selected = false) => {
  const command = exCommand();
  return `:${selected || /^(u|red)$/.test(command) ? "" : range()}${command}${chance(0.03) ? `|${exCommand()}` : ""}<CR>`;
};
const goLine = () => `:${address()}<CR>`;
const repeatEx = () => one(["&", "g&", "@:", ":s//X/<CR>", ":&&<CR>"]);

const recording = () => {
  const inside = many(1, 3, () => pick([[4, move], [4, change], [3, operator], [1, put], [1, visual]])).join("");
  return `qa${inside}q${many(1, 2, () => pick([[4, () => `${count(0.5)}@a`], [1, () => `${count()}@@`], [1, () => `j@a`], [0.5, undo]])).join("")}`;
};
const travel = () =>
  pick([
    [4, () => count(0.1) + one(["<C-d>", "<C-u>"])],
    [4, () => count(0.1) + one(["<C-f>", "<C-b>", "<C-e>", "<C-y>"])],
    [3, () => one(["zz", "zt", "zb", "z<CR>", "z.", "z-"])],
    [3, () => count(0.2) + one(["H", "M", "L"])],
    [3, () => count(0.1) + one(["<C-o>", "<C-i>"])],
    [2, () => count(0.1) + one(["g;", "g,"])],
    [2, () => one(["ma", "mb", "`a", "'a", "`b", "'b", "``", "''"])],
    [3, () => `${1 + upTo(60)}${one(["G", "j", "k", "gg"])}`],
    [2, () => one(["G", "gg"])],
    [2, change],
    [1, operator],
    [1, searchKeys],
  ]);

// ---------------------------------------------------------------- themes
const plain = (extra) => () => many(1, 5, () => pick([[3, move], [2, operator], [2, change], [1, put], [1, again], [1, undo], ...extra]));
const THEMES = {
  moves: { weight: 3, make: () => many(1, 6, move) },
  operators: { weight: 5, make: plain([[6, operator]]) },
  objects: { weight: 3, make: () => many(1, 4, () => pick([[2, move], [6, () => register() + count(0.05) + one(["d", "y", "gU", ">"]) + object()], [2, () => `c${object()}${typing()}`], [1, again], [1, undo], [1, put], [3, () => `v${many(1, 3, () => count(0.1) + object()).join("")}${one(["d", "y", "o", "<Esc>", "U", ""])}`]])) },
  insert: { weight: 3, make: () => many(1, 4, () => pick([[2, move], [6, () => count(0.1) + one(["i", "a", "I", "A", "o", "O", "R", "s", "cc", "C", "cw"]) + insertKeys() + (chance(0.95) ? "<Esc>" : "")], [2, again], [1.5, undo]])) },
  undo: { weight: 4, make: () => many(2, 8, () => pick([[3, move], [3, change], [2, operator], [3, again], [5, undo], [1, put], [1, visual], [0.4, exLine]])) },
  registers: { weight: 3, make: () => many(2, 5, () => pick([[2, move], [4, () => register(0.4) + one(["yy", "dd", "yiw", "diw", "x", "d$", "y$", "2yy", "yj", "dj", "dw", "db"])], [5, put], [1, again], [1, undo], [1, visual]])) },
  visual: { weight: 5, make: plain([[8, visual]]) },
  block: { weight: 3, make: () => many(1, 4, () => pick([[2, move], [6, () => `<C-v>${many(1, 3, () => pick([[4, () => `${count(0.4)}${one(["j", "k", "j"])}`], [3, () => `${count()}${one(["l", "h", "e", "w", "$"])}`], [1, () => one(["o", "O"])]])).join("")}${pick([[4, () => one(["d", "y", "x"])], [3, () => one(["I", "A", "c"]) + typing()], [1, "rX"], [1, () => one(["~", ">", "<lt>", "J", "D", "p", "X"])]])}`], [2, put], [1, again], [1, undo]])) },
  search: { weight: 3, make: () => many(1, 5, () => pick([[4, searchKeys], [3, () => count(0.15) + one(["n", "N", "*", "#", "g*", "g#"])], [1, move], [2, () => `${one(["d", "y", "gU"])}${pick([[2, searchKeys], [2, "gn"], [1, "gN"], [1, "n"]])}`], [2, () => `cgn${typing(0)}`], [2, again], [1, undo], [0.5, () => `:set ${one(["ic", "noic", "scs"])}<CR>`]])) },
  ex: { weight: 4, make: () => many(1, 4, () => pick([[6, exLine], [1, move], [1, goLine], [1, undo], [1, change], [1, visual], [0.5, "ma"], [0.25, repeatEx], [0.5, again]])) },
  macros: { weight: 2, make: () => [...many(0, 1, move), recording(), ...many(0, 2, () => pick([[2, undo], [1, move], [1, again], [1, change]]))] },
  travel: { weight: 2, tall: true, make: () => many(1, 6, travel) },
  jumps: { weight: 2, make: () => many(2, 7, travel) },
  places: { weight: 2, make: () => [...many(2, 6, () => pick([[6, () => `${1 + upTo(8)}G`], [2, () => one(["j", "k"])], [5, () => pick([[3, () => one(["dd", "2dd", "dj", "dk", "Vd", "Vjd"])], [2, () => `d${1 + upTo(8)}G`], [1, () => `:${1 + upTo(3)},${3 + upTo(2)}d<CR>`]])], [1.5, () => one(["x", "J", "yyp", "yyP", "O<Esc>", "o<Esc>"])], [0.7, () => `:${1 + upTo(6)}${one(["m", "t"])}${upTo(7)}<CR>`], [1, undo], [0.4, "ma"], [2, () => one(["<C-o>", "``", "g;"])]])), one(["<C-o>", "<C-o><C-o>", "``", "g;", "g;g;", "`.", "<C-o><C-o><C-i>", "`a", "gv<Esc>"])] },
  numbers: { weight: 0.4, make: () => many(1, 3, () => pick([[5, () => count(0.3) + one(["<C-a>", "<C-x>"])], [2, move], [2, () => `${one(["V", "v", "<C-v>"])}${many(0, 2, move).join("")}${count(0.2)}${one(["", "g"])}${one(["<C-a>", "<C-x>"])}`], [1, again], [1, undo]])) },
};

function makeCase(names) {
  const theme = pick(names.map((name) => [THEMES[name].weight, name]));
  now = text(THEMES[theme].tall);
  for (;;) {
    const made = THEMES[theme].make().filter(Boolean);
    const parts = made.filter((part, i) => !/^\d*\.+$/.test(part) || !leftOut({ text: now, parts: made.slice(0, i + 1) }));
    if (leftOut({ text: now, parts }) === "empty register") parts.unshift(one(["yl", "yy", "yiw", "y$", "yj", "<C-v>lly"]));
    if (parts.length > 0) return { theme, text: now, parts };
  }
}

// ---------------------------------------------------------------- comparing
/** Why a case is not asked for, see the top. */
function leftOut({ text, parts }) {
  const keys = parts.join("");
  // The sign for the cursor is no letter of the text.
  const wide = /[^\x00-\x7f]/.test(text.replace("▮", ""));
  if (/<(?:Left|Right|Up|Down|Home|End)><C-r>-|<C-o>.*<C-r>-/.test(keys)) return "<C-r>-";
  try {
    let state = createVim(text);
    const events = [];
    const before = state.lines;
    let last = "";
    let wasVisual = false;
    let forced = false;
    if (/<C-o>\d*[csSC].*@/.test(keys)) return "<C-o>c";
    if (/:[^<]*(?:g|v)!?\/[^<]*\/(?:x|w|wq|up)\b/.test(keys)) return ":g/x/w";
    if (/z[b-](?:<[^>]*>|``|''|g[;,])*\d*[ML]/.test(keys)) return "zbM";
    if (/[2-9]\d*[aiAI](?:(?!<Esc>).)*<End>|<C-o>(?:"\w)?\d*P/.test(keys)) return "typing column";
    if (wide && /@/.test(keys) && /gv|`[a-z.^<>[\]]/.test(keys)) return "bytes";
    for (const key of parseKeys(keys)) {
      // The judge plays "+ as "y, and the y would be a letter or a command where no register is asked for.
      if ("+*".includes(key) && (state.recording || (last === '"' && !state.pending.endsWith('"')) || (last === "<C-r>" && !state.session?.asks))) return '"+';
      if (/^(?:v|V|<C-v>)$/.test(key) && /^\d+$/.test(state.pending) && !state.shape) return "3v";
      if (key === "A" && state.mode.startsWith("visual") && state.mode !== "visual-block" && state.want > 1e6 && !state.cells) return "v$A";
      if (key === "J" && state.mode === "visual-block") return "block J";
      if (key === "<C-v>" && state.mode === "normal" && /[dyc<>uU~]$/.test(state.pending)) forced = true;
      if (forced && key === "v" && state.pending === "g") return "y<C-v> gv";
      if (/^[AI]$/.test(key) && state.mode === "visual-line" && /[^\x00-\x7f]/.test(state.lines.join(""))) return "block bytes";
      if ((wide || /[^\x00-\x7f]/.test(state.lines.join(""))) && state.lines !== before && (((key === "v" && state.pending === "g")) || (/[a-z.^<>[\]]/.test(key) && state.pending === "`"))) return "bytes";
      if ((wide || /[^\x00-\x7f]/.test(state.lines.join(""))) && state.lines !== before && state.mode === "normal" && (/^<(?:C-o|C-i|Tab)>$/.test(key) || (/[;,i]/.test(key) && state.pending.endsWith("g")) || (/[`']/.test(key) && /[`']$/.test(state.pending)))) return "bytes";
      if ((key === "<C-r>" || key === "U") && state.mode === "normal" && /[^\x00-\x7f]/.test(state.lines.join(""))) return "bytes";
      if (state.commandLine.endsWith("'<,'>") && "%$.".includes(key)) return "'<,'>%";
      if (key === "<BS>" && wasVisual) return "<BS>";
      const next = press(state, key);
      last = key;
      wasVisual = state.mode.startsWith("visual");
      const at = next.state.cursor;
      if (key === "u" && state.mode === "normal" && /[^\x00-\x7f]/.test([...next.state.lines[at.line]].slice(0, at.col).join(""))) return "bytes";
      if (state.mode.startsWith("visual") && next.state.mode === "normal" && [...next.state.lines[at.line]][at.col] === "\t") return "tab";
      if (state.mode === "normal" && /^(?:u|U|<C-r>)$/.test(key) && state.lines !== next.state.lines && next.state.lines.some((l) => l.includes("\t"))) return "undo tab";
      // Ctrl-w may take away the very letter that makes the difference.
      const beforeIt = state.lines.join("");
      state = next.state;
      events.push(...next.events);
      if (state.message.startsWith("E493")) return "backwards";
      if (state.message.startsWith("E16") && keys.includes(";")) return "past the end";
      if (state.message.startsWith('E353: Nothing in register "')) return "empty register";
      if (state.session && /^<(?:BS|C-h|C-w|C-u)>$/.test(key) && (state.session.replace || state.cursor.col <= state.session.start.col) && /[^\x00-\x7f]/.test(beforeIt)) return "bytes";
      if (state.session?.replace && /^<(?:BS|C-h|C-w|C-u)>$/.test(key) && state.cursor.col <= state.session.start.col) return "R<BS>";
      if (state.session?.block && key === "<Del>" && next.state.lines.length < before.length) return "block backspace";
      if (state.session?.block && /^<C-[tdo]>$/.test(key)) return "block indent";
      if (state.session?.block && /^<(?:BS|C-h|C-w|C-u)>$/.test(key) && state.cursor.col <= state.session.start.col) return "block backspace";
      if (state.session?.block && /^<(?:BS|Del|C-h|C-w|C-u)>$/.test(key) && /[^\x00-\x7f]/.test(state.lines.join(""))) return "block bytes";
    }
    const isPut = (e) => e.name === "selection" && /p$/i.test(e.operator);
    if (state.lines.some((l) => l.length > 99 && (/g[jk]|[HLM]|<C-[duefby]>/.test(keys) || /[^\x00-\x7f]/.test(l)))) return "long line";
    if (state.mode === "visual" && state.anchor?.col === state.cursor.col && [...state.lines[state.cursor.line]][state.cursor.col] === "\t") return "tab";
    const odd = events.find((e) => (e.type === "command" && e.name === "<BS>" && e.mode.startsWith("visual")) || e.type === "command" && (e.unknown || (e.failed && (e.name === "." || e.name === "U" || isPut(e)))));
    return state.session?.asks ? "waits" : odd ? `${odd.operator ?? ""} ${odd.name}` : "";
  } catch {
    return "";
  }
}

/** What differs for each case: null when nothing does, or when Vim was not asked. */
async function compare(cases) {
  const answers = cases.map((c) => {
    const why = leftOut(c);
    return why ? { skipped: true, why } : null;
  });
  const asked = cases.filter((_, i) => !answers[i]);
  for (const a of await askVim(asked.map(({ text, parts }) => ({ text, keys: parts.join("") })), { timeout: 6000 })) answers[answers.indexOf(null)] = a;
  return cases.map(({ text, parts }, i) => {
    const a = answers[i];
    if (a.skipped || a.missing || a.lines.some((l) => l.includes("\uFFFD"))) return { ...a, wrong: null };
    try {
      const keys = parts.join("");
      const long = a.lines.some((l) => l.length > 99);
      const wrong = differences({ ...a, text, keys, ...(long || /\d+(?:[oO]|\.)|@|\dA<CR>/.test(keys) ? { top: undefined } : {}) });
      return { ...a, wrong: wrong.length > 0 ? wrong : null };
    } catch (e) {
      return { ...a, wrong: [`the engine broke: ${e.stack.split("\n").slice(0, 3).join(" ")}`] };
    }
  });
}

/** Smaller cases that may show the same: with a command less, a line less, a word less. */
function smaller({ theme, text, parts }) {
  const out = [];
  for (let i = 0; i < parts.length; i++) if (parts.length > 1) out.push({ theme, text, parts: parts.filter((_, k) => k !== i) });
  parts.forEach((part, i) => {
    const keys = part.match(/<[A-Za-z][^<>]*>|[^]/gu) ?? [];
    if (keys.length < 2 || keys.length > 40) return;
    for (let k = 0; k < keys.length; k++) out.push({ theme, text, parts: parts.map((p, j) => (j === i ? keys.filter((_, x) => x !== k).join("") : p)) });
  });
  const lines = text.split("\n");
  lines.forEach((line, i) => {
    if (lines.length > 1 && !line.includes("▮")) out.push({ theme, text: lines.filter((_, k) => k !== i).join("\n"), parts });
    for (const m of line.matchAll(/[^\s▮]+\s*/g)) out.push({ theme, text: lines.map((l, k) => (k === i ? l.slice(0, m.index) + l.slice(m.index + m[0].length) : l)).join("\n"), parts });
  });
  return out.filter((c) => c.parts.join("") !== "");
}
const size = (c) => c.parts.join("").length * 3 + c.text.length;

/** Makes each case as small as it can be while it still differs. All of them go through the same rounds of asking. */
async function shrink(found, seconds) {
  const open = found.map((c) => ({ best: c, done: false }));
  const until = performance.now() + 1000 * seconds;
  while (performance.now() < until && open.some((o) => !o.done)) {
    const tries = open.flatMap((o) => (o.done ? [] : smaller(o.best).map((c) => ({ o, c }))));
    const answers = await compare(tries.map((t) => t.c));
    for (const o of open) if (!o.done) o.next = null;
    tries.forEach(({ o, c }, i) => {
      if (answers[i].wrong && (!o.next || size(c) < size(o.next))) o.next = { ...c, wrong: answers[i].wrong, error: answers[i].error };
    });
    for (const o of open) {
      if (o.next) o.best = o.next;
      else o.done = true;
    }
  }
  return open.map((o) => o.best);
}

// ---------------------------------------------------------------- main
const args = process.argv.slice(2);
const option = (name, otherwise) => (args.includes(name) ? Number(args[args.indexOf(name) + 1]) : otherwise);
const total = option("--cases", 20_000);
const seed = option("--seed", Math.floor(Date.now() / 86_400_000));
const show = option("--show", 15);
const names = args.filter((a, i) => !a.startsWith("--") && !/^--(cases|seed|show|shrink)$/.test(args[i - 1] ?? ""));
for (const name of names) if (!THEMES[name]) throw new Error(`No theme ${name}. There are: ${Object.keys(THEMES).join(" ")}`);
if (!vimVersion()) {
  console.error("No Vim here.");
  process.exit(2);
}

rng = createRng(seed);
const began = performance.now();
const cases = Array.from({ length: total }, () => makeCase(names.length > 0 ? names : Object.keys(THEMES)));
const answers = await compare(cases);
const judged = answers.filter((a) => a.lines).length;
const found = cases.map((c, i) => ({ ...c, wrong: answers[i].wrong, error: answers[i].error })).filter((c) => c.wrong);
const took = ((performance.now() - began) / 1000).toFixed(0);
if (args.includes("--why")) {
  const reasons = {};
  for (const { why } of answers) if (why) reasons[why] = (reasons[why] ?? 0) + 1;
  console.log(reasons);
}
if (args.includes("--missing")) cases.forEach((c, i) => answers[i].lines || console.log(answers[i].missing ? "no answer" : `not asked (${answers[i].why})`, JSON.stringify(c.text), c.parts.join("")));
console.log(`seed ${seed}: ${judged} cases judged (${total - judged} not) in ${took} s, ${found.length} differ`);
if (found.length > 0) {
  const by = {};
  for (const c of found) by[c.theme] = (by[c.theme] ?? 0) + 1;
  console.log(Object.entries(by).map(([k, n]) => `${k} ${n}`).join(", "));
  const short = await shrink([...found].sort((a, b) => size(a) - size(b)).slice(0, 2 * show), option("--shrink", 30));
  const seen = new Set();
  const different = short.sort((a, b) => size(a) - size(b)).filter((c) => !seen.has(c.parts.join("")) && seen.add(c.parts.join("")));
  for (const c of different.slice(0, show)) {
    console.log(`\n${JSON.stringify(c.text)}  ${c.parts.join("")}${c.error ? `  (Vim: ${c.error})` : ""}`);
    for (const w of c.wrong) console.log(`    ${w}`);
  }
  if (args.includes("--save")) {
    const file = fileURLToPath(new URL("../src/engine/vim/golden/found.json", import.meta.url));
    const old = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).cases : [];
    const more = different.map((c) => ({ text: c.text, keys: c.parts.join("") })).filter((c) => !old.some((o) => o.text === c.text && o.keys === c.keys));
    writeFileSync(file, `${JSON.stringify({ vim: vimVersion(), cases: [...old, ...more] }, null, 1)}\n`);
    console.log(`\nKept ${more.length} more in golden/found.json. Now run: node scripts/build-vim-golden.mjs found`);
  }
  process.exit(1);
}
