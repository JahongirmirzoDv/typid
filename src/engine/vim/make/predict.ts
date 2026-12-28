/** What does it do?: keys and a small text, and what is there afterwards. The wrong answers are what near commands do. */
import { LISTS, NUMBERS, REPEATED, SCENES, WORDS } from "@/content/vim/scenes";
import type { Rng } from "@/engine/rng";
import type { PredictItem } from "../generate.types";
import { createVim, parseMarked, type Pos } from "../index";
import { cut, firstOf, mark, newLine, numberWord, play, sameLines, unique, type Met, type Spot } from "./common";
import { sentenceKeys, sentencesFor, type Room } from "./grammar";
import { somewhere } from "./lone";
import { movesFor } from "./moves";
import { findSpot } from "./say";

interface Guess {
  lines: readonly string[];
  cursor: Pos;
  keys: string;
  /** Commands that somebody could take it for, the likeliest first. */
  near: readonly string[];
  why: string;
  skills: readonly string[];
}

/** Four small texts have to be read, so they are smaller than those for doing. */
const SIZE: Readonly<Record<Room, number>> = { line: 1, lines: 3, whole: 5 };
/** What is typed after an action that ends in Insert mode. */
const TYPED = ["new", "blue", "my", "ten"];

const at = (s: Spot): Pick<Guess, "lines" | "cursor"> => ({ lines: s.lines, cursor: { line: s.line, col: s.col } });
/** Vim and Neovim leave the cursor in other columns after whole lines were deleted, unless all lines begin at the left. */
const isFlat = (s: Spot): boolean => s.lines.every((l) => !l.startsWith(" "));
const isLetter = (s: Spot): boolean => /[a-z]/.test(s.ch);
const inWord = (s: Spot): boolean => isLetter(s) && s.word.to - s.word.from >= 3 && s.col > s.word.from && s.col < s.word.to;

function sentence(rng: Rng, met: Met): Guess | null {
  // Copying changes nothing that could be seen, and the two editors leave the cursor in other places after > and <.
  const all = sentencesFor(met).filter((s) => !"y<>".includes(s.action.keys));
  if (all.length === 0) return null;
  const { action, target, skills } = rng.pick(all);
  const word = rng.pick(TYPED);
  const full = (aim: string) => sentenceKeys(action.keys, aim) + (action.keys === "c" ? `${word}<Esc>` : "");
  const made = findSpot(rng, target.room, (s) => (isFlat(s) || !/^(?:line|[jkG]|gg|[ia]p)$/.test(target.name) ? target.find(s, rng) : null), SIZE[target.room]);
  if (!made) return null;
  const aim = made.found;
  const keys = sentenceKeys(action.keys, aim.keys);
  const thing = keys.slice(action.keys.length);
  const why = keys.length === 1 || aim.keys.endsWith("line") ? `\`${keys}\`: ${action.part}, ${aim.part}.` : `\`${action.keys}\`: ${action.part}. \`${thing}\`: ${aim.part}.`;
  return { ...at(made.spot), keys: full(aim.keys), near: aim.near.map(full), why, skills };
}

function move(rng: Rng, met: Met): Guess | null {
  const all = movesFor(met);
  if (all.length === 0) return null;
  const { move, skills } = rng.pick(all);
  const made = findSpot(rng, move.room, (s) => (isFlat(s) || !/^(?:G|gg)$/.test(move.name) ? move.find(s, rng) : null), SIZE[move.room]);
  return made && { ...at(made.spot), keys: made.found.keys, near: made.found.near, why: `\`${made.found.keys}\`: ${made.found.part}.`, skills };
}

interface Small {
  skills: readonly string[];
  make(rng: Rng): Omit<Guess, "skills"> | null;
}
const small = (skills: readonly string[], room: Room, fits: (s: Spot) => boolean, what: (s: Spot, rng: Rng) => Pick<Guess, "keys" | "near" | "why">): Small => ({
  skills,
  make: (rng) => {
    const s = somewhere(rng, "line", fits, room === "line" ? ONE_LINE : SCENES);
    return s && { ...at(s), ...what(s, rng) };
  },
});
const ONE_LINE = SCENES.flatMap(({ kind, lines }) => lines.filter((l) => l.length > 20).map((l) => ({ kind, lines: [l] })));
const list = (rng: Rng, line: (last: number) => number): Pick<Guess, "lines" | "cursor"> => {
  const lines = rng.shuffle(rng.pick(LISTS)).slice(0, 3 + rng.int(2));
  return { lines, cursor: { line: line(lines.length - 1), col: 0 } };
};
const repeated = (rng: Rng) => rng.pick(REPEATED.filter((r) => r.lines[0].split(r.old).length > 2));
const under = (s: Spot): boolean => isFlat(s) && s.line + 1 < s.lines.length && s.lines[s.line + 1] !== "" && s.col > 0;

