/**
 * The outline of the Vim course: its stages and units, without the steps, which
 * are in `lessons/`. Light enough for client pages. Ids are URLs and storage
 * keys and all start with "vim-": never rename or reuse one.
 */
import type { VimStage, VimStageId, VimUnitKind, VimUnitMeta } from "./types";

type StageDef = Omit<VimStage, "number">;

const STAGE_DEFS: readonly StageDef[] = [
  {
    id: "start",
    title: "In, out and back",
    summary: "Get in, type, fix a slip, add and delete lines, and always find your way back.",
    after: "You can open Vim, change words, add, delete and move lines, save and leave. And you know the way back from any trouble.",
  },
  {
    id: "move",
    title: "Move with purpose",
    summary: "Go by words, lines, pages and searches instead of one step at a time.",
    after: "You can get to any place in a text in a few keys, and change what is there.",
  },
  {
    id: "type",
    title: "Type in the right place",
    summary: "Start typing exactly where the new text belongs.",
    after: "You can add text at both ends of a line, and above or below it, without moving there first.",
  },
  {
    id: "grammar",
    title: "Vim is a language",
    summary: "An action and a move make a sentence: delete a word, change a line.",
    after: "You can put any action together with any move, also ones nobody showed you.",
  },
  {
    id: "aim",
    title: "Aim along the line",
    summary: "Name a character and be there.",
    after: "You can change a part of a line without counting.",
  },
  {
    id: "objects",
    title: "Things with names",
    summary: "Words, quotes, brackets, paragraphs: change the whole thing from anywhere inside it.",
    after: "You can change what is inside quotes, brackets or tags without moving to its start.",
  },
  {
    id: "search",
    title: "Search is a move",
    summary: "Switch Vim keys on in your own editor, then change the same thing again and again.",
    after: "You can find any place by its text and change the same thing in many places.",
  },
  {
    id: "visual",
    title: "See it, then change it",
    summary: "Select first when that is easier, and edit whole columns.",
    after: "You can select characters, lines and columns, and you know when it is better not to.",
  },
  {
    id: "registers",
    title: "Many clipboards",
    summary: "Keep more than one copy, and never lose one to a delete.",
    after: "You can copy, delete and paste in any order without losing anything.",
  },
  {
    id: "travel",
    title: "Get around a long file",
    summary: "Jump around the screen, leave marks, and come back to where you were.",
    after: "You can find your way in a file of a thousand lines.",
  },
  {
    id: "shape",
    title: "Shape the text",
    summary: "Change capitals, count up, and break long lines.",
    after: "You can tidy a text up without typing it again.",
  },
  {
    id: "ex",
    title: "The command line",
    summary: "One line that changes a hundred.",
    after: "You can swap, delete, move and sort lines all over a file at once.",
  },
  {
    id: "macros",
    title: "Let Vim do it",
    summary: "Record your keys once and play them on every line.",
    after: "You can teach Vim a job and have it done on a whole list.",
  },
  {
    id: "master",
    title: "Living in Vim",
    summary: "Files, windows, your own editor, real jobs, and the last exam.",
    after: "You can do your real work in Vim, and you know how to keep getting better.",
  },
];

export const VIM_STAGES: readonly VimStage[] = STAGE_DEFS.map((s, number) => ({ ...s, number }));

interface UnitDef {
  id: string;
  title: string;
  summary: string;
  minutes: number;
  teaches?: readonly string[];
  kind?: VimUnitKind;
  added?: true;
}

