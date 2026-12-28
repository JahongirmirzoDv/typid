/** Endless edits: a sentence, a list or some code with one thing wrong. */
import {
  BLOCKS, BODIES, BRACKETED, CAPITALS, EXTRA_PARTS, EXTRA_WORDS, IN_ORDER, LEFTOVERS, LISTS, NEW_TAILS, NUMBERS, QUOTED, SPELLING, SQUARE, STARTS, TAGGED, TAILS, WITH_BRACKETS, WORDS,
} from "@/content/vim/scenes";
import { skillsUsed } from "@/content/vim/match";
import { vimSkill } from "@/content/vim/skills";
import type { VimTask } from "@/content/vim/types";
import type { Rng } from "@/engine/rng";
import { createVim, formatKeys, parseKeys, type Pos, type VimKey, type VimState } from "../index";
import { shortestEdit, shortestMove, weigh } from "../solver";
import { isReached } from "../task";
import { cut, firstOf, isCode, mark, newLine, numberWord, oldLine, places, play, sameLines, shortHash, signName, small, unique, type Cut, type Met } from "./common";

/** One way to make the change: where it begins, what is pressed there, and what must have been met for it. */
interface Way {
  at: Pos | ((start: Pos) => Pos);
  keys: string;
  needs: readonly string[];
}

/** A text with one thing wrong. */
interface Draft {
  say: string;
  before: readonly string[];
  after: readonly string[];
  ways: readonly Way[];
}

interface Kind {
  id: string;
  weight: number;
  make(rng: Rng): Draft | null;
}

const draft = (before: readonly string[], after: readonly string[], say: string, ways: readonly Way[]): Draft => ({ before, after, say, ways });

/** So many keys to get there at most: the change is the news, not the way to it. */
const FAR = 7;
/** A trick may save this much. Where it saves more, the way that was meant is no good answer. */
const SPARE = 2;

/** The line of a bank between others of its sort, and where its one place is. */
function inContext(rng: Rng, c: Cut): { before: string[]; after: string[]; at: Pos } {
  const old = oldLine(c);
  const same = rng.shuffle(WORDS.map((l) => newLine(cut(l)))).filter((l) => isCode(l) === isCode(old) && l !== old);
  const others = same.slice(0, rng.weighted([0, 1, 2, 3], [2, 2, 3, 2]));
  const line = rng.int(others.length + 1);
  const around = (mine: string) => [...others.slice(0, line), mine, ...others.slice(line)];
  return { before: around(old), after: around(newLine(c)), at: { line, col: c.before.length } };
}

const typed = (text: string): string => formatKeys([...text] as never[]);
const count = (lines: readonly string[], text: string): number => lines.join("\n").split(text).length - 1;
const move = (at: Pos, cols: number): Pos => ({ line: at.line, col: at.col + cols });

/** Tasks of a bank: `say` and the ways to do it, from the cut and the place it stands at. */
function fromBank(bank: readonly string[], say: (c: Cut) => string, ways: (c: Cut, at: Pos, before: readonly string[]) => Way[]): Kind["make"] {
  return (rng) => {
    const c = cut(rng.pick(bank));
    const { before, after, at } = inContext(rng, c);
    // What the sentence names must stand in the text once.
    if (c.old.trim() !== "" && count(before, c.old.trim()) > 1) return null;
    return { say: say(c), before, after, ways: ways(c, at, before) };
  };
}

const inside = (thing: string, name: string): ((c: Cut) => string) => (c) => (c.new === "" ? `Delete ${thing} ${name}.` : `Change ${thing} ${name} to ${c.new}.`).replace(/([.?!])\.$/, "$1");
/** For the text between a pair: the thing changed or emptied. The cursor may stand on any of its letters. */
const insideWays = (thing: string, skill: string) => (c: Cut, at: Pos): Way[] =>
  c.new === "" ? [{ at, keys: `di${thing}`, needs: [skill, "delete-move"] }] : [{ at, keys: `ci${thing}${typed(c.new)}<Esc>`, needs: [skill, "change-move"] }];