const SMALL: readonly Small[] = [
  small(["delete-char"], "line", inWord, () => ({ keys: "x", near: ["hx", "lx", "xx", "dw"], why: "`x`: delete the character under the cursor." })),
  small(["insert", "esc"], "line", inWord, (_, rng) => {
    const word = rng.pick(TYPED);
    return { keys: `i${word}<Esc>`, near: [`a${word}<Esc>`, `I${word}<Esc>`, `bi${word}<Esc>`, `A${word}<Esc>`], why: "`i`: type in front of the character under the cursor." };
  }),
  small(["append", "esc"], "line", inWord, (_, rng) => {
    const word = rng.pick(TYPED);
    return { keys: `a${word}<Esc>`, near: [`i${word}<Esc>`, `A${word}<Esc>`, `ea${word}<Esc>`, `I${word}<Esc>`], why: "`a`: type after the character under the cursor." };
  }),
  small(["undo", "delete-char"], "line", (s) => inWord(s) && s.word.to - s.col >= 3, (_, rng) => {
    const n = 2 + rng.int(2);
    return { keys: `${"x".repeat(n)}u`, near: ["x".repeat(n), "x".repeat(n + 1), "x".repeat(n - 2), "x".repeat(n + 2)], why: "`u`: take back the last change, and only that one." };
  }),
  small(["redo", "undo", "delete-char"], "line", (s) => inWord(s) && s.word.to - s.col >= 2, () => ({ keys: "xxuu<C-r>", near: ["xx", "", "xxx", "hx"], why: "`u` twice takes both back. `Ctrl-r` brings one of them back." })),
  small(["dot", "delete-char"], "line", (s) => inWord(s) && s.word.to - s.col >= 3, () => ({ keys: "x..", near: ["x", "x.", "x...", "dw"], why: "`.`: do the last change again. Here twice." })),
  small(["dot", "delete-move", "word-forward"], "line", (s) => isLetter(s) && s.col === s.word.from && /^(?:[A-Za-z]+ ){3}[A-Za-z]/.test(s.row.slice(s.col)), () => ({ keys: "dw.", near: ["dw", "dw..", "d3w", "wdw"], why: "`dw`: delete to the start of the next word. `.`: the same again." })),
  small(["dot", "change-word", "word-forward"], "line", (s) => isLetter(s) && s.col === s.word.from && /^[A-Za-z]+ [A-Za-z]+ [A-Za-z]/.test(s.row.slice(s.col)), () => ({
    keys: "ciwnew<Esc>w.", near: ["ciwnew<Esc>", "ciwnew<Esc>wx", "wciwnew<Esc>", "ciwnew<Esc>wdaw"], why: "`ciw`: type a new word. `w`: go to the next one. `.`: make the same change there.",
  })),
  small(["append-line", "esc"], "line", (s) => inWord(s) && s.row.length - s.col > 8, (_, rng) => {
    const word = rng.pick(TYPED);
    return { keys: `A ${word}<Esc>`, near: [`a ${word}<Esc>`, `I ${word}<Esc>`, `ea ${word}<Esc>`, `i ${word}<Esc>`], why: "`A`: type at the end of the line, from anywhere in it." };
  }),
  small(["insert-line", "esc"], "line", (s) => inWord(s) && s.col > s.indent + 5, (_, rng) => {
    const word = rng.pick(TYPED);
    return { keys: `I${word} <Esc>`, near: [`i${word} <Esc>`, `A${word} <Esc>`, `bi${word} <Esc>`, `a${word} <Esc>`], why: "`I`: type in front of the first letter of the line." };
  }),
  small(["replace-char"], "line", inWord, (s, rng) => {
    const ch = rng.pick([..."aeo"].filter((c) => c !== s.ch));
    return { keys: `r${ch}`, near: [`i${ch}<Esc>`, `lr${ch}`, `a${ch}<Esc>`, "x"], why: `\`r${ch}\`: put ${ch} in place of the character under the cursor.` };
  }),
  small(["substitute-char", "esc"], "line", inWord, (_, rng) => {
    const word = rng.pick(TYPED);
    return { keys: `s${word}<Esc>`, near: [`i${word}<Esc>`, `ciw${word}<Esc>`, `a${word}<Esc>`, `cc${word}<Esc>`], why: "`s`: delete the character under the cursor and type there." };
  }),
  small(["replace-mode", "esc"], "line", (s) => inWord(s) && s.row.length - s.col > 10, () => ({ keys: "Rblue<Esc>", near: ["iblue<Esc>", "ciwblue<Esc>", "sblue<Esc>", "ablue<Esc>"], why: "`R`: type over the old text, one character for one." })),
  small(["toggle-case"], "line", inWord, () => ({ keys: "~", near: ["gUiw", "l~", "gUU", "~~"], why: "`~`: make the letter under the cursor a capital and go on to the next one. A capital becomes small." })),
  small(["till", "delete-char"], "line", (s) => inWord(s) && /^[^,]{4,},/.test(s.row.slice(s.col)), () => ({ keys: "t,x", near: ["f,x", "dt,", "x", "df,"], why: "`t,`: go to just before the comma. `x`: delete that character." })),
  small(["find-repeat", "find"], "line", (s) => inWord(s) && s.row.slice(s.col).split(",").length > 3, () => ({ keys: "f,;", near: ["f,", "t,;", "f,;;", "$"], why: "`f,`: to the next comma. `;`: the same jump again." })),
  small(["join"], "lines", under, () => ({ keys: "J", near: ["gJ", "jdd", "dd", "jJ"], why: "`J`: pull the next line up to the end of this one, with one space between." })),
  small(["paste", "delete-char"], "line", (s) => inWord(s) && s.row[s.col] !== s.row[s.col + 1], () => ({ keys: "xp", near: ["x", "xP", "xpp", "hxp"], why: "`x` deletes the character and keeps it. `p` puts it after the cursor, so two letters change places." })),
  small(["copy-move", "paste-before", "word-forward"], "line", (s) => isLetter(s) && s.col === s.word.from && /^[a-z]+ [a-z]/.test(s.row.slice(s.col)), () => ({ keys: "ywP", near: ["ywp", "yiwP", "dw", "ywwP"], why: "`yw`: copy up to the next word. `P`: paste in front of the cursor." })),
  { skills: ["copy-line", "paste"], make: (rng) => ({ ...list(rng, (last) => rng.int(last)), keys: "yyp", near: ["yyjp", "yypp", "ddp", "yyGp"], why: "`yy`: copy the line. `p`: paste it below." }) },
  { skills: ["paste", "delete-line"], make: (rng) => ({ ...list(rng, (last) => rng.int(last)), keys: "ddp", near: ["dd", "yyp", "ddP", "ddkP"], why: "`dd` cuts the line out, and `p` puts it below the next one. The two lines change places." }) },
  { skills: ["paste-before", "copy-line", "hjkl"], make: (rng) => ({ ...list(rng, () => 0), keys: "yyjP", near: ["yyjp", "yyP", "ddp", "yyjjP"], why: "`yy`: copy the line. `j`: one line down. `P`: paste above that line." }) },
  { skills: ["yank-register", "copy-line", "delete-line", "hjkl"], make: (rng) => ({ ...list(rng, () => 0), keys: 'yyjdd"0p', near: ["yyjddp", "yyjdd", 'yyjdd"0P', "yyjp"], why: "`dd` fills the slot that `p` takes. Slot `0` still holds what you copied with `yy`." }) },
  { skills: ["black-hole", "copy-line", "delete-line", "hjkl"], make: (rng) => ({ ...list(rng, () => 0), keys: 'yyj"_ddp', near: ["yyjddp", 'yyj"_dd', 'yyj"_ddP', "yyjp"], why: '`"_dd` deletes without keeping, so `p` still pastes the copy.' }) },
  { skills: ["open-below", "esc"], make: (rng) => ({ ...list(rng, (last) => rng.int(last)), keys: "oglue<Esc>", near: ["Oglue<Esc>", "Aglue<Esc>", "joglue<Esc>", "Iglue<Esc>"], why: "`o`: open a new line below and type." }) },
  { skills: ["open-above", "esc"], make: (rng) => ({ ...list(rng, (last) => 1 + rng.int(last)), keys: "Oglue<Esc>", near: ["oglue<Esc>", "kOglue<Esc>", "Iglue<Esc>", "Aglue<Esc>"], why: "`O`: open a new line above and type." }) },
  { skills: ["visual-act", "visual", "word-end"], make: visual("ved", ["vwd", "Vd", "vd", "vawd"], "`v`: start to select. `e`: to the end of the word. `d`: delete what is selected.") },
  { skills: ["visual-act", "visual", "word-forward"], make: visual("vwd", ["ved", "dw", "Vd", "vwwd"], "`vw` selects up to the first letter of the next word, and that letter too. `d` deletes it all.") },
  { skills: ["visual-act", "visual-lines", "hjkl"], make: (rng) => ({ ...list(rng, () => 0), keys: "Vjd", near: ["dd", "vjd", "jdd", "VjJ"], why: "`V`: select whole lines. `j`: the next one too. `d`: delete them." }) },
  { skills: ["block-insert", "block", "hjkl", "esc"], make: (rng) => ({ ...list(rng, () => 0), keys: "<C-v>jI- <Esc>", near: ["I- <Esc>", "jI- <Esc>", "<C-v>jjI- <Esc>", "<C-v>jd"], why: "`Ctrl-v`: select a column. `I`: type in front of it, and Esc writes the same in all its lines." }) },
  {
    skills: ["count-up"],
    make: (rng) => {
      const by = 2 + rng.int(4);
      return { lines: [newLine(cut(rng.pick(NUMBERS)))], cursor: { line: 0, col: 0 }, keys: `${by}<C-a>`, near: ["<C-a>", `${by}<C-x>`, `${by + 1}<C-a>`, "<C-x>"], why: `\`Ctrl-a\`: add to the next number in the line. With \`${by}\` before it, add ${numberWord(by)}.` };
    },
  },
  ex(["substitute"], (r) => ({ keys: `:s/${r.old}/${r.new}/<CR>`, near: [`:s/${r.old}/${r.new}/g<CR>`, `:%s/${r.old}/${r.new}/<CR>`, `:%s/${r.old}/${r.new}/g<CR>`, "x"], why: "`:s`: swap on this line. Without `g` at the end, only the first one." })),
  ex(["substitute-flag-g", "substitute"], (r) => ({ keys: `:s/${r.old}/${r.new}/g<CR>`, near: [`:s/${r.old}/${r.new}/<CR>`, `:%s/${r.old}/${r.new}/g<CR>`, `:%s/${r.old}/${r.new}/<CR>`, "x"], why: "`:s`: swap on this line. `g` at the end: every one on it." })),
  ex(["substitute-all", "substitute", "substitute-flag-g"], (r) => ({ keys: `:%s/${r.old}/${r.new}/g<CR>`, near: [`:s/${r.old}/${r.new}/g<CR>`, `:%s/${r.old}/${r.new}/<CR>`, `:s/${r.old}/${r.new}/<CR>`, "x"], why: "`%`: all lines. `g` at the end: every one on a line." })),
  { skills: ["global"], make: (rng) => grep(rng, "g", "`:g`: on all lines with this word. `d`: delete them.") },
  { skills: ["global-not", "global"], make: (rng) => grep(rng, "v", "`:v`: on all lines without this word. `d`: delete them.") },
  { skills: ["ranges"], make: (rng) => ({ ...list(rng, () => 0), keys: ":2,3d<CR>", near: [":2d<CR>", ":3d<CR>", "dd", ":1,2d<CR>"], why: "`2,3`: lines 2 to 3. `d`: delete them." }) },
  { skills: ["move-copy-lines"], make: (rng) => ({ ...list(rng, (last) => last), keys: ":m0<CR>", near: [":t0<CR>", "dd", ":m1<CR>", ":t.<CR>"], why: "`:m`: move this line. `0`: below line 0, so to the very top." }) },
  { skills: ["move-copy-lines"], make: (rng) => ({ ...list(rng, () => 0), keys: ":t$<CR>", near: [":m$<CR>", ":t.<CR>", "dd", ":t1<CR>"], why: "`:t`: copy this line. `$`: below the last one." }) },
  { skills: ["play-count", "record", "play", "append-line", "hjkl"], make: (rng) => ({ ...list(rng, () => 0), keys: "qaA,<Esc>jq2@a", near: ["qaA,<Esc>jq@a", "qaA,<Esc>jq", "A,,<Esc>", "A,<Esc>"], why: "The recording puts a comma at the end and goes down one line. `2@a` plays it two times more." }) },
];

