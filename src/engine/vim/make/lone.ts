/**
 * Commands that stand by themselves, in plain words, each on a text where the words are true. One item is one command,
 * or a selection and one command on it: in "Say it" the first finished command is the answer.
 */
import { LISTS, NUMBERS, REPEATED, SCENES, WORDS, type Scene } from "@/content/vim/scenes";
import type { Rng } from "@/engine/rng";
import type { Pos } from "../index";
import { crop, cut, newLine, numberWord, oldLine, places, signName, spotAt, type Met, type Spot } from "./common";
import type { Room } from "./grammar";

export interface Alone {
  lines: readonly string[];
  cursor: Pos;
  /** Pressed before the learner gets the box, to have something to undo, to paste or to stop. */
  before?: string;
  keys: string;
  say: string;
  /** Commands that must do something else here. */
  apart?: readonly string[];
}

interface Lone {
  /** All of them must have been met. The first is what the item is about. */
  skills: readonly string[];
  make(rng: Rng): Alone | null;
}

const SIZE: Readonly<Record<Room, number>> = { line: 3, lines: 5, whole: 12 };

/** A place in one of the texts, or null when the first one that chance gives does not fit. */
export function somewhere(rng: Rng, room: Room, fits: (s: Spot) => boolean = (s) => s.kind !== 0, scenes: readonly Scene[] = SCENES): Spot | null {
  const lines = crop(rng, rng.pick(scenes), SIZE[room]);
  for (const pos of places(rng, lines).slice(0, 40)) {
    const spot = spotAt(lines, pos);
    if (fits(spot)) return spot;
  }
  return null;
}

/** More lines than the window shows, for commands that turn the pages. */
function longText(rng: Rng): string[] {
  return rng.shuffle(SCENES).slice(0, 5).flatMap((s) => [...s.lines, ""]).slice(0, 45);
}

const inWord = (s: Spot): boolean => s.kind === 2 && s.word.to - s.word.from >= 3 && s.col > s.word.from && s.col < s.word.to;
const atWord = (s: Spot): boolean => s.kind === 2 && s.col === s.word.from && s.word.to - s.word.from >= 2;
const isLetter = (s: Spot): boolean => /[a-zA-Z]/.test(s.ch);
const under = (s: Spot): boolean => s.line + 1 < s.lines.length && s.lines[s.line + 1] !== "" && s.row !== "";
const theirs = (s: Spot): Pick<Alone, "lines" | "cursor"> => ({ lines: s.lines, cursor: { line: s.line, col: s.col } });

const lone = (skills: readonly string[], make: Lone["make"]): Lone => ({ skills, make });
/** A command that means the same at every place that fits. */
const plain = (skill: string | readonly string[], keys: string, say: string, room: Room = "line", fits?: (s: Spot) => boolean, more: Partial<Alone> = {}): Lone =>
  lone(typeof skill === "string" ? [skill] : skill, (rng) => {
    const s = somewhere(rng, room, fits);
    return s && { ...theirs(s), keys, say, ...more };
  });
/** On a long text, with the cursor in some line of it. */
const paged = (skill: string, keys: string, say: string, line: (last: number, rng: Rng) => number, more: Partial<Alone> = {}): Lone =>
  lone([skill], (rng) => {
    const lines = longText(rng);
    const at = line(lines.length - 1, rng);
    return { lines, cursor: { line: at, col: 0 }, keys, say, ...more };
  });

/** The start of a word, with a word before it that can be copied. */
function afterWord(rng: Rng): { s: Spot; first: string } | null {
  const s = somewhere(rng, "line", (x) => atWord(x) && /(?:^|\s)[A-Za-z]{3,} $/.test(x.row.slice(0, x.col)) && /^[A-Za-z]{3,} [A-Za-z]/.test(x.row.slice(x.col)));
  return s && { s, first: /([A-Za-z]+) $/.exec(s.row.slice(0, s.col))![1] };
}