const KINDS: readonly Kind[] = [
  {
    id: "word",
    weight: 5,
    make: fromBank(WORDS, (c) => `Change "${c.old}" to "${c.new}".`, (c, at) => [{ at, keys: `ciw${typed(c.new)}<Esc>`, needs: ["change-word"] }]),
  },
  {
    id: "spelling",
    weight: 5,
    make: fromBank(SPELLING, (c) => `The word "${c.old}" is spelled wrong. Make it "${c.new}".`, (c, at) => {
      const i = [...c.new].findIndex((ch, k) => ch !== c.old[k]);
      const [old, right] = [c.old.slice(i), c.new.slice(i)];
      const here = move(at, i);
      const ways: Way[] = [{ at, keys: `ciw${typed(c.new)}<Esc>`, needs: ["change-word"] }];
      if (old.slice(1) === right) ways.push({ at: here, keys: "x", needs: ["delete-char"] });
      else if (old.slice(1) === right.slice(1)) ways.push({ at: here, keys: `r${right[0]}`, needs: ["replace-char"] }, { at: here, keys: `xi${right[0]}<Esc>`, needs: ["insert", "delete-char"] });
      else if (old === right.slice(1)) ways.push({ at: here, keys: `i${right[0]}<Esc>`, needs: ["insert"] }, { at: move(here, -1), keys: `a${right[0]}<Esc>`, needs: ["append"] });
      else if (old[0] === right[1] && old[1] === right[0] && old.slice(2) === right.slice(2)) ways.push({ at: here, keys: "xp", needs: ["paste", "delete-char"] });
      return ways;
    }),
  },
  {
    id: "extra-word",
    weight: 4,
    make: fromBank(EXTRA_WORDS, (c) => `Delete the word "${c.old.trim()}".`, (_, at) => [
      { at, keys: "daw", needs: ["a-word", "delete-move"] },
      { at, keys: "dw", needs: ["delete-move", "word-forward"] },
    ]),
  },
  {
    id: "extra-part",
    weight: 3,
    make: fromBank(EXTRA_PARTS, (c) => `Delete "${c.old.trim()}".`, (c, at) =>
      c.after !== "" && !c.old.slice(1).includes(c.after[0]) ? [{ at, keys: `dt${typed(c.after[0])}`, needs: ["operate-find", "till", "delete-move"] }] : [],
    ),
  },
  { id: "brackets", weight: 2, make: fromBank(WITH_BRACKETS, (c) => `Delete "${c.old.trim()}", brackets and all. Leave one space.`, (_, at) => [{ at, keys: "df)", needs: ["operate-find", "find", "delete-move"] }]) },
  {
    id: "tail",
    weight: 3,
    make: (rng) => {
      const c = cut(rng.pick(TAILS));
      const { before, after, at } = inContext(rng, c);
      const last = /\S+$/.exec(c.before)![0];
      if (count(before, last) > 1) return null;
      return {
        before,
        after,
        say: `Delete all that stands after "${last}" in its line.`,
        ways: [{ at, keys: "D", needs: ["delete-to-end"] }, { at, keys: "d$", needs: ["delete-move", "line-end"] }],
      };
    },
  },
  {
    id: "new-tail",
    weight: 3,
    make: fromBank(NEW_TAILS, (c) => `Change "${c.old}" to "${c.new}".`, (c, at) => [{ at, keys: `C${typed(c.new)}<Esc>`, needs: ["change-to-end"] }]),
  },
  {
    id: "quotes",
    weight: 4,
    make: (rng) => {
      const line = rng.pick(QUOTED);
      const quote = line[line.indexOf("«") - 1];
      return fromBank([line], inside("the text inside the", quote === '"' ? "quotes" : "single quotes"), insideWays(quote, "inner-quotes"))(rng);
    },
  },
  { id: "parens", weight: 4, make: fromBank(BRACKETED, inside("what is inside the", "round brackets"), insideWays("(", "inner-parens")) },
  { id: "square", weight: 2, make: fromBank(SQUARE, inside("what is inside the", "square brackets"), insideWays("[", "square-angle")) },
  { id: "tags", weight: 2, make: fromBank(TAGGED, inside("the text between the", "tags"), insideWays("t", "tag-object")) },
  {
    id: "number",
    weight: 3,
    make: fromBank(NUMBERS, (c) => `Change the number ${c.old} to ${c.new}.`, (c, at) => {
      const by = Number(c.new) - Number(c.old);
      const keys = `${Math.abs(by) === 1 ? "" : Math.abs(by)}${by > 0 ? "<C-a>" : "<C-x>"}`;
      // Any place in the line before the number is good enough.
      return [
        { at: (start) => ({ line: at.line, col: Math.min(at.col, start.col) }), keys, needs: ["count-up"] },
        { at: { line: at.line, col: 0 }, keys, needs: ["count-up"] },
        { at, keys: `ciw${c.new}<Esc>`, needs: ["change-word"] },
      ];
    }),
  },
  {
    id: "capitals",
    weight: 2,
    make: fromBank(CAPITALS, (c) => `Write "${c.old}" in capitals: "${c.new}".`, (c, at) => [
      { at, keys: "gUiw", needs: ["case-operator", "inner-word"] },
      { at, keys: `ciw${c.new}<Esc>`, needs: ["change-word"] },
    ]),
  },
  {
    id: "first-letter",
    weight: 2,
    make: (rng) => {
      const c = cut(rng.pick(WORDS.filter((l) => /^[A-Z]/.test(l))));
      const right = newLine(c);
      const wrong: Cut = { before: "", old: right[0].toLowerCase(), new: right[0], after: right.slice(1) };
      const { before, after, at } = inContext(rng, wrong);
      const word = /^\w+/.exec(right)![0];
      return { before, after, say: `A sentence begins with a capital letter. Make "${small(word)}" begin with one.`, ways: [{ at, keys: "~", needs: ["toggle-case"] }, { at, keys: `r${wrong.new}`, needs: ["replace-char"] }, { at, keys: `xi${wrong.new}<Esc>`, needs: ["delete-char", "insert"] }] };
    },
  },
  {
    id: "last-sign",
    weight: 3,
    make: (rng) => {
      const right = newLine(cut(rng.pick(WORDS.filter((l) => /[.;]$/.test(l)))));
      const sign = right.slice(-1);
      const { before, after, at } = inContext(rng, { before: right.slice(0, -1), old: "", new: sign, after: "" });
      const word = /\w+(?=\W*$)/.exec(right)![0];
      if (count(before, word) > 1) return null;
      return {
        before,
        after,
        say: `The ${signName(sign)} after "${word}" is missing. Put it there.`,
        ways: [{ at: (start) => ({ line: at.line, col: Math.min(start.col, at.col - 1) }), keys: `A${sign}<Esc>`, needs: ["append-line"] }, { at: move(at, -1), keys: `a${sign}<Esc>`, needs: ["append"] }],
      };
    },
  },
  {
    id: "line-start",
    weight: 2,
    make: (rng) => {
      const c = cut(rng.pick(STARTS));
      const { before, after, at } = inContext(rng, c);
      const next = /^\w+/.exec(c.after)![0];
      if (count(before, next) > 1) return null;
      return {
        before,
        after,
        say: `Write ${/\w/.test(c.new) ? `"${c.new.trim()}"` : c.new.trim()} and a space in front of "${next}".`,
        ways: [{ at: (start) => ({ line: at.line, col: Math.max(at.col, start.col) }), keys: `I${typed(c.new)}<Esc>`, needs: ["insert-line"] }, { at, keys: `i${typed(c.new)}<Esc>`, needs: ["insert"] }],
      };
    },
  },
  {
    id: "stray-line",
    weight: 3,
    make: (rng) => {
      const code = rng.next() < 0.5;
      const lines = rng.shuffle(code ? LISTS[LISTS.length - 1] : rng.pick(LISTS.slice(0, -1))).slice(0, 4 + rng.int(2));
      const stray = code ? rng.pick(LEFTOVERS) : rng.pick(LISTS.slice(0, -1).flat().filter((l) => !lines.includes(l)));
      const line = rng.int(lines.length);
      const before = [...lines.slice(0, line), stray, ...lines.slice(line)];
      return draft(before, lines, code ? `Somebody forgot this line in the code: ${stray} Delete it.` : `Delete the line "${stray}".`, [{ at: (start) => ({ line, col: start.col }), keys: "dd", needs: ["delete-line"] }, { at: { line, col: 0 }, keys: "dd", needs: ["delete-line"] }]);
    },
  },
  {
    id: "stray-lines",
    weight: 3,
    make: (rng) => {
      const n = 2 + rng.int(3);
      const all = rng.shuffle(rng.pick(LISTS));
      const before = all.slice(0, Math.min(all.length, n + 2 + rng.int(2)));
      const line = rng.int(before.length - n);
      const after = before.filter((_, i) => i < line || i >= line + n);
      return draft(before, after, n === 2 ? `Delete the lines "${before[line]}" and "${before[line + 1]}".` : `Delete ${numberWord(n)} lines, from "${before[line]}" down to "${before[line + n - 1]}".`, [
        { at: { line, col: 0 }, keys: `${n}dd`, needs: ["count-operator", "delete-line"] },
        { at: { line, col: 0 }, keys: n === 2 ? "dj" : `d${n - 1}j`, needs: n === 2 ? ["delete-lines-move", "hjkl"] : ["delete-lines-move", "hjkl", "count-operator"] },
      ]);
    },
  },
  {
    id: "block",
    weight: 3,
    make: (rng) => {
      const blocks = rng.shuffle(BLOCKS).slice(0, 3);
      const which = rng.int(2);
      const join = (bs: typeof blocks) => bs.flatMap((b, i) => (i === 0 ? b.lines : ["", ...b.lines]));
      const line = which === 0 ? 0 : blocks[0].lines.length + 1;
      return draft(join(blocks), join(blocks.filter((_, i) => i !== which)), `Delete the part about ${blocks[which].about}, and the empty line after it.`, [
        { at: { line, col: 0 }, keys: "dap", needs: ["paragraph-object", "delete-move"] },
        { at: { line, col: 0 }, keys: `${blocks[which].lines.length + 1}dd`, needs: ["count-operator", "delete-line"] },
      ]);
    },
  },
  {
    id: "new-line",
    weight: 3,
    make: (rng) => {
      const after = rng.shuffle(rng.pick(LISTS)).slice(0, 4 + rng.int(2));
      const line = 1 + rng.int(after.length - 1);
      const text = after[line];
      const above = rng.next() < 0.4 && line + 1 < after.length;
      return draft(after.filter((_, i) => i !== line), after, `Write a new line "${text}" ${above ? `above "${after[line + 1]}"` : `below "${after[line - 1]}"`}.`, [
        { at: { line: line - 1, col: 0 }, keys: `o${typed(text)}<Esc>`, needs: ["open-below"] },
        { at: { line, col: 0 }, keys: `O${typed(text)}<Esc>`, needs: ["open-above"] },
      ].filter((w) => (w.at as Pos).line < after.length - 1));
    },
  },
  {
    id: "wrong-line",
    weight: 2,
    make: (rng) => {
      const [text, ...others] = rng.shuffle(rng.pick(LISTS)).slice(0, 5);
      const line = rng.int(others.length);
      return draft(others, others.map((l, i) => (i === line ? text : l)), `Change the whole line "${others[line]}" to "${text}".`, [{ at: { line, col: 0 }, keys: `cc${typed(text)}<Esc>`, needs: ["change-line"] }, { at: { line, col: 0 }, keys: `C${typed(text)}<Esc>`, needs: ["change-to-end"] }]);
    },
  },
  {
    id: "order",
    weight: 3,
    make: (rng) => {
      const after = rng.pick(IN_ORDER);
      const line = rng.int(after.length - 1);
      const before = after.map((l, i) => (i === line ? after[line + 1] : i === line + 1 ? after[line] : l));
      return draft(before, after, `Two lines stand in the wrong order. Put "${after[line]}" above "${after[line + 1]}".`, [{ at: { line, col: 0 }, keys: "ddp", needs: ["paste", "delete-line"] }]);
    },
  },
  {
    id: "twice",
    weight: 2,
    make: (rng) => {
      const before = rng.shuffle(rng.pick(LISTS)).slice(0, 4);
      const line = rng.int(before.length);
      return draft(before, [...before.slice(0, line + 1), ...before.slice(line)], `Copy the line "${before[line]}" and put the copy right below it.`, [{ at: { line, col: 0 }, keys: "yyp", needs: ["copy-line", "paste"] }]);
    },
  },
  {
    id: "to-the-end",
    weight: 2,
    make: (rng) => {
      const before = rng.shuffle(rng.pick(LISTS)).slice(0, 5);
      const line = rng.int(3);
      const copy = rng.next() < 0.5;
      const after = copy ? [...before, before[line]] : [...before.filter((_, i) => i !== line), before[line]];
      return draft(before, after, `${copy ? "Put a copy of" : "Move"} the line "${before[line]}" ${copy ? "below the last line" : "to the end of the list"}.`, [
        { at: { line, col: 0 }, keys: copy ? "yyGp" : "ddGp", needs: ["paste", copy ? "copy-line" : "delete-line", "file-ends"] },
      ]);
    },
  },
  {
    id: "join",
    weight: 2,
    make: (rng) => {
      const all = rng.shuffle(WORDS.map((l) => newLine(cut(l)))).filter((l) => !isCode(l)).slice(0, 2 + rng.int(2));
      const line = rng.int(all.length);
      const at = rng.pick(Array.from(all[line].matchAll(/ /g), (m) => m.index).filter((i) => i > 12 && i < all[line].length - 8));
      const before = [...all.slice(0, line), all[line].slice(0, at), all[line].slice(at + 1), ...all.slice(line + 1)];
      return draft(before, all, `A sentence is broken in two after "${/\w+\W*$/.exec(all[line].slice(0, at))![0]}". Make it one line again.`, [{ at: { line, col: 0 }, keys: "J", needs: ["join"] }]);
    },
  },
  {
    id: "indent",
    weight: 2,
    make: (rng) => {
      const { name, lines } = rng.pick(BODIES);
      if (rng.next() < 0.5) {
        const line = 1 + rng.int(lines.length - 2);
        return draft(lines.map((l, i) => (i === line ? l.trimStart() : l)), lines, `Move the line "${lines[line].trim()}" one step to the right, under the others.`, [{ at: { line, col: 0 }, keys: ">>", needs: ["indent-line"] }]);
      }
      return draft(lines.map((l) => l.trimStart()), lines, `Move all that is between the braces of ${name} one step to the right.`, [
        { at: { line: 1, col: 0 }, keys: ">i{", needs: ["indent-object", "inner-braces"] },
        { at: { line: 1, col: 0 }, keys: `${lines.length - 2}>>`, needs: ["count-operator", "indent-line"] },
      ]);
    },
  },
  {
    id: "empty-block",
    weight: 2,
    make: (rng) => {
      const { name, lines } = rng.pick(BODIES);
      const n = lines.length - 2;
      return draft(lines, [lines[0], lines[n + 1]], `Delete all lines between the braces of ${name}. The braces stay.`, [
        { at: { line: 1, col: 0 }, keys: "di{", needs: ["inner-braces", "delete-move"] },
        { at: { line: 1, col: 0 }, keys: `${n}dd`, needs: ["count-operator", "delete-line"] },
      ]);
    },
  },
];

