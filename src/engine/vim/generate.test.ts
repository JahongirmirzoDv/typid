import { describe, expect, it } from "vitest";
import { VIM_HABITS, vimHabit } from "@/content/vim/habits";
import { skillsUsed } from "@/content/vim/match";
import * as texts from "@/content/vim/scenes";
import { VIM_SKILLS } from "@/content/vim/skills";
import type { VimTask } from "@/content/vim/types";
import { VIM_UNITS } from "@/content/vim/units";
import { createRng } from "@/engine/rng";
import { betterWay, findHabits } from "./coach";
import { isSaid, makeEdit, makeHop, makePredict, makeSay, makeSlow } from "./generate";
import type { SayItem } from "./generate.types";
import { createVim, parseKeys, parseMarked, run, type VimEvent } from "./index";
import { shortestEdit, shortestMove, weigh } from "./solver";
import { isReached, keyCost, startTask } from "./task";

const SEEDS = Array.from({ length: 300 }, (_, i) => i);
const LONG = 120_000;

const EVERYTHING = new Set(VIM_SKILLS.map((s) => s.id));
const STAGE_2 = new Set(VIM_UNITS.filter((u) => u.stage === "start" || u.stage === "move").flatMap((u) => u.teaches));
const FIRST_UNIT = new Set(["insert", "esc", "hjkl", "delete-char", "append", "undo"]);
const LEARNERS = [
  { name: "after stage 2", met: STAGE_2 },
  { name: "who knows all", met: EVERYTHING },
];

const failed = (events: readonly VimEvent[]) => events.some((e) => e.type === "command" && e.failed);
const unknown = (events: readonly VimEvent[], met: ReadonlySet<string>) => [...skillsUsed(events)].filter((id) => !met.has(id));

