/** Drop the slow way: for every habit of `VIM_HABITS` a small task, the slow keys that nearly everybody presses, and the short ones. */
import { vimHabit } from "@/content/vim/habits";
import { skillsUsed } from "@/content/vim/match";
import { EXTRA_WORDS, IN_ORDER, LISTS, NEW_TAILS, QUOTED, BRACKETED, REPEATED, SAME_STARTS, SCENES, STARTS, TWO_GAPS, WORDS } from "@/content/vim/scenes";
import type { VimTask } from "@/content/vim/types";
import type { Rng } from "@/engine/rng";
import { betterWay, findHabits } from "../coach";
import type { SlowItem } from "../generate.types";
import { createVim, formatKeys, parseKeys, type Pos, type VimKey } from "../index";
import { shortestEdit, shortestMove } from "../solver";
import { isReached, keyCost } from "../task";
import { cut, firstOf, mark, newLine, numberWord, oldLine, play, shortHash, signName, spotAt, unique, wordStarts, type Met } from "./common";

interface Slow {
  say: string;
  lines: readonly string[];
  cursor: Pos;
  before?: string;
  /** The text to reach, or the place in it. */
  goal: readonly string[] | Pos;
  slow: string | readonly string[];
  /** The short way, the one the habit is about first. Of these and of the slow ones, the first that needs only what was met is taken. */
  best: readonly string[];
}

const at = (line: number, col: number): Pos => ({ line, col });
const typed = (text: string): string => formatKeys([...text] as VimKey[]);
const keysOf = (keys: readonly VimKey[] | null): string[] => (keys ? [formatKeys(keys)] : []);
/** A line of a bank with its place, alone or under another one. */
const pickCut = (rng: Rng, bank: readonly string[]) => cut(rng.pick(bank));
/** The two gaps of a line of TWO_GAPS. */
const gapsOf = (line: string) => line.split(/(?<=»[^«]*)(?=«)/).map(cut);
const listOf = (rng: Rng, size: number) => rng.shuffle(rng.pick(LISTS.filter((l) => l.length >= size))).slice(0, size);
const wordAt = (lines: readonly string[], { line, col }: Pos): string => /^\w+/.exec(lines[line].slice(col))![0];
const once = (lines: readonly string[], word: string): boolean => (lines.join("\n").match(new RegExp(`\\b${word}\\b`, "g")) ?? []).length === 1;

/** The start of a word that stands in the text once, so that its name says where to go. */
function wordToGo(rng: Rng, lines: readonly string[], fits: (p: Pos) => boolean): Pos | null {
  const good = wordStarts(lines).filter((p) => fits(p) && spotAt(lines, p).word.from === p.col && once(lines, wordAt(lines, p)));
  return good.length === 0 ? null : rng.pick(good);
}
const oneLine = (rng: Rng): string[] => [rng.pick(SCENES.flatMap((s) => s.lines).filter((l) => l.length > 30))];
const goTo = (lines: readonly string[], p: Pos): string => `Go to the start of the word "${wordAt(lines, p)}".`;