/** Whether the learner has met some way to do this. */
const canDo = (draft: Draft, met: Met): boolean => draft.ways.some((w) => w.needs.every((id) => met.has(id)));

/** One small edit that can be done with what was met, and the shortest keys for it. */
export function makeEdit(rng: Rng, met: Met): VimTask | null {
  if (!met.has("esc") && !met.has("delete-char")) return null;
  return firstOf(60, () => {
    const kind = rng.weighted(KINDS, KINDS.map((k) => k.weight));
    const made = kind.make(rng);
    return made && canDo(made, met) ? taskOf(rng, met, kind.id, made) : null;
  });
}

function taskOf(rng: Rng, met: Met, kind: string, { say, before, after, ways }: Draft): VimTask | null {
  const goal = after.join("\n");
  const known = ways.filter((w) => w.needs.every((id) => met.has(id)));
  // Nobody scrolls in a text that is all in sight, or stops in front of a letter to be on a word.
  const everyday = new Set([...met].filter((id) => id !== "screen-lines" && id !== "half-page" && (id !== "till" || known.some((w) => w.needs.includes(id)))));
  for (const cursor of placesToStand(rng, before)) {
    const from = createVim({ lines: before, cursor });
    const start = mark(from);
    const mine = shortestOf(known.flatMap((w) => {
      const go = shortestMove(before, cursor, typeof w.at === "function" ? w.at(cursor) : w.at, everyday);
      return go && go.length <= FAR ? [{ keys: [...go, ...parseKeys(w.keys)], about: w.needs[0] }] : [];
    }).filter(({ keys }) => reaches(from, keys, after)), from);
    if (!mine) continue;
    const found = shortestEdit(start, goal, everyday, 1500);
    // The same change from a better place in the word.
    const same = found && known.find((w) => formatKeys(found).endsWith(w.keys));
    if (found && !same && weigh(from, found) < weigh(from, mine.keys) - SPARE) continue;
    const best = same && weigh(from, found) <= weigh(from, mine.keys) ? { keys: found, about: same.needs[0] } : mine;
    const task = asTask(kind, { say, start, goal, keys: best.keys, about: best.about }, met);
    if (task) return task;
  }
  return null;
}