const LONE: readonly Lone[] = [
  // ---------------------------------------------------------------- start
  plain("insert", "i", "Start typing in front of the character under the cursor.", "line", (s) => isLetter(s) && s.col > s.indent, { apart: ["a", "I"] }),
  plain("append", "a", "Start typing right after the character under the cursor.", "line", (s) => isLetter(s) && s.col < s.row.length - 1, { apart: ["i", "A"] }),
  plain("delete-char", "x", "Delete the character under the cursor.", "line", isLetter),
  lone(["esc", "insert"], (rng) => {
    const s = somewhere(rng, "line", atWord);
    return s && { ...theirs(s), before: "ivery ", keys: "<Esc>", say: "You have typed a word. Go back to Normal mode." };
  }),
  lone(["cancel"], (rng) => {
    const s = somewhere(rng, "line", atWord);
    return s && { ...theirs(s), before: "2d", keys: "<Esc>", say: "You pressed 2d and do not want it any more. Drop it." };
  }),
  lone(["undo", "delete-char"], (rng) => {
    const s = somewhere(rng, "line", inWord);
    return s && { ...theirs(s), before: "x", keys: "u", say: "Take back your last change." };
  }),
  lone(["redo", "undo", "delete-char"], (rng) => {
    const s = somewhere(rng, "line", inWord);
    return s && { ...theirs(s), before: "xu", keys: "<C-r>", say: "You took a change back. Bring it back again." };
  }),
  lone(["save-quit", "delete-char"], (rng) => {
    const s = somewhere(rng, "line", inWord);
    const [keys, say] = rng.pick([[":w<CR>", "Save the file and stay in it."], [":wq<CR>", "Save the file and leave Vim."], [":q!<CR>", "Leave Vim without saving your change."]] as const);
    return s && { ...theirs(s), before: "x", keys, say };
  }),
  lone(["dot", "change-word", "line-start"], (rng) => {
    const lines = ["red car", "red bus", "red van"].map((l) => l.replace("red", rng.pick(["old", "big", "new"])));
    return { lines, cursor: { line: 1, col: 0 }, before: "kciwtop<Esc>j0", keys: ".", say: 'You changed the first word of the line above to "top". Make the same change here.' };
  }),
  lone(["dot", "delete-char"], (rng) => {
    const s = somewhere(rng, "line", (x) => inWord(x) && x.word.to - x.col > 2);
    return s && { ...theirs(s), before: "x", keys: ".", say: "Do your last change once more." };
  }),

  // ---------------------------------------------------------------- move
  lone(["search-next", "search"], (rng) => {
    const r = rng.pick(REPEATED);
    return { lines: r.lines, cursor: { line: 0, col: 0 }, before: `/${r.old}<CR>`, keys: "n", say: `You searched for "${r.old}". Go on to the next match.`, apart: ["N"] };
  }),
  lone(["search-next", "search"], (rng) => {
    const r = rng.pick(REPEATED);
    return { lines: r.lines, cursor: { line: 0, col: 0 }, before: `/${r.old}<CR>nn`, keys: "N", say: `You searched for "${r.old}". Go back to the match before this one.`, apart: ["n"] };
  }),
  paged("half-page", "<C-d>", "Go half a screen down.", (_, rng) => rng.int(6)),
  paged("half-page", "<C-u>", "Go half a screen up.", (last, rng) => last - rng.int(6)),

  // ---------------------------------------------------------------- type
  plain("append-line", "A", "Start typing at the end of this line.", "line", (s) => s.kind !== 0 && s.col < s.row.length - 3, { apart: ["a"] }),
  plain("insert-line", "I", "Start typing at the start of this line, in front of its first letter.", "line", (s) => s.kind !== 0 && s.col > s.indent + 3, { apart: ["i"] }),
  plain("open-below", "o", "Open a new line below this one and start typing.", "lines", (s) => s.kind !== 0, { apart: ["O"] }),
  plain("open-above", "O", "Open a new line above this one and start typing.", "lines", (s) => s.kind !== 0, { apart: ["o"] }),
  lone(["replace-char"], (rng) => {
    const s = somewhere(rng, "line", isLetter);
    const ch = rng.pick([..."aeiou-!"].filter((c) => c !== s?.ch));
    const name = /[a-z]/.test(ch) ? `an ${ch}`.replace(/^an u$/, "a u") : `${ch === "!" ? "an" : "a"} ${signName(ch)}`;
    return s && { ...theirs(s), keys: `r${ch}`, say: `Put ${name} in place of the character under the cursor. Stay in Normal mode.` };
  }),
  plain("substitute-char", "s", "Delete the character under the cursor and start typing there.", "line", isLetter, { apart: ["i"] }),
  plain("replace-mode", "R", "Start typing over the old text from here on.", "line", isLetter),
  lone(["insert-delete-line", "open-below"], (rng) => {
    const { lines, cursor } = listed(rng);
    return { lines, cursor, before: "oone more thing", keys: "<C-u>", say: "You are typing. Delete all that you typed on this line, and go on typing." };
  }),

  // ---------------------------------------------------------------- grammar
  lone(["paste", "copy-move", "word-back", "word-forward"], (rng) => {
    const w = afterWord(rng);
    return w && { ...theirs(w.s), before: "byww", keys: "p", say: `You copied "${w.first}" with its space. Paste it after the cursor.`, apart: ["P"] };
  }),
  lone(["paste-before", "copy-move", "word-back", "word-forward"], (rng) => {
    const w = afterWord(rng);
    return w && { ...theirs(w.s), before: "byww", keys: "P", say: `You copied "${w.first}" with its space. Paste it before the cursor.`, apart: ["p"] };
  }),
  lone(["paste", "copy-line", "hjkl"], (rng) => {
    const { lines, cursor } = listed(rng, 0, 1);
    return { lines, cursor, before: "kyyj", keys: "p", say: `You copied the line "${lines[cursor.line - 1]}". Paste it below the line you are on.`, apart: ["P"] };
  }),
  lone(["paste-before", "copy-line", "hjkl"], (rng) => {
    const { lines, cursor } = listed(rng, 0, 2);
    return { lines, cursor, before: "kkyyjj", keys: "P", say: `You copied the line "${lines[cursor.line - 2]}". Paste it above the line you are on.`, apart: ["p"] };
  }),
  plain("join", "J", "Pull the next line up to the end of this one, with one space between.", "lines", under),

  // ---------------------------------------------------------------- aim
  lone(["find-repeat", "find"], (rng) => {
    const s = somewhere(rng, "line", (x) => atWord(x) && x.row.slice(x.col + 1).split(/[,.]/).length > 3);
    const ch = s && [",", "."].find((c) => s.row.slice(s.col + 1).split(c).length > 2);
    return s && ch ? { ...theirs(s), before: `f${ch}`, keys: ";", say: `You jumped onto a ${signName(ch)} with f. Do the same jump again.` } : null;
  }),
  lone(["find-repeat", "find"], (rng) => {
    const s = somewhere(rng, "line", (x) => atWord(x) && x.row.slice(x.col + 1).split(/[,.]/).length > 3);
    const ch = s && [",", "."].find((c) => s.row.slice(s.col + 1).split(c).length > 2);
    return s && ch ? { ...theirs(s), before: `f${ch};`, keys: ",", say: `You jumped too far with f and ;. Go back to the ${signName(ch)} before.` } : null;
  }),

  // ---------------------------------------------------------------- search
  lone(["change-match", "search"], (rng) => {
    const r = rng.pick(REPEATED);
    return { lines: r.lines, cursor: { line: 0, col: 0 }, before: `/${r.old}<CR>`, keys: "cgn", say: `You searched for "${r.old}". Change this match, so that the dot can do the next ones.` };
  }),
  lone(["change-match", "search"], (rng) => {
    const r = rng.pick(REPEATED);
    return { lines: r.lines, cursor: { line: 0, col: 0 }, before: `/${r.old}<CR>`, keys: "dgn", say: `You searched for "${r.old}". Delete this match, so that the dot can do the next ones.` };
  }),
  lone(["no-highlight", "search"], (rng) => {
    const r = rng.pick(REPEATED);
    return { lines: r.lines, cursor: { line: 0, col: 0 }, before: `/${r.old}<CR>`, keys: ":noh<CR>", say: "The matches are still coloured. Hide them until the next search." };
  }),

  // ---------------------------------------------------------------- visual
  plain("visual", "v", "Start to select characters.", "line", isLetter),
  plain("visual-lines", "V", "Start to select whole lines.", "lines", isLetter),
  plain("block", "<C-v>", "Start to select a column.", "lines", isLetter),
  lone(["visual-act", "visual-lines", "hjkl"], (rng) => {
    const s = somewhere(rng, "lines", under);
    const [act, say] = rng.pick([["d", "delete both"], [">", "move both one step to the right"], ["y", "copy both"]] as const);
    return s && { ...theirs(s), keys: `Vj${act}`, say: `Select this line and the one below, and ${say}.` };
  }),
  lone(["visual-swap-end", "visual", "word-end"], (rng) => {
    const s = somewhere(rng, "line", atWord);
    return s && { ...theirs(s), keys: "veo", say: "Select from here to the end of the word, then jump to the other end of the selection." };
  }),
  lone(["reselect", "visual", "word-end"], (rng) => {
    const s = somewhere(rng, "line", atWord);
    return s && { ...theirs(s), before: "ve<Esc>", keys: "gv", say: "You had this word selected. Select the same text once more." };
  }),
  lone(["visual-object", "visual"], (rng) => {
    const s = somewhere(rng, "line", inWord);
    return s && { ...theirs(s), keys: "viw", say: "Select the word you are in.", apart: ["vaw", "ve"] };
  }),
  lone(["visual-object", "visual"], (rng) => {
    const s = somewhere(rng, "whole", (x) => x.lines.includes("") && (under(x) || (x.line > 0 && x.lines[x.line - 1] !== "")));
    return s && { ...theirs(s), keys: "vip", say: "Select this block of lines, without the empty line.", apart: ["vap"] };
  }),
  lone(["block-insert", "block", "hjkl"], (rng) => {
    const { lines, cursor } = listed(rng, 2);
    return { lines, cursor, keys: "<C-v>jjI", say: "Select a column over this line and the two below, and start typing in front of all three." };
  }),
  lone(["block-append", "block", "line-end", "hjkl"], (rng) => {
    const { lines, cursor } = listed(rng, 2);
    return { lines, cursor, keys: "<C-v>jj$A", say: "Select a column over this line and the two below, up to their ends, and start typing after all three." };
  }),

  // ---------------------------------------------------------------- registers
  lone(["yank-register", "copy-line", "delete-line", "hjkl"], (rng) => {
    const { lines, cursor } = listed(rng, 1, 1);
    return { lines, cursor, before: "kyyjdd", keys: '"0p', say: "You copied a line, then deleted another. Paste the one you copied below the line you are on.", apart: ["p"] };
  }),
  lone(["visual-paste", "copy-move", "visual", "word-back", "word-forward", "word-end"], (rng) => {
    const w = afterWord(rng);
    return w && { ...theirs(w.s), before: "byew", keys: "veP", say: `You copied "${w.first}". Select this word and put your copy in its place, so that you can paste it again.`, apart: ["vep"] };
  }),
  lone(["black-hole", "copy-line", "delete-line", "hjkl"], (rng) => {
    const { lines, cursor } = listed(rng, 1, 1);
    return { lines, cursor, before: "kyyj", keys: '"_dd', say: "Delete this line for good, so that your copy stays the next thing to paste.", apart: ["dd"] };
  }),
  lone(["named-register", "copy-line"], (rng) => {
    const { lines, cursor } = listed(rng);
    const slot = rng.pick([..."abk"]);
    return { lines, cursor, keys: `"${slot}yy`, say: `Copy this line into slot ${slot}.`, apart: ["yy"] };
  }),
  lone(["named-register", "copy-line", "paste", "hjkl"], (rng) => {
    const { lines, cursor } = listed(rng, 0, 1);
    return { lines, cursor, before: 'k"ayyjyy', keys: '"ap', say: "You copied the line above into slot a. Paste it from there, below the line you are on.", apart: ["p"] };
  }),
  lone(["append-register", "named-register", "copy-line", "hjkl"], (rng) => {
    const { lines, cursor } = listed(rng, 0, 1);
    return { lines, cursor, before: 'k"ayyj', keys: '"Ayy', say: "Slot a holds the line above. Add a copy of this line to it.", apart: ['"ayy'] };
  }),
  plain("show-registers", ":reg<CR>", "Show what all the slots hold."),
  lone(["insert-register", "copy-move", "word-back", "word-end", "append-line"], (rng) => {
    const w = afterWord(rng);
    return w && { ...theirs(w.s), before: "byeA ", keys: "<C-r>0", say: `You are typing, and "${w.first}" is your last copy. Put it in here without leaving Insert mode.` };
  }),
  lone(["clipboard", "copy-line"], (rng) => {
    const { lines, cursor } = listed(rng);
    return { lines, cursor, keys: '"+yy', say: "Copy this line to the clipboard of the computer.", apart: ["yy"] };
  }),

  // ---------------------------------------------------------------- travel
  paged("full-page", "<C-f>", "Go a whole screen down.", (_, rng) => rng.int(6)),
  paged("full-page", "<C-b>", "Go a whole screen up.", (last, rng) => last - rng.int(4)),
  paged("scroll-to", "zz", "Bring this line to the middle of the screen.", () => 16),
  paged("scroll-to", "zt", "Bring this line to the top of the screen.", (_, rng) => 8 + rng.int(8)),
  paged("scroll-to", "zb", "Bring this line to the bottom of the screen.", (_, rng) => 24 + rng.int(4), { before: "zt" }),
  paged("screen-lines", "H", "Go to the top line on the screen.", (_, rng) => 8 + rng.int(6)),
  paged("screen-lines", "M", "Go to the middle line on the screen.", (_, rng) => 1 + rng.int(4)),
  paged("screen-lines", "L", "Go to the bottom line on the screen.", (_, rng) => 3 + rng.int(6)),
  paged("jump-back", "<C-o>", "You jumped to the last line. Go back to where you were before.", (_, rng) => 3 + rng.int(8), { before: "G" }),
  paged("jump-back", "<C-i>", "You jumped away and came back. Go forward again through your jumps.", (_, rng) => 3 + rng.int(8), { before: "G<C-o>" }),
  paged("last-jump", "``", "You jumped to the last line. Go to the exact place where you were before the jump.", (_, rng) => 3 + rng.int(8), { before: "G" }),
  plain("marks", "ma", "Leave a mark here and call it a.", "lines", isLetter),
  lone(["marks", "file-ends"], (rng) => {
    const s = somewhere(rng, "whole", (x) => inWord(x) && x.line + 2 < x.lines.length);
    return s && { ...theirs(s), before: "maG", keys: "`a", say: "You left a mark called a. Go back to its exact place.", apart: ["'a", "gg"] };
  }),
  lone(["last-change", "delete-char", "file-ends"], (rng) => {
    const s = somewhere(rng, "whole", (x) => inWord(x) && x.line + 2 < x.lines.length);
    return s && { ...theirs(s), before: "xG", keys: "g;", say: "Go back to the place of your last change." };
  }),
  lone(["last-change", "insert", "file-ends"], (rng) => {
    const s = somewhere(rng, "whole", (x) => atWord(x) && x.line + 2 < x.lines.length);
    return s && { ...theirs(s), before: "inew <Esc>G", keys: "gi", say: "Go back to where you typed last, and go on typing there.", apart: ["g;"] };
  }),

  // ---------------------------------------------------------------- shape
  lone(["toggle-case"], (rng) => {
    const s = somewhere(rng, "line", (x) => isLetter(x) && x.col + 1 < x.row.length);
    return s && { ...theirs(s), keys: "~", say: `Make the letter under the cursor a ${/[a-z]/.test(s.ch) ? "capital" : "small one"}, and go on to the next one.` };
  }),
  lone(["count-up"], (rng) => {
    const lines = [newLine(cut(rng.pick(NUMBERS)))];
    const by = 1 + rng.int(9);
    const up = rng.next() < 0.6;
    return { lines, cursor: { line: 0, col: 0 }, keys: `${by === 1 ? "" : by}${up ? "<C-a>" : "<C-x>"}`, say: up ? `Add ${numberWord(by)} to the number in this line.` : `Take ${numberWord(by)} away from the number in this line.` };
  }),
  lone(["count-list", "visual-lines", "file-ends"], (rng) => {
    const lines = LISTS[rng.int(5)].slice(0, 4).map((x) => `0. ${x}`);
    return { lines, cursor: { line: 0, col: 0 }, keys: "VGg<C-a>", say: "Select all lines from here down, and turn their zeros into 1, 2, 3 and 4.", apart: ["VG<C-a>"] };
  }),

  // ---------------------------------------------------------------- ex
  lone(["substitute"], (rng) => swap(rng, "", (o, n) => `Swap the first "${o}" on this line for "${n}", with a line that starts with a colon.`, true)),
  lone(["substitute-flag-g", "substitute"], (rng) => swap(rng, "g", (o, n) => `Swap every "${o}" on this line for "${n}".`, true)),
  lone(["substitute-all", "substitute-flag-g", "substitute"], (rng) => swap(rng, "%g", (o, n) => `Swap "${o}" for "${n}" everywhere in the text.`, false)),
  lone(["range-selection", "substitute", "substitute-flag-g", "visual-lines", "hjkl"], (rng) => {
    const r = rng.pick(REPEATED);
    return { lines: r.lines, cursor: { line: 0, col: 0 }, keys: `Vj:s/${r.old}/${r.new}/g<CR>`, say: `Select this line and the one below, and swap every "${r.old}" in them for "${r.new}".` };
  }),
  lone(["ranges"], (rng) => {
    const { lines, cursor } = listed(rng);
    const from = 1 + rng.int(lines.length - 2);
    const to = from + 1 + rng.int(lines.length - from - 1);
    return { lines, cursor, keys: `:${from},${to}d<CR>`, say: `Delete lines ${from} to ${to} from where you are, with a line that starts with a colon.` };
  }),
  lone(["repeat-ex", "substitute", "hjkl"], (rng) => {
    const r = rng.pick(REPEATED);
    return { lines: r.lines, cursor: { line: 0, col: 0 }, before: `:s/${r.old}/${r.new}/<CR>j`, keys: "&", say: "Make your last swap again, on this line." };
  }),
  lone(["global"], (rng) => grep(rng, "g", (w) => `Delete all lines that have the word "${w}" in them.`)),
  lone(["global-not"], (rng) => grep(rng, "v", (w) => `Delete all lines that do not have the word "${w}" in them.`)),
  lone(["normal"], (rng) => {
    const { lines, cursor } = listed(rng);
    return { lines, cursor, keys: ":%norm A,<CR>", say: "Put a comma at the end of every line, with one line that presses A on each." };
  }),
  lone(["move-copy-lines"], (rng) => {
    const { lines } = listed(rng);
    const [keys, say] = rng.pick([[":m0<CR>", "Move this line to the very top, from here."], [":m$<CR>", "Move this line to the very end, from here."], [":t0<CR>", "Put a copy of this line at the very top, from here."]] as const);
    return { lines, cursor: { line: 1 + rng.int(lines.length - 2), col: 0 }, keys, say };
  }),
  lone(["sort"], (rng) => {
    const { lines, cursor } = listed(rng);
    const sorted = [...lines].sort().join() === lines.join();
    return sorted ? null : { lines, cursor, keys: ":sort<CR>", say: "Put all lines in order, from a to z." };
  }),

  // ---------------------------------------------------------------- macros
  plain("record", "qa", "Start to record your keys into slot a.", "line", isLetter),
  lone(["record", "append-line", "hjkl"], (rng) => {
    const { lines, cursor } = listed(rng);
    return { lines, cursor, before: "qaA,<Esc>j", keys: "q", say: "You are recording your keys. Stop the recording." };
  }),
  lone(["play", "record", "append-line", "hjkl"], (rng) => {
    const { lines, cursor } = listed(rng);
    return { lines, cursor, before: "qaA,<Esc>jq", keys: "@a", say: "Play what you recorded into slot a.", apart: ["."] };
  }),
  lone(["play-count", "play", "record", "append-line", "hjkl"], (rng) => {
    const { lines, cursor } = listed(rng, 3);
    return { lines, cursor, before: "qaA,<Esc>jq", keys: "3@a", say: "Play what you recorded into slot a three times.", apart: ["@a", "2@a"] };
  }),
  lone(["macro-append", "record", "append-line"], (rng) => {
    const { lines, cursor } = listed(rng);
    return { lines, cursor, before: "qaA,<Esc>q", keys: "qA", say: "Slot a holds a recording. Start to add more keys at its end." };
  }),
];