const MAKERS: Readonly<Record<string, (rng: Rng, met: Met) => Slow | null>> = {
  "steps-sideways": (rng, met) => {
    const lines = oneLine(rng);
    const from = at(0, lines[0].search(/\S/));
    const to = wordToGo(rng, lines, (p) => p.col - from.col >= 5 && p.col - from.col <= 14);
    return to && { say: goTo(lines, to), lines, cursor: from, goal: to, slow: "l".repeat(to.col - from.col), best: keysOf(shortestMove(lines, from, to, met)) };
  },
  "steps-down": (rng, met) => {
    const { lines } = rng.pick(SCENES);
    const n = 5 + rng.int(4);
    const from = at(rng.int(Math.max(1, lines.length - n)), 0);
    const to = at(from.line + n, 0);
    const begins = lines[to.line]?.split(" ").slice(0, 3).join(" ") ?? "";
    if (!/^\w/.test(begins) || lines.filter((l) => l.startsWith(begins)).length > 1) return null;
    return { say: `Go to the line that begins with "${begins}".`, lines, cursor: from, goal: to, slow: "j".repeat(n), best: keysOf(shortestMove(lines, from, to, met)) };
  },
  "arrow-keys": (rng, met) => {
    const lines = rng.pick(SCENES).lines.slice(0, 5);
    const ways = [[1, 2], [2, 1], [0, 3]].flatMap(([down, right]) => wordStarts(lines).map((from) => ({ from, down, right, to: at(from.line + down, from.col + right) })));
    const found = rng.shuffle(ways).find(({ from, to, down, right }) => {
      if (to.line >= lines.length || lines.slice(from.line, to.line + 1).some((l) => l.length <= to.col)) return false;
      const { kind, word } = spotAt(lines, to);
      // In the middle of a word, where nothing is shorter than steps.
      return kind === 2 && word.from < to.col && to.col < word.to && (shortestMove(lines, from, to, met)?.length ?? 0) >= down + right;
    });
    if (!found) return null;
    const { from, to, down, right } = found;
    const steps = [...(down ? [`${numberWord(down)} ${down === 1 ? "line" : "lines"} down`] : []), `${numberWord(right)} ${right === 1 ? "character" : "characters"} to the right`];
    return { say: `Go ${steps.join(" and ")}.`, lines, cursor: from, goal: to, slow: "<Down>".repeat(down) + "<Right>".repeat(right), best: ["j".repeat(down) + "l".repeat(right)] };
  },
  "arrows-typing": (rng) => {
    const [first, second] = gapsOf(rng.pick(TWO_GAPS));
    const old = oldLine(first);
    return {
      say: `Write "${first.new.trim()}" in front of "${first.after}", and "${second.new.trim()}" at the end.`,
      lines: [old],
      cursor: at(0, first.before.length),
      goal: [newLine(first) + second.new],
      slow: ["A", "$a"].map((end) => `${end}${typed(second.new)}${"<Left>".repeat(second.new.length + first.after.length)}${typed(first.new)}<Esc>`),
      best: ["A", "$a"].map((end) => `i${typed(first.new)}<Esc>${end}${typed(second.new)}<Esc>`),
    };
  },
  "many-words": (rng, met) => {
    const lines = oneLine(rng);
    const from = at(0, lines[0].search(/\S/));
    const n = 4 + rng.int(4);
    const to = play(createVim({ lines, cursor: from }), "w".repeat(n)).state.cursor;
    if (!/[A-Za-z]/.test(lines[0][to.col]) || !once(lines, wordAt(lines, to)) || wordAt(lines, to).length < 2) return null;
    return { say: goTo(lines, to), lines, cursor: from, goal: to, slow: "w".repeat(n), best: keysOf(shortestMove(lines, from, to, met)) };
  },
  "delete-one-by-one": (rng, met) => {
    const c = pickCut(rng, EXTRA_WORDS);
    const lines = [oldLine(c)];
    const cursor = at(0, c.before.length);
    return { say: `Delete the word "${c.old.trim()}".`, lines, cursor, goal: [newLine(c)], slow: "x".repeat(c.old.length), best: ["dw", "daw", ...keysOf(shortestEdit(mark({ lines, cursor }), newLine(c), met, 500))] };
  },
  "lines-one-by-one": (rng) => {
    const n = 3 + rng.int(2);
    const lines = listOf(rng, n + 2);
    const line = rng.int(3);
    return {
      say: `Delete ${numberWord(n)} lines, from "${lines[line]}" down to "${lines[line + n - 1]}".`,
      lines, cursor: at(line, 0), goal: lines.filter((_, i) => i < line || i >= line + n), slow: "dd".repeat(n), best: [`${n}dd`],
    };
  },
  "backspace-typing": (rng) => {
    const [old, right, ...lines] = listOf(rng, 5);
    return {
      say: `You are typing, and the new line is wrong. Make it "${right}".`,
      lines, cursor: at(0, 0), before: `o${typed(old)}`, goal: [lines[0], right, ...lines.slice(1)], slow: `${"<BS>".repeat(old.length)}${typed(right)}<Esc>`, best: [`<C-u>${typed(right)}<Esc>`],
    };
  },
  "end-then-append": (rng) => {
    // Two signs make only two different requests, so more often a word is missing there.
    if (rng.next() < 0.7) {
      const [first, last] = gapsOf(rng.pick(TWO_GAPS));
      const lines = [newLine(first)];
      return { say: `Write a space and "${last.new.trim()}" at the end of the line.`, lines, cursor: rng.pick(wordStarts(lines)), goal: [lines[0] + last.new], slow: `$a${typed(last.new)}<Esc>`, best: [`A${typed(last.new)}<Esc>`] };
    }
    const right = newLine(pickCut(rng, WORDS.filter((l) => /[.;]$/.test(l))));
    const lines = [right.slice(0, -1)];
    const cursor = rng.pick(wordStarts(lines));
    return { say: `The ${signName(right.slice(-1))} at the end of the line is missing. Put it there.`, lines, cursor, goal: [right], slow: `$a${right.slice(-1)}<Esc>`, best: [`A${right.slice(-1)}<Esc>`] };
  },
  "start-then-insert": (rng) => {
    const c = pickCut(rng, STARTS);
    const lines = [oldLine(c)];
    const cursor = rng.pick(wordStarts(lines));
    const text = /\w/.test(c.new) ? `"${c.new.trim()}"` : c.new.trim();
    return { say: `Write ${text} and a space at the start of the line${c.before ? ", in front of its first letter" : ""}.`, lines, cursor, goal: [newLine(c)], slow: `${c.before ? "^" : rng.pick(["0", "^"])}i${typed(c.new)}<Esc>`, best: [`I${typed(c.new)}<Esc>`] };
  },
  "end-then-enter": (rng) => {
    const goal = listOf(rng, 4);
    const line = 1 + rng.int(3);
    return { say: `Write a new line "${goal[line]}" below "${goal[line - 1]}".`, lines: goal.filter((_, i) => i !== line), cursor: at(line - 1, 0), goal, slow: `A<CR>${typed(goal[line])}<Esc>`, best: [`o${typed(goal[line])}<Esc>`] };
  },
  "up-then-open": (rng) => {
    const goal = rng.next() < 0.5 ? rng.pick(IN_ORDER) : listOf(rng, 5);
    const line = 1 + rng.int(goal.length - 2);
    return { say: `Write a new line "${goal[line]}" above "${goal[line + 1]}".`, lines: goal.filter((_, i) => i !== line), cursor: at(line, 0), goal, slow: `ko${typed(goal[line])}<Esc>`, best: [`O${typed(goal[line])}<Esc>`] };
  },
  "delete-then-insert": (rng) => {
    const c = pickCut(rng, WORDS);
    return { say: `Change "${c.old}" to "${c.new}".`, lines: [oldLine(c)], cursor: at(0, c.before.length), goal: [newLine(c)], slow: rng.pick([`dei${typed(c.new)}<Esc>`, `diwi${typed(c.new)}<Esc>`, `dwi${typed(c.new)} <Esc>`]), best: [`cw${typed(c.new)}<Esc>`, `ciw${typed(c.new)}<Esc>`] };
  },
  "delete-end-append": (rng) => {
    const c = pickCut(rng, NEW_TAILS);
    // Without the space, the text would be typed at the wrong side of it.
    return { say: `Change "${c.old}" to "${c.new}".`, lines: [oldLine(c)], cursor: at(0, c.before.length), goal: [newLine(c)], slow: `${rng.pick(["D", "d$"])}a${typed(c.new)}<Esc>`, best: [`C${typed(c.new)}<Esc>`] };
  },
  "back-then-word": (rng) => {
    const c = pickCut(rng, WORDS.filter((l) => cut(l).old.length > 3));
    const inside = at(0, c.before.length + 1 + rng.int(c.old.length - 2));
    return { say: `Change "${c.old}" to "${c.new}".`, lines: [oldLine(c)], cursor: inside, goal: [newLine(c)], slow: `bcw${typed(c.new)}<Esc>`, best: [`ciw${typed(c.new)}<Esc>`] };
  },
  "find-same-again": (rng) => {
    const lines = oneLine(rng);
    const from = at(0, lines[0].search(/\S/));
    const signs = unique([...lines[0].slice(from.col + 1)]).filter((ch) => signName(ch) !== null && [3, 4].includes(lines[0].slice(from.col + 1).split(ch).length - 1));
    if (signs.length === 0) return null;
    const ch = rng.pick(signs);
    const n = lines[0].slice(from.col + 1).split(ch).length - 1;
    // The one you start on would have to be counted too.
    return lines[0][from.col] === ch ? null : { say: `Go to the last ${signName(ch)} of the line. It is number ${numberWord(n)}.`, lines, cursor: from, goal: at(0, lines[0].lastIndexOf(ch)), slow: `f${ch}`.repeat(n), best: [`f${ch}${";".repeat(n - 1)}`] };
  },
  "find-then-back": (rng) => {
    const lines = oneLine(rng);
    const from = at(0, lines[0].search(/\S/));
    const signs = [..."(,;:.="].filter((ch) => lines[0].indexOf(ch) - from.col > 5);
    if (signs.length === 0) return null;
    const ch = rng.pick(signs);
    return { say: `Go to the last character before the ${lines[0].split(ch).length > 2 ? "first " : ""}${signName(ch)}.`, lines, cursor: from, goal: at(0, lines[0].indexOf(ch) - 1), slow: `f${ch}h`, best: [`t${ch}`] };
  },
  "select-then-act": (rng) => {
    const quoted = rng.next() < 0.5;
    const whole = rng.next() < 0.3;
    const c = pickCut(rng, whole ? WORDS : quoted ? QUOTED : BRACKETED);
    const thing = whole ? "iw" : `i${quoted ? c.before.slice(-1) : "("}`;
    const name = quoted ? "the text inside the quotes" : "what is inside the round brackets";
    const act = c.new === "" ? "d" : "c";
    const text = c.new === "" ? "" : `${typed(c.new)}<Esc>`;
    return {
      say: whole ? `Change "${c.old}" to "${c.new}".` : c.new === "" ? `Delete ${name}.` : `Change ${name} to ${c.new.replace(/\.$/, "")}.`,
      lines: [oldLine(c)], cursor: at(0, c.before.length + 1), goal: [newLine(c)], slow: `v${thing}${act}${text}`, best: [`${act}${thing}${text}`],
    };
  },
  "lines-then-delete": (rng) => {
    const n = 2 + rng.int(3);
    const lines = listOf(rng, n + 2);
    const line = rng.int(3);
    return {
      say: n === 2 ? `Delete the lines "${lines[line]}" and "${lines[line + 1]}".` : `Delete ${numberWord(n)} lines, from "${lines[line]}" down to "${lines[line + n - 1]}".`,
      lines, cursor: at(line, 0), goal: lines.filter((_, i) => i < line || i >= line + n), slow: `V${"j".repeat(n - 1)}d`, best: n === 2 ? ["dj", "2dd"] : [`${n}dd`],
    };
  },
  "same-change-again": (rng) => {
    const s = rng.pick(SAME_STARTS);
    const rest = rng.shuffle(s.rest).slice(0, 2 + rng.int(3));
    const change = `ciw${typed(s.new)}<Esc>`;
    // A longer word ends behind the old one in the next line.
    const down = s.new.length > s.old.length ? "j0" : "j";
    return {
      say: `Change "${s.old}" to "${s.new}" in ${rest.length === 2 ? "both" : `all ${numberWord(rest.length)}`} lines.`,
      lines: rest.map((r) => `${s.old} ${r}`), cursor: at(0, 0), goal: rest.map((r) => `${s.new} ${r}`), slow: rest.map(() => change).join(down), best: [change + `${down}.`.repeat(rest.length - 1)],
    };
  },
  "same-change-many": (rng) => {
    const r = rng.pick(REPEATED);
    const text = r.lines.join("\n");
    const lines = text.split("\n");
    const n = text.split(r.old).length - 1;
    const col = lines[0].indexOf(r.old);
    if (col < 0) return null;
    return { say: `Change "${r.old}" to "${r.new}" everywhere.`, lines, cursor: at(0, col), goal: text.split(r.old).join(r.new).split("\n"), slow: `ciw${r.new}<Esc>/${r.old}<CR>.${"n.".repeat(n - 2)}`, best: [`:%s/${r.old}/${r.new}/g<CR>`] };
  },
  "undo-too-far": (rng) => {
    const c = pickCut(rng, WORDS);
    const change = `ciw${typed(c.new)}<Esc>`;
    return { say: `You changed "${c.old}" to "${c.new}", and then pressed u once too often. Bring "${c.new}" back.`, lines: [oldLine(c)], cursor: at(0, c.before.length), before: `${change}xuu`, goal: [newLine(c)], slow: change, best: ["<C-r>"] };
  },
  "type-the-search": (rng) => {
    const lines = rng.pick([...SCENES, ...REPEATED]).lines;
    const twice = wordStarts(lines).filter((p) => spotAt(lines, p).word.from === p.col && wordAt(lines, p).length > 2 && !once(lines, wordAt(lines, p)));
    if (twice.length === 0) return null;
    const from = rng.pick(twice);
    const word = wordAt(lines, from);
    const slow = `/${word}<CR>`;
    return { say: `Go to the next place where the word "${word}" stands.`, lines, cursor: from, goal: play(createVim({ lines, cursor: from }), "*").state.cursor, slow, best: ["*"] };
  },
  "lost-copy": (rng) => {
    const [kept, wrong, ...rest] = listOf(rng, 4);
    return {
      say: `Copy the line "${kept}", delete the line "${wrong}", and put the copy in its place.`,
      lines: [kept, wrong, ...rest], cursor: at(0, 0), goal: [kept, kept, ...rest], slow: "yyjddPukyyjP", best: ['yyjdd"0P'],
    };
  },
};