const shortestOf = <T extends { keys: readonly VimKey[] }>(ways: readonly T[], from: VimState): T | null =>
  ways.length === 0 ? null : ways.reduce((a, b) => (weigh(from, b.keys) < weigh(from, a.keys) ? b : a));

function reaches(from: VimState, keys: readonly VimKey[], after: readonly string[]): boolean {
  const { state, fine } = play(from, keys);
  return fine && state.mode === "normal" && sameLines(state.lines, after);
}

function asTask(kind: string, { say, start, goal, keys, about }: { say: string; start: string; goal: string; keys: readonly VimKey[]; about: string }, met: Met): VimTask | null {
  const { state, events } = play(createVim(start), keys);
  const used = [...skillsUsed(events)];
  if (used.some((id) => !met.has(id))) return null;
  // Esc and the steps are in nearly all of them.
  const skills = unique([about, ...used.filter((id) => id !== "esc" && id !== "hjkl")]);
  const task: VimTask = { id: `edit-${kind}-${shortHash(`${start}\n${goal}`)}`, say, start, goal, best: formatKeys(keys), skills, why: vimSkill(about)?.does };
  return isReached(task, state, events) ? task : null;
}

/** Any letter or sign, and often the very first place, as when a file is opened. */
function placesToStand(rng: Rng, lines: readonly string[]): Pos[] {
  const good = places(rng, lines).filter(({ line, col }) => lines[line][col] !== " ").slice(0, 6);
  return rng.next() < 0.3 ? [{ line: 0, col: 0 }, ...good] : good;
}