const DEFS: Readonly<Record<VimStageId, readonly UnitDef[]>> = {
  start: [
    { id: "vim-modes", title: "Two modes", summary: "Why the letters do not type at first, and how to make them.", minutes: 9, teaches: ["insert", "esc"] },
    { id: "vim-hjkl", title: "Four small steps", summary: "Move with h j k l, without leaving the home row.", minutes: 9, teaches: ["hjkl"] },
    { id: "vim-fix", title: "Fix a mistake", summary: "Delete a wrong letter, add a missing one, and undo.", minutes: 9, teaches: ["delete-char", "append", "undo"] },
    { id: "vim-first-win", title: "Your first win", summary: "Change a whole word from anywhere inside it, then do it again with one key.", minutes: 10, teaches: ["change-word", "dot"] },
    { id: "vim-rescue", title: "Never stuck", summary: "Strange mode, half a command, Caps Lock: get back to Normal mode from anything.", minutes: 10, teaches: ["cancel", "redo"] },
    { id: "vim-lines", title: "A line more, a line less", summary: "Add a line to a list, delete one, or move it further down.", minutes: 11, teaches: ["open-below", "delete-line", "paste"] },
    { id: "vim-save-quit", title: "Open, save and leave", summary: "Open a file, save it, and get out again: the lines that everybody looks up.", minutes: 9, teaches: ["save-quit"] },
    { id: "vim-start-check", title: "Check: in, out and back", summary: "Small jobs with no help.", minutes: 6, kind: "checkpoint" },
  ],
  move: [
    { id: "vim-words", title: "Word by word", summary: "Jump to the next word, back again, or to a word's end.", minutes: 10, teaches: ["word-forward", "word-back", "word-end"] },
    { id: "vim-line-ends", title: "Ends of the line", summary: "Three keys for the start, the first letter and the end.", minutes: 9, teaches: ["line-start", "line-text", "line-end"] },
    { id: "vim-top-bottom", title: "Up and down a page", summary: "To the top, the bottom, a line number, or the next block.", minutes: 10, teaches: ["file-ends", "go-to-line", "paragraph-move"] },
    { id: "vim-counts", title: "Numbers in front", summary: "Say how many times, and when not to count.", minutes: 9, teaches: ["count-move"] },
    { id: "vim-big-words", title: "Big words", summary: "Fly over dots, slashes and brackets in one jump.", minutes: 9, teaches: ["big-words", "word-end-back"] },
    { id: "vim-search", title: "Go to a text", summary: "Type a bit of what you see, and be there.", minutes: 10, teaches: ["search", "search-next"] },
    { id: "vim-scroll", title: "Turn the pages", summary: "Go down and up half a screen at a time.", minutes: 9, teaches: ["half-page"] },
    { id: "vim-move-check", title: "Check: moves", summary: "Reach every place in a few keys.", minutes: 6, kind: "checkpoint" },
  ],
  type: [
    { id: "vim-append", title: "End and start", summary: "Jump to the end or the start of a line and type at once.", minutes: 9, teaches: ["append-line", "insert-line"] },
    { id: "vim-open-lines", title: "Above or below", summary: "Open a line above this one too, and always pick the right side.", minutes: 9, teaches: ["open-above"] },
    { id: "vim-replace", title: "One letter wrong", summary: "Swap a letter without ever leaving Normal mode.", minutes: 9, teaches: ["replace-char", "substitute-char", "replace-mode"] },
    { id: "vim-while-typing", title: "Fix it while typing", summary: "Delete a word or the line without holding Backspace.", minutes: 8, teaches: ["insert-delete-line", "insert-delete-word"] },
    { id: "vim-type-check", title: "Check: typing in place", summary: "Pick the right way in, every time.", minutes: 6, kind: "checkpoint" },
  ],
  grammar: [
    { id: "vim-delete-move", title: "Your first sentence", summary: "d and a move: delete exactly that far.", minutes: 11, teaches: ["delete-move", "delete-to-end"] },
    { id: "vim-delete-lines", title: "Many at once", summary: "Delete three lines, two words, or all the way down.", minutes: 10, teaches: ["count-operator", "delete-lines-move"] },
    { id: "vim-change", title: "Delete and type", summary: "c works like d and then lets you type. Only cw stops at the end of the word.", minutes: 11, teaches: ["change-move", "change-line", "change-to-end"] },
    { id: "vim-dot", title: "The best key in Vim", summary: "Make one clean change, then repeat it with a dot.", minutes: 11 },
    { id: "vim-copy", title: "Copy and paste", summary: "Copy a line or a few words, and paste them after the cursor or before it.", minutes: 11, teaches: ["copy-line", "copy-move", "paste-before"] },
    { id: "vim-move-text", title: "Move things around", summary: "Swap letters and lines, and pull lines together.", minutes: 9, teaches: ["join"] },
    { id: "vim-grammar-mix", title: "Make your own sentences", summary: "Put actions and moves together in ways you have not seen.", minutes: 8, kind: "review" },
    { id: "vim-grammar-check", title: "Check: the language", summary: "Edits that need the right action and the right move.", minutes: 7, kind: "checkpoint" },
  ],
  aim: [
    { id: "vim-find", title: "Jump to a letter", summary: "f and a letter, then ; to go on.", minutes: 10, teaches: ["find", "find-repeat"] },
    { id: "vim-till", title: "Just before it", summary: "t stops one short, F and T look back.", minutes: 10, teaches: ["till", "find-back"] },
    { id: "vim-cut-to", title: "Cut up to there", summary: "Delete or change up to a comma, a bracket or a quote.", minutes: 11, teaches: ["operate-find"] },
    { id: "vim-pairs", title: "The other bracket", summary: "Jump between two brackets, or take all between them.", minutes: 9, teaches: ["match-pair", "operate-pair"] },
    { id: "vim-aim-check", title: "Check: aim", summary: "No counting allowed.", minutes: 6, kind: "checkpoint" },
  ],
  objects: [
    { id: "vim-word-object", title: "The word you are in", summary: "Inside a word, or the word and its space.", minutes: 11, teaches: ["inner-word", "a-word", "inner-big-word"] },
    { id: "vim-quotes", title: "Inside quotes", summary: "Change a text in quotes from inside it, or from the start of its line.", minutes: 10, teaches: ["inner-quotes", "a-quotes"] },
    { id: "vim-brackets", title: "Inside brackets", summary: "Empty or change what a pair of brackets holds.", minutes: 11, teaches: ["inner-parens", "a-parens", "square-angle"] },
    { id: "vim-blocks", title: "Blocks of code", summary: "Everything between two braces, however many lines.", minutes: 11, teaches: ["inner-braces", "a-braces", "outer-object"] },
    { id: "vim-paragraphs", title: "Paragraphs and sentences", summary: "Delete, copy or move a whole paragraph in three keys.", minutes: 10, teaches: ["paragraph-object", "sentence-object"] },
    { id: "vim-tags", title: "Inside a tag", summary: "The text of a heading or a link, without touching the tag.", minutes: 9, teaches: ["tag-object"] },
    { id: "vim-indent", title: "In and out", summary: "Shift lines and whole blocks.", minutes: 10, teaches: ["indent-line", "indent-object", "auto-indent"] },
    { id: "vim-objects-check", title: "Check: things with names", summary: "See the thing, name the thing, change the thing.", minutes: 7, kind: "checkpoint" },
  ],
  search: [
    { id: "vim-your-editor", title: "Vim in your own editor", summary: "Switch Vim keys on in the editor you use, and do one small job there.", minutes: 8, teaches: ["settings"], kind: "cards" },
    { id: "vim-star", title: "This word again", summary: "Find a word everywhere without typing it, down the text or up.", minutes: 10, teaches: ["star", "no-highlight", "search-back"] },
    { id: "vim-cut-search", title: "Cut up to a text", summary: "A search is a move, so every action can use it.", minutes: 10, teaches: ["operate-search"] },
    { id: "vim-change-next", title: "Change it everywhere, one by one", summary: "Change a match, then the dot does the next one.", minutes: 11, teaches: ["change-match"] },
    { id: "vim-patterns", title: "Search by shape", summary: "Only at the start of a line, only whole words.", minutes: 11, teaches: ["search-patterns"] },
    { id: "vim-search-check", title: "Check: search", summary: "Find it, change it, go on.", minutes: 7, kind: "checkpoint" },
  ],
  visual: [
    { id: "vim-visual", title: "Select characters", summary: "Select with moves you know, then act.", minutes: 10, teaches: ["visual", "visual-act"] },
    { id: "vim-visual-lines", title: "Select lines", summary: "Whole lines at once, to delete, move or shift.", minutes: 9, teaches: ["visual-lines"] },
    { id: "vim-grow", title: "Make it fit", summary: "Select a thing, change the other end, take it again.", minutes: 10, teaches: ["visual-object", "visual-swap-end", "reselect"] },
    { id: "vim-block", title: "Columns", summary: "Delete or change a column over many lines.", minutes: 10, teaches: ["block"] },
    { id: "vim-block-type", title: "Type on many lines", summary: "The same text before or after every line.", minutes: 11, teaches: ["block-insert", "block-append"] },
    { id: "vim-visual-or-not", title: "Select or not?", summary: "When a plain command is better, because the dot can repeat it.", minutes: 7, kind: "review" },
    { id: "vim-visual-check", title: "Check: selecting", summary: "Characters, lines and columns.", minutes: 7, kind: "checkpoint" },
  ],
  registers: [
    { id: "vim-lost-copy", title: "Where did my copy go?", summary: "Delete something and still paste what you copied.", minutes: 11, teaches: ["yank-register", "visual-paste", "black-hole"] },
    { id: "vim-named-slots", title: "Slots with names", summary: "Keep two or three copies at once.", minutes: 10, teaches: ["named-register", "append-register", "show-registers"] },
    { id: "vim-paste-typing", title: "Paste while typing", summary: "Put a copy in without leaving Insert mode.", minutes: 9, teaches: ["insert-register"] },
    { id: "vim-clipboard", title: "To other programs and back", summary: "Copy out of Vim and paste into it.", minutes: 9, teaches: ["clipboard"] },
    { id: "vim-swaps", title: "Swap two things", summary: "Words, lines and values that must change places.", minutes: 7, kind: "review" },
    { id: "vim-registers-check", title: "Check: many clipboards", summary: "Nothing gets lost.", minutes: 7, kind: "checkpoint" },
  ],
  travel: [
    { id: "vim-screen", title: "What you see", summary: "Jump on the screen, turn whole pages, or bring your line to the middle.", minutes: 10, teaches: ["screen-lines", "full-page", "scroll-to"] },
    { id: "vim-jumps", title: "Come back", summary: "Return to where you were before the last jump.", minutes: 10, teaches: ["jump-back", "last-jump"] },
    { id: "vim-marks", title: "Leave a mark", summary: "Give a place a letter, and go back to your last change.", minutes: 10, teaches: ["marks", "last-change"] },
    { id: "vim-travel-check", title: "Check: a long file", summary: "Go there, change it, come back.", minutes: 7, kind: "checkpoint" },
  ],
  shape: [
    { id: "vim-case", title: "Capitals", summary: "Turn a word into capitals without typing it.", minutes: 9, teaches: ["toggle-case", "case-operator"] },
    { id: "vim-numbers", title: "Count up", summary: "Change numbers in place, and number a list.", minutes: 9, teaches: ["count-up", "count-list"] },
    { id: "vim-format", title: "Join and break lines", summary: "Make many lines one, or break one long line into many.", minutes: 5, teaches: ["format-text"], kind: "cards" },
    { id: "vim-shape-check", title: "Check: shape", summary: "A messy text made tidy.", minutes: 6, kind: "checkpoint" },
  ],
  ex: [
    { id: "vim-swap-text", title: "Swap one text for another", summary: "s, the old text, the new text.", minutes: 11, teaches: ["substitute", "substitute-flag-g"] },
    { id: "vim-swap-all", title: "The whole file", summary: "Say which lines, or simply all of them.", minutes: 11, teaches: ["substitute-all", "ranges"] },
    { id: "vim-swap-some", title: "Only here", summary: "Swap in the lines you selected, and ask before each one.", minutes: 10, teaches: ["range-selection", "substitute-flags", "repeat-ex"] },
    { id: "vim-swap-parts", title: "Use what you found", summary: "Wrap, turn round or split what matched.", minutes: 12, teaches: ["substitute-groups"] },
    { id: "vim-global", title: "Every line that has it", summary: "Delete or keep lines by what they say.", minutes: 11, teaches: ["global", "global-not"] },
    { id: "vim-normal-lines", title: "Keys on many lines", summary: "Press the same keys on every line at once.", minutes: 10, teaches: ["normal"] },
    { id: "vim-line-tools", title: "Move, copy, sort", summary: "Put lines where they belong without going there.", minutes: 11, teaches: ["move-copy-lines", "sort", "shell-filter"] },
    { id: "vim-ex-check", title: "Check: the command line", summary: "One line for each job.", minutes: 8, kind: "checkpoint" },
  ],
  macros: [
    { id: "vim-record", title: "Record and play", summary: "Do it once, and let Vim do it again.", minutes: 11, teaches: ["record", "play"] },
    { id: "vim-play-many", title: "Play it to the end", summary: "A big number is safe, because a failing step stops it.", minutes: 10, teaches: ["play-count"] },
    { id: "vim-recipe", title: "Recordings that always work", summary: "Make one that fits short lines and long ones.", minutes: 12, teaches: ["macro-recipe"] },
    { id: "vim-macro-lines", title: "On every line, and later more", summary: "Play it on chosen lines, and add a step you forgot.", minutes: 11, teaches: ["macro-lines", "macro-append"] },
    { id: "vim-which-tool", title: "Dot, swap or recording?", summary: "Ten jobs, and the best tool for each.", minutes: 8, kind: "review" },
    { id: "vim-macros-check", title: "Check: let Vim do it", summary: "Lists too long to do by hand.", minutes: 8, kind: "checkpoint" },
  ],
  master: [
    { id: "vim-files", title: "Many files", summary: "Open, switch and save more than one.", minutes: 6, teaches: ["files", "last-file", "many-files"], kind: "cards" },
    { id: "vim-windows", title: "Split the screen", summary: "Two files side by side.", minutes: 6, teaches: ["windows", "folds"], kind: "cards" },
    { id: "vim-help", title: "Ask Vim itself", summary: "Look any command up, and let Vim finish your words.", minutes: 6, teaches: ["help", "complete"], kind: "cards" },
    { id: "vim-at-work", title: "Vim at work", summary: "On another computer, in a file you may not change, with text that arrives broken, and the keys that other editors add.", minutes: 8, kind: "cards", added: true },
    { id: "vim-habits", title: "Drop the slow habits", summary: "Ten slow ways everybody has, and the short way for each.", minutes: 10, kind: "review" },
    { id: "vim-real-text", title: "A real letter", summary: "Edit a text the way an editor would.", minutes: 10, kind: "review" },
    { id: "vim-real-code", title: "A real program", summary: "Work through a list of review notes.", minutes: 12, kind: "review" },
    { id: "vim-exam", title: "The Vim exam", summary: "Twelve edits you have not seen, no help. Pass it and print your certificate.", minutes: 15, kind: "exam" },
  ],
};