/** The ids of the habits that there are slow ways for: all of them. */
const SLOW_HABITS: readonly string[] = Object.keys(MAKERS);

/** A task with the slow way that shows a habit, and the short way. Without a habit, any of those that were met. */
export function makeSlow(rng: Rng, met: Met, habit?: string): SlowItem | null {
  const ids = habit === undefined ? rng.shuffle(SLOW_HABITS) : [habit];
  for (const id of ids) {
    // No better way was met: then there is nothing to drop yet.
    if (!vimHabit(id)?.skills.some((skill) => met.has(skill))) continue;
    const item = firstOf(80, () => {
      const made = MAKERS[id]?.(rng, met);
      return made ? asItem(id, made, met) : null;
    });
    if (item) return item;
  }
  return null;
}

function asItem(habit: string, { say, lines, cursor, before, goal, slow: ways, best }: Slow, met: Met): SlowItem | null {
  const start = mark({ lines, cursor });
  const goalText = isPlace(goal) ? mark({ lines, cursor: goal }) : goal.join("\n");
  const bare: Omit<VimTask, "best" | "skills"> = { say, start, goal: goalText, ...(before ? { before } : {}) };
  const from = before ? play(createVim(start), before).state : createVim(start);
  /** The skills of a way that reaches the goal with nothing that was not met. */
  const skillsOf = (keys: string): string[] | null => {
    const { state, events, fine } = play(from, keys);
    const used = [...skillsUsed(events)];
    return fine && isReached({ ...bare, best: keys, skills: [] }, state, events) && used.every((id) => met.has(id)) ? used : null;
  };
  const slow = (typeof ways === "string" ? [ways] : ways).find((keys) => skillsOf(keys) !== null && (habit === UNSEEN || shows(habit, parseKeys(keys))));
  if (slow === undefined) return null;
  const good = best.find((keys) => skillsOf(keys) !== null && !shows(habit, parseKeys(keys)));
  if (good === undefined) return null;
  const cost = (keys: readonly VimKey[]) => { const c = keyCost(bare, keys); return c.command + c.typed; };
  if (cost(parseKeys(slow)) - cost(parseKeys(good)) < (AS_LONG.has(habit) ? 0 : 1)) return null;
  const used = skillsOf(good)!;
  const better = vimHabit(habit)!.skills.find((id) => used.includes(id));
  const skills = unique([...(better ? [better] : []), ...used.filter((id) => id !== "esc" || habit === "arrows-typing")]);
  if (skills.length === 0) return null;
  const why = betterWay(habit, new Set(used), met);
  const task: VimTask = { id: `slow-${habit}-${shortHash(`${start}\n${goalText}`)}`, ...bare, best: good, skills, ...(why && { why }) };
  return { habit, task, slow };

  function shows(id: string, keys: readonly VimKey[]): boolean {
    return findHabits(from, keys, met).some((h) => h.id === id);
  }
}

/** Not more keys, but a long way for the hand, or a change that the dot cannot do from the middle of a word. */
const AS_LONG: ReadonlySet<string> = new Set(["arrow-keys", "back-then-word"]);
/** Nothing in the keys alone shows it. */
const UNSEEN = "undo-too-far";
const isPlace = (goal: readonly string[] | Pos): goal is Pos => !Array.isArray(goal);