/** A list with the cursor in one of its lines, and at least so many lines below and above that. */
function listed(rng: Rng, below = 1, above = 0): { lines: string[]; cursor: Pos } {
  const lines = rng.shuffle(rng.pick(LISTS)).slice(0, 4 + rng.int(2));
  return { lines, cursor: { line: above + rng.int(lines.length - below - above), col: 0 } };
}

/** A line with a word more than once, and the swap that is wanted. */
function swap(rng: Rng, how: "" | "g" | "%g", say: (from: string, to: string) => string, twice: boolean): Alone | null {
  const r = rng.pick(REPEATED);
  const line = r.lines.findIndex((l) => l.split(r.old).length > 2);
  if (twice && line < 0) return null;
  return { lines: r.lines, cursor: { line: Math.max(0, line), col: 0 }, keys: `:${how.startsWith("%") ? "%" : ""}s/${r.old}/${r.new}/${how.endsWith("g") ? "g" : ""}<CR>`, say: say(r.old, r.new) };
}

/** Lines of which some hold a word and some do not. */
function grep(rng: Rng, how: "g" | "v", say: (word: string) => string): Alone {
  const r = rng.pick(REPEATED);
  const others = rng.shuffle(WORDS).map((l) => oldLine(cut(l))).filter((l) => !l.includes(r.old) && !/[;(:]/.test(l)).slice(0, 2);
  const lines = rng.shuffle([...r.lines.slice(0, 2), ...others]);
  return { lines, cursor: { line: 0, col: 0 }, keys: `:${how}/${r.old}/d<CR>`, say: say(r.old) };
}

export const loneFor = (met: Met): Lone[] => LONE.filter((l) => l.skills.every((id) => met.has(id)));