/** Every unit in course order. */
export const VIM_UNITS: readonly VimUnitMeta[] = VIM_STAGES.flatMap((stage) =>
  DEFS[stage.id].map((def) => ({ stage: stage.id, def })),
).map(({ stage, def }, i) => ({
  id: def.id,
  stage,
  number: i + 1,
  title: def.title,
  summary: def.summary,
  kind: def.kind ?? "lesson",
  minutes: def.minutes,
  teaches: def.teaches ?? [],
  ...(def.added && { added: def.added }),
}));

const BY_ID: ReadonlyMap<string, VimUnitMeta> = new Map(VIM_UNITS.map((u) => [u.id, u]));
const UNIT_OF_SKILL: ReadonlyMap<string, VimUnitMeta> = new Map(VIM_UNITS.flatMap((u) => u.teaches.map((id) => [id, u] as const)));

export function vimUnit(id: string): VimUnitMeta | undefined {
  return BY_ID.get(id);
}

/** The unit that first teaches a skill. */
export function unitOfSkill(skillId: string): VimUnitMeta | undefined {
  return UNIT_OF_SKILL.get(skillId);
}

export function vimUnitsOfStage(stage: VimStageId): VimUnitMeta[] {
  return VIM_UNITS.filter((u) => u.stage === stage);
}

/**
 * The units that count for a learner. One that was put into the course later does not for somebody who has finished a
 * unit behind it: they are past it, and nothing they had is taken away. Once it is learned it counts for everybody.
 */
export function unitsFor(completed: ReadonlySet<string>): VimUnitMeta[] {
  const furthest = VIM_UNITS.findLast((u) => completed.has(u.id) && !u.added)?.number ?? 0;
  return VIM_UNITS.filter((u) => !u.added || completed.has(u.id) || u.number > furthest);
}

/** The skills taught in or before a unit, in course order: what its tasks may ask for. */
export function skillsUpTo(unitId: string): string[] {
  const unit = BY_ID.get(unitId);
  return unit ? VIM_UNITS.slice(0, unit.number).flatMap((u) => u.teaches) : [];
}