/** What is wrong with keys as an answer to a task. */
function wrongWith(task: VimTask, keys: string, met: ReadonlySet<string>): string[] {
  const { state, events } = run(startTask(task), keys);
  return [
    ...(isReached(task, state, events) ? [] : [`${keys} does not reach the goal`]),
    ...(failed(events) ? [`a command of ${keys} fails`] : []),
    ...unknown(events, met).map((id) => `${keys} needs ${id}`),
  ];
}
/** The rules of docs/VIM.md for the text and the words of a task. */
function badText(text: string, say: string): string[] {
  const { lines } = parseMarked(text);
  return [
    ...(lines.length > 12 ? ["too many lines"] : []),
    ...lines.filter((l) => l.length > 60).map((l) => `too long: ${l}`),
    ...(/\b(?:foo|bar|baz)\b/.test(text) ? ["foo"] : []),
    ...(/^[A-Z].*[.?!"]$/.test(say) || / Delete \S+$/.test(say) ? [] : [`not a sentence: ${say}`]),
    ...(/undefined|null\b(?!;)|NaN|\.\.|  |"" /.test(say) ? [`broken: ${say}`] : []),
  ];
}

describe("the texts", () => {
  const banks = Object.entries(texts).filter((e): e is [string, readonly string[]] => Array.isArray(e[1]) && typeof e[1][0] === "string");
  const lists = [...texts.LISTS, ...texts.IN_ORDER, ...texts.BLOCKS.map((b) => b.lines), ...texts.BODIES.map((b) => b.lines), ...texts.REPEATED.map((r) => r.lines), ...texts.SCENES.map((s) => s.lines)];

  it("are plain, short, and wrong in one place", () => {
    const lines = [...lists.flat(), ...banks.flatMap(([, bank]) => bank.flatMap((l) => [l.replace(/«([^|]*)\|([^»]*)»/g, "$1"), l.replace(/«([^|]*)\|([^»]*)»/g, "$2")]))];
    expect(lines.filter((l) => l.length > 60 || /[^ -~]|\s$|[«|»]/.test(l.replace(/ \|\| /g, "")))).toEqual(lines.filter((l) => l.endsWith(" ")));
    expect(lists.filter((l) => l.length > 12)).toEqual([]);
    for (const [name, bank] of banks) {
      const gaps = name === "TWO_GAPS" ? 2 : name === "LEFTOVERS" ? 0 : 1;
      expect(bank.filter((l) => l.split("«").length - 1 !== gaps), name).toEqual([]);
    }
  });
  it("repeat a word where it is needed, and no line where it is not", () => {
    // Five times: the slow way for them is a change, a search and four dots.
    for (const r of texts.REPEATED) expect(r.lines.join("\n").split(r.old).length - 1, r.old).toBe(5);
    for (const list of [...texts.LISTS, ...texts.IN_ORDER]) expect(new Set(list).size).toBe(list.length);
  });
});

describe("makeHop", () => {
  it.each(LEARNERS)("gives places worth a real move, for a learner $name", ({ met }) => {
    let lineChanges = 0;
    for (const seed of SEEDS) {
      const round = makeHop(createRng(seed), met, 4)!;
      const { lines, cursor } = parseMarked(round.start);
      expect(badText(round.start, "Go."), `${seed}`).toEqual([]);
      expect(round.targets, `${seed}`).toHaveLength(4);
      // No place twice.
      expect(new Set([cursor, ...round.targets].map((t) => `${t.line},${t.col}`)).size, `${seed}`).toBe(5);
      lineChanges += new Set(round.targets.map((t) => t.line)).size;
      let from = cursor;
      for (const to of round.targets) {
        expect(lines[to.line][to.col], `${seed}`).toMatch(/\S/);
        const steps = Math.abs(to.line - from.line) + Math.abs(to.col - from.col);
        const best = shortestMove(lines, from, to, met)!;
        const end = run(createVim({ lines, cursor: from }), best.join(""));
        expect(end.state.cursor, `${seed}`).toEqual({ line: to.line, col: to.col });
        expect(unknown(end.events, met), `${seed}`).toEqual([]);
        expect(steps, `${seed}`).toBeGreaterThanOrEqual(3);
        expect(best.length, `${seed} ${best.join("")}`).toBeLessThan(steps);
        from = to;
      }
    }
    // Four places stand in more than three different lines, most of the time.
    expect(lineChanges / SEEDS.length).toBeGreaterThan(3);
  }, LONG);

  it("needs steps and one better move", () => {
    expect(makeHop(createRng(1), new Set(["hjkl"]), 5)).toBeNull();
    expect(makeHop(createRng(1), new Set(["word-forward"]), 5)).toBeNull();
    expect(makeHop(createRng(1), new Set(["hjkl", "word-forward"]), 5)?.targets).toHaveLength(5);
  });
});

describe("makeEdit", () => {
  it.each(LEARNERS)("gives tasks with a good answer, for a learner $name", ({ met }) => {
    for (const seed of SEEDS) {
      const task = makeEdit(createRng(seed), met)!;
      const where = `${seed} ${task.say} ${task.best}`;
      expect(wrongWith(task, task.best, met), where).toEqual([]);
      expect([...badText(task.start, task.say), ...badText(task.goal, task.say)], where).toEqual([]);
      expect(task.id, where).toMatch(/^edit-[a-z0-9-]+$/);
      expect(task.id!.length, where).toBeLessThanOrEqual(60);
      expect(parseMarked(task.start).lines, where).not.toEqual(task.goal.split("\n"));
      expect(task.skills.length, where).toBeGreaterThan(0);
      expect(task.skills.filter((id) => !met.has(id)), where).toEqual([]);
      // What the sentence names is there, before or after.
      for (const [, name] of task.say.matchAll(/"([^"]+)"/g)) expect(`${parseMarked(task.start).lines.join("\n")}\n${task.goal}`, where).toContain(name);
    }
  }, LONG);

  it("is hardly ever beaten by the solver, and never by more than two keys", () => {
    for (const seed of SEEDS.slice(0, 60)) {
      const task = makeEdit(createRng(seed), EVERYTHING)!;
      const from = startTask(task);
      const everyday = new Set([...EVERYTHING].filter((id) => !["screen-lines", "half-page", "till"].includes(id)));
      const found = shortestEdit(task.start, task.goal, everyday);
      if (found) expect(weigh(from, parseKeys(task.best)) - weigh(from, found), `${seed} ${task.best} ${found.join("")}`).toBeLessThanOrEqual(2);
    }
  }, LONG);

  it("says the change that the goal shows", () => {
    let seen = 0;
    for (const seed of SEEDS) {
      // The commands of stage 2 and a few that keep the search small.
      const { say, start, goal } = makeEdit(createRng(`words ${seed}`), new Set([...STAGE_2, "delete-move", "delete-line", "count-up"]))!;
      const before = parseMarked(start).lines.join("\n");
      const change = /^Change "(.+)" to "(.+)"\.$/.exec(say) ?? /^Change the number (\d+) to (\d+)\.$/.exec(say) ?? /^The word "(.+)" is spelled wrong\. Make it "(.+)"\.$/.exec(say);
      const drop = /^Delete the word "(.+)"\.$/.exec(say);
      const line = /^Delete the line "(.+)"\.$/.exec(say) ?? /^Somebody forgot this line in the code: (.+) Delete it\.$/.exec(say);
      if (change) expect(before.split(change[1]).join(change[2]), say).toBe(goal);
      else if (drop) expect(before.replace(`${drop[1]} `, ""), say).toBe(goal);
      else if (line) expect(before.split("\n").filter((l) => l !== line[1]).join("\n"), say).toBe(goal);
      else continue;
      seen++;
    }
    expect(seen).toBeGreaterThan(150);
  }, LONG);

  it("needs something that changes text", () => {
    expect(makeEdit(createRng(1), new Set())).toBeNull();
    expect(makeEdit(createRng(1), new Set(["hjkl", "word-forward"]))).toBeNull();
  });
});

/** What a sentence is about, read from the text without Vim. Lines end with "\n" when they are taken whole. */
const TAKEN: readonly [RegExp, (row: string, col: number, m: RegExpExecArray, lines: readonly string[], line: number) => string][] = [
  [/the word you are in, with the space beside it/, (row, col) => /^\w*/.exec(row.slice(col))![0].replace(/^/, /\w*$/.exec(row.slice(0, col))![0]) + " "],
  [/the word you are in/, (row, col) => /\w*$/.exec(row.slice(0, col))![0] + /^\w*/.exec(row.slice(col))![0]],
  [/the big word you are in, with the space beside it/, (row, col) => /\S*$/.exec(row.slice(0, col))![0] + /^\S*/.exec(row.slice(col))![0] + " "],
  [/the big word you are in/, (row, col) => /\S*$/.exec(row.slice(0, col))![0] + /^\S*/.exec(row.slice(col))![0]],
  [/from here to the next word/, (row, col) => /^\w* /.exec(row.slice(col))![0]],
  [/from here to the end of this word/, (row, col) => /^\w*/.exec(row.slice(col))![0]],
  [/from here back to the start of this word/, (row, col) => /\w*$/.exec(row.slice(0, col))![0]],
  [/from here to the next big word/, (row, col) => /^\S* /.exec(row.slice(col))![0]],
  [/from here to the end of this big word/, (row, col) => /^\S*/.exec(row.slice(col))![0]],
  [/from here back to the start of this big word/, (row, col) => /\S*$/.exec(row.slice(0, col))![0]],
  [/from here to the end of the line/, (row, col) => row.slice(col)],
  [/from here back to the start of the line/, (row, col) => row.slice(0, col)],
  [/from here back to the first letter of the line/, (row, col) => row.slice(0, col).trimStart()],
  [/from here up to the (?:next )?(?!word)(.+?)\./, (row, col, m) => row.slice(col, row.indexOf(signOf(m[1]), col + 1))],
  [/from here to the (?:next )?(.+), and the .+ too/, (row, col, m) => row.slice(col, row.indexOf(signOf(m[1]), col + 1) + 1)],
  [/from here back to the (?:last )?(.+), and the .+ too/, (row, col, m) => row.slice(row.lastIndexOf(signOf(m[1]), col - 1), col)],
  [/from here back to the (?!empty)(?:last )?(.+?)\. (?:The|Leave)/, (row, col, m) => row.slice(row.lastIndexOf(signOf(m[1]), col - 1) + 1, col)],
  [/from here up to the word "(.+)"/, (row, col, m, lines, line) => { const text = [row.slice(col), ...lines.slice(line + 1)].join("\n"); return text.slice(0, text.indexOf(m[1])); }],
  [/the text inside the (single )?quotes/, (row, col, m) => quoted(row, col, m[1] ? "'" : '"').slice(1, -1)],
  [/the (single )?quotes and all that is in them, with the space beside them/, (row, col, m) => {
    const text = quoted(row, col, m[1] ? "'" : '"');
    return row.includes(`${text} `) ? `${text} ` : ` ${text}`;
  }],
  [/the (single )?quotes and all that is in them\./, (row, col, m) => quoted(row, col, m[1] ? "'" : '"')],
  [/this line and the one below/, (_, __, ___, lines, line) => `${lines.slice(line, line + 2).join("\n")}\n`],
  [/this line and the one above/, (_, __, ___, lines, line) => `${lines.slice(line - 1, line + 1).join("\n")}\n`],
  [/this line and all lines below it/, (_, __, ___, lines, line) => `${lines.slice(line).join("\n")}\n`],
  [/this line and all lines above it/, (_, __, ___, lines, line) => `${lines.slice(0, line + 1).join("\n")}\n`],
  [/(two|three|four|five) lines, from this one down/, (_, __, m, lines, line) => `${lines.slice(line, line + 2 + ["two", "three", "four", "five"].indexOf(m[1])).join("\n")}\n`],
  [/(two|three) words, from here on/, (row, col, m) => new RegExp(`^(?:\\w+ ){${m[1] === "two" ? 2 : 3}}`).exec(row.slice(col))![0]],
  [/^\w+ this line\./, (row) => `${row}\n`],
  [/the sentence you are in, with the space after it/, (row, col) => `${sentence(row, col)} `],
  [/the sentence you are in/, (row, col) => sentence(row, col)],
];
const SIGNS: Readonly<Record<string, string>> = {
  comma: ",", "full stop": ".", semicolon: ";", colon: ":", "opening bracket": "(", "closing bracket": ")", "equals sign": "=", quote: '"', "single quote": "'", "exclamation mark": "!", "question mark": "?",
  "opening brace": "{", "closing brace": "}", "opening square bracket": "[", "closing square bracket": "]", hyphen: "-", slash: "/", "<": "<", ">": ">",
};
const signOf = (name: string): string => SIGNS[name] ?? /^letter (.)$/.exec(name)![1];
function quoted(row: string, col: number, quote: string): string {
  const from = row.lastIndexOf(quote, col - 1);
  return row.slice(from, row.indexOf(quote, col) + 1);
}
/** Sentences of these texts end with . ! or ? and what closes, before a space or the end of the line. */
const sentence = (row: string, col: number): string => Array.from(row.matchAll(/\S.*?[.!?]["')]*(?= |$)/g)).find((m) => m.index <= col && col < m.index + m[0].length)![0];

describe("makeSay", () => {
  it.each(LEARNERS)("gives a command that was met and does something, for a learner $name", ({ met }) => {
    for (const seed of SEEDS) {
      const item = makeSay(createRng(seed), met)!;
      const where = `${seed} ${item.say} ${item.best}`;
      const start = startTask(item);
      const { state, events } = run(start, item.best);
      expect(isSaid(item, parseKeys(item.best)), where).toBe(true);
      expect([state.pending, state.prompt, failed(events)], where).toEqual(["", "", false]);
      expect(isSaid(item, parseKeys("j")) && item.best !== "j" && isSaid(item, parseKeys("k")), where).toBe(false);
      expect(item.skills.filter((id) => !met.has(id)), where).toEqual([]);
      expect(unknown(events, met), where).toEqual([]);
      // Never with a key that a browser keeps, and never with one that the sentence gives away.
      expect(item.best, where).not.toMatch(/<C-[wnt]>/);
      expect(item.say, where).toMatch(/^[A-Z][^`]*[.]$/);
      expect(item.say, where).not.toMatch(/undefined|null\b|  |""/);
    }
  }, LONG);

  it("says in words exactly what an action takes", () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 3000; seed++) {
      const item = makeSay(createRng(`words ${seed}`), EVERYTHING)!;
      const verb = /^(Delete|Change|Copy|Make) (?!all lines|every|lines|a small)/.exec(item.say)?.[1];
      if (!verb || item.before || item.best.startsWith(":") || item.best.startsWith('"')) continue;
      const rule = TAKEN.find(([words]) => words.test(item.say));
      if (!rule) continue;
      const start = startTask(item);
      const { line, col } = start.cursor;
      const named = rule[1](start.lines[line], col, rule[0].exec(item.say)!, start.lines, line);
      // c with words leaves the last space, as cw does.
      const taken = /^c\d*w$/.test(item.best) ? named.trimEnd() : named;
      const { state } = run(start, item.best);
      const where = `${item.say} ${item.best}\n${item.start}`;
      seen.add(rule[0].source);
      if (verb === "Make") {
        // Only case has changed, and only in what was named.
        const big = item.say.includes("capitals") ? taken.toUpperCase() : taken.toLowerCase();
        expect(state.lines.join("\n"), where).toContain(big.trimEnd());
        expect(state.lines.join("\n").toLowerCase(), where).toBe(start.lines.join("\n").toLowerCase());
        continue;
      }
      const slot = state.registers['"']!;
      expect(slot.text + (slot.kind === "line" ? "\n" : ""), where).toBe(taken);
      expect(state.mode, where).toBe(verb === "Change" ? "insert" : "normal");
      const whole = start.lines.join("\n").length;
      if (verb === "Copy") expect(state.lines, where).toEqual(start.lines);
      // Changed lines leave an empty one behind, and the last line has no line break to lose.
      else if (!taken.endsWith("\n")) expect(state.lines.join("\n").length, where).toBe(whole - taken.length);
    }
    // Nearly every rule above has met its sentence.
    expect(TAKEN.filter(([words]) => !seen.has(words.source)).map(([words]) => words.source)).toEqual([]);
  }, LONG);

  it("says where a move goes", () => {
    let seen = 0;
    for (let seed = 0; seed < 1500; seed++) {
      const item = makeSay(createRng(`moves ${seed}`), EVERYTHING)!;
      const start = startTask(item);
      const { state } = run(start, item.best);
      const row = start.lines[start.cursor.line];
      const line = /^Go to line (\d+)\.$/.exec(item.say);
      const search = /^Search (?:upwards )?for the word "(.+)"\.$/.exec(item.say);
      const jump = /^Jump onto the next (.+) in the line\.$/.exec(item.say);
      const before = /^Jump to just before the next (.+) in the line\.$/.exec(item.say);
      if (line) expect(state.cursor.line, item.say).toBe(Number(line[1]) - 1);
      else if (search) expect(state.lines[state.cursor.line].slice(state.cursor.col), item.say).toMatch(new RegExp(`^${search[1]}`));
      else if (jump) expect(state.cursor.col, item.say).toBe(row.indexOf(signOf(jump[1]), start.cursor.col + 1));
      else if (before) expect(state.cursor.col, item.say).toBe(row.indexOf(signOf(before[1]), start.cursor.col + 1) - 1);
      else if (item.say === "Go to the end of the line.") expect(state.cursor.col).toBe(row.length - 1);
      else if (item.say === "Go to the start of the next word.") expect(row.slice(start.cursor.col, state.cursor.col)).toMatch(/^\w+ $/);
      else continue;
      seen++;
    }
    expect(seen).toBeGreaterThan(50);
  }, LONG);

  it("has something to say from the first unit on, and nothing before", () => {
    expect(makeSay(createRng(1), new Set())).toBeNull();
    for (const seed of SEEDS) expect(makeSay(createRng(seed), FIRST_UNIT), `${seed}`).not.toBeNull();
  });
});

describe("isSaid", () => {
  const said = (item: Partial<SayItem> & Pick<SayItem, "start" | "best">, keys: string) => isSaid({ say: "", skills: [], ...item }, parseKeys(keys));

  it("takes every way that leaves the same", () => {
    expect(said({ start: "one ▮two three", best: "diw" }, "de")).toBe(true);
    expect(said({ start: 'say "hel▮lo" now', best: 'ci"' }, 'vi"c')).toBe(true);
    expect(said({ start: "▮one\ntwo\nthree", best: "2dd" }, "dj")).toBe(true);
    expect(said({ start: "on▮e two", best: "D" }, "d$")).toBe(true);
  });
  it("sees the space, the slot, the mode and the cursor", () => {
    expect(said({ start: "one ▮two three", best: "diw" }, "daw")).toBe(false);
    // Both leave "one ", but the slot holds another text: "three" and "three" with a line break would differ too.
    expect(said({ start: "one ▮two", best: "yiw" }, "y0")).toBe(false);
    expect(said({ start: "one ▮two", best: "ciw" }, "diw")).toBe(false);
    expect(said({ start: "▮one two", best: "w" }, "e")).toBe(false);
    expect(said({ start: "▮one two", best: '"ayw' }, "yw")).toBe(false);
  });
  it("waits for the end of a command", () => {
    expect(said({ start: "one ▮two three", best: "diw" }, "di")).toBe(false);
    expect(said({ start: "▮one two", best: "/two<CR>" }, "/two")).toBe(false);
  });
  it("looks at the window where the command moves only that", () => {
    const start = Array.from({ length: 60 }, (_, i) => `${i === 30 ? "▮" : ""}line ${i + 1}`).join("\n");
    expect(said({ start, best: "zt" }, "zt")).toBe(true);
    expect(said({ start, best: "zt" }, "zb")).toBe(false);
  });
  it("begins after the keys that were pressed before", () => {
    expect(said({ start: "▮one two", before: "x", best: "u" }, "u")).toBe(true);
    expect(said({ start: "▮one two", before: "x", best: "u" }, "x")).toBe(false);
    expect(said({ start: "▮one two", before: "ired ", best: "<Esc>" }, "<Esc>")).toBe(true);
  });
});

describe("makePredict", () => {
  it.each(LEARNERS)("asks for what the engine does, for a learner $name", ({ met }) => {
    const places = [0, 0, 0, 0];
    for (const seed of SEEDS) {
      const item = makePredict(createRng(seed), met)!;
      const where = `${seed} ${item.keys}\n${item.start}`;
      const { state, events } = run(createVim(item.start), item.keys);
      const right = parseMarked(item.choices[item.answer]);
      expect([right.lines, right.cursor], where).toEqual([state.lines, state.cursor]);
      expect([state.mode, state.pending, failed(events)], where).toEqual(["normal", "", false]);
      expect([3, 4], where).toContain(item.choices.length);
      expect(new Set(item.choices).size, where).toBe(item.choices.length);
      // An edit is told apart by its text, never by the cursor alone.
      const texts = item.choices.map((c) => parseMarked(c).lines.join("\n"));
      if (state.lines.join("\n") !== parseMarked(item.start).lines.join("\n")) expect(new Set(texts).size, where).toBe(texts.length);
      expect(item.choices[item.answer], where).not.toBe(item.start);
      expect(badText(item.start, "Go."), where).toEqual([]);
      expect(parseMarked(item.start).lines.length, where).toBeLessThanOrEqual(5);
      expect(item.skills.filter((id) => !met.has(id)), where).toEqual([]);
      expect(unknown(events, met), where).toEqual([]);
      // The parts that are named are parts of the keys.
      expect(item.why, where).toMatch(/^[^`]*`[^`]+`.*\.$/);
      const [first] = /`([^`]+)`/.exec(item.why)!.slice(1);
      if (!/Ctrl|^[0,2-5]+$|^[%]$/.test(first)) expect(item.keys, where).toContain(first);
      places[item.answer]++;
    }
    // The right one is not always at the same place: 300 / 4 = 75 on average.
    for (const n of places) expect(n).toBeGreaterThan(40);
  }, LONG);

  it("offers what the near commands do", () => {
    const near: Record<string, string[]> = { dw: ["de"], daw: ["diw"], diw: ["daw"], "x..": ["x."], yyp: ["yypp"], xp: ["x"] };
    const seen = new Set<string>();
    for (let seed = 0; seed < 4000 && seen.size < Object.keys(near).length; seed++) {
      const item = makePredict(createRng(`near ${seed}`), EVERYTHING)!;
      for (const other of near[item.keys] ?? []) {
        const { state } = run(createVim(item.start), other);
        expect(item.choices.map((c) => parseMarked(c).lines), item.keys).toContainEqual(state.lines);
        seen.add(item.keys);
      }
    }
    expect([...seen].sort()).toEqual(Object.keys(near).sort());
  }, LONG);

  it("has something to ask from the first unit on, and nothing before", () => {
    expect(makePredict(createRng(1), new Set())).toBeNull();
    for (const seed of SEEDS) expect(makePredict(createRng(seed), FIRST_UNIT), `${seed}`).not.toBeNull();
  });
});

describe("makeSlow", () => {
  const cost = (task: VimTask, keys: string) => { const c = keyCost(task, parseKeys(keys)); return c.command + c.typed; };
  function check(seed: number, met: ReadonlySet<string>, habit?: string) {
    const item = makeSlow(createRng(seed), met, habit)!;
    const { task, slow } = item;
    const where = `${seed} ${item.habit} ${task.say} ${slow} ${task.best}`;
    if (habit) expect(item.habit, where).toBe(habit);
    expect(wrongWith(task, task.best, met), where).toEqual([]);
    expect(wrongWith(task, slow, met), where).toEqual([]);
    expect([...badText(task.start, task.say), ...badText(task.goal, task.say)], where).toEqual([]);
    expect(task.skills.filter((id) => !met.has(id)), where).toEqual([]);
    // There are many ways out of steps and of selecting. For all others it is one of those that the coach names.
    if (!/^(?:steps|many-words|select)/.test(item.habit)) expect(task.skills.some((id) => vimHabit(item.habit)!.skills.includes(id)), where).toBe(true);
    const shown = (keys: string) => findHabits(startTask(task), parseKeys(keys), met).map((h) => h.id);
    if (item.habit !== "undo-too-far") expect(shown(slow), where).toContain(item.habit);
    // What it says about the short way is about the keys of the short way.
    expect(task.why, where).toBe(betterWay(item.habit, skillsUsed(run(startTask(task), task.best).events), met) ?? undefined);
    expect(shown(task.best), where).not.toContain(item.habit);
    expect(cost(task, slow) - cost(task, task.best), where).toBeGreaterThanOrEqual(["arrow-keys", "back-then-word"].includes(item.habit) ? 0 : 1);
    return item;
  }

  it.each(VIM_HABITS.map((h) => h.id))("shows the habit %s and its short way", (habit) => {
    for (const seed of SEEDS) check(seed, EVERYTHING, habit);
  }, LONG);

  it("takes any habit that a learner after stage 2 can already drop", () => {
    const habits = new Set(SEEDS.map((seed) => check(seed, STAGE_2).habit));
    // The others need a command of a later stage: A for "$a", dd with a count, and so on.
    expect([...habits].sort()).toEqual(["arrow-keys", "arrows-typing", "many-words", "same-change-again", "steps-down", "steps-sideways", "undo-too-far"]);
  }, LONG);

  it("gives nothing without the better way", () => {
    expect(makeSlow(createRng(1), new Set())).toBeNull();
    expect(makeSlow(createRng(1), STAGE_2, "end-then-append")).toBeNull();
    // A was met, but not the $ and the a of the slow way.
    expect(makeSlow(createRng(1), new Set(["append-line", "esc"]), "end-then-append")).toBeNull();
    expect(makeSlow(createRng(1), EVERYTHING, "no-such-habit")).toBeNull();
  });
});

describe("chance", () => {
  const makers: Record<string, (seed: string) => unknown> = {
    hop: (seed) => makeHop(createRng(seed), EVERYTHING, 3),
    edit: (seed) => makeEdit(createRng(seed), EVERYTHING),
    say: (seed) => makeSay(createRng(seed), EVERYTHING),
    predict: (seed) => makePredict(createRng(seed), EVERYTHING),
    slow: (seed) => makeSlow(createRng(seed), EVERYTHING),
  };
  it.each(Object.keys(makers))("gives the same %s for the same seed, and others for others", (name) => {
    const items = SEEDS.slice(0, 40).map((seed) => JSON.stringify(makers[name](`${seed}`)));
    expect(SEEDS.slice(0, 40).map((seed) => JSON.stringify(makers[name](`${seed}`)))).toEqual(items);
    expect(new Set(items).size).toBeGreaterThan(36);
  }, LONG);
});