/** On the first letter of a word, with another word behind it. */
function visual(keys: string, near: readonly string[], why: string): Small["make"] {
  return (rng) => {
    const s = somewhere(rng, "line", (x) => isLetter(x) && x.col === x.word.from && x.word.to - x.col >= 2 && /^[a-z]+ [a-z]/.test(x.row.slice(x.col)), ONE_LINE);
    return s && { ...at(s), keys, near, why };
  };
}

function ex(skills: readonly string[], what: (r: (typeof REPEATED)[number]) => Pick<Guess, "keys" | "near" | "why">): Small {
  return { skills, make: (rng) => { const r = repeated(rng); return { lines: r.lines.slice(0, 2), cursor: { line: 0, col: 0 }, ...what(r) }; } };
}

function grep(rng: Rng, how: "g" | "v", why: string): Omit<Guess, "skills"> {
  const r = rng.pick(REPEATED);
  const others = rng.shuffle(WORDS.map((l) => newLine(cut(l)))).filter((l) => !l.includes(r.old) && !/[;(:]/.test(l)).slice(0, 2);
  const lines = rng.shuffle([...r.lines.slice(0, 2), ...others]);
  const other = how === "g" ? "v" : "g";
  return { lines, cursor: { line: 0, col: 0 }, keys: `:${how}/${r.old}/d<CR>`, near: [`:${other}/${r.old}/d<CR>`, `:s/${r.old}//<CR>`, `/${r.old}<CR>dd`, `:%s/${r.old}//<CR>`], why };
}

function alone(rng: Rng, met: Met): Guess | null {
  const all = SMALL.filter((s) => s.skills.every((id) => met.has(id)));
  if (all.length === 0) return null;
  const { make, skills } = rng.pick(all);
  const made = firstOf(40, () => make(rng));
  return made && { ...made, skills };
}

/** A command that the learner has met, a text for it, and three or four texts to choose from. */
export function makePredict(rng: Rng, met: Met): PredictItem | null {
  const makers = [sentence, move, alone];
  const weights = [Math.min(5, sentencesFor(met).length), movesFor(met).length > 0 ? 2 : 0, SMALL.some((s) => s.skills.every((id) => met.has(id))) ? 4 : 0];
  if (weights.every((w) => w === 0)) return null;
  return firstOf(30, () => {
    const guess = rng.weighted(makers, weights)(rng, met);
    return guess && asItem(rng, guess);
  });
}

function asItem(rng: Rng, { lines, cursor, keys, near, why, skills }: Guess): PredictItem | null {
  const from = createVim({ lines, cursor });
  const start = mark(from);
  const done = play(from, keys);
  if (!done.fine || done.state.mode !== "normal") return null;
  const right = mark(done.state);
  if (right === start) return null;
  const isEdit = !sameLines(done.state.lines, lines);
  const wrong = near.flatMap((other) => {
    const { state, fine } = play(from, other);
    // Two texts that differ only in where the cursor stands are a trap, unless the cursor is all it is about.
    return fine && state.mode === "normal" && isEdit !== sameLines(state.lines, done.state.lines) ? [mark(state)] : [];
  });
  const texts = unique(isEdit ? differentTexts(wrong) : wrong).filter((text) => text !== right);
  if (texts.length < 2) return null;
  const choices = rng.shuffle([right, ...texts.slice(0, 3)]);
  return { start, keys, choices, answer: choices.indexOf(right), why, skills };
}

/** Of marked texts that are the same but for the cursor, the first. */
function differentTexts(marked: readonly string[]): string[] {
  const seen = new Set<string>();
  return marked.filter((text) => {
    const plain = parseMarked(text).lines.join("\n");
    return !seen.has(plain) && seen.add(plain);
  });
}
