import { describe, expect, it } from "vitest";
import { VIM_STAGES, VIM_UNITS } from "@/content/vim/units";
import { loadPool } from "@/content/vim/pool";
import type { VimQuestion, VimTask } from "@/content/vim/types";
import { DAY_MS } from "@/engine/review";
import { endOfDay } from "@/store/db";
import { createRng } from "@/engine/rng";
import { newVimKnowledge, recordVim, type VimKnowledge } from "@/engine/vimSkill";
import { ROUND_TASKS } from "./catalog";
import { arrange, dailyTask, mixCommand, pickReviews, pickTasks, taskKey, weightOf, type PickInput } from "./pick";
import { MODE_WANTS, wantedTasks } from "./wants";

const NOON = new Date(2026, 11, 28, 12).getTime();
const pools = Object.fromEntries(await Promise.all(VIM_STAGES.map(async ({ id }) => [id, await loadPool(id)] as const)));
const metUpTo = (unit: string) => VIM_UNITS.slice(0, VIM_UNITS.findIndex((u) => u.id === unit) + 1).flatMap((u) => u.teaches);
const notesOf = (ids: readonly string[], at = NOON) => Object.fromEntries(ids.map((id) => [id, newVimKnowledge(id, at)]));
const lit = { streak: 3, lastDay: "2026-12-20", lit: true };
const known = (id: string, over: Partial<VimKnowledge> = {}): VimKnowledge => ({ ...newVimKnowledge(id, NOON), know: lit, do: lit, choose: lit, ...over });

const task = (id: string, ...skills: string[]): VimTask => ({ id, say: id, start: "a", goal: "b", best: "x", skills });
const input = (over: Partial<PickInput> = {}): PickInput => ({ tasks: [], notes: {}, seen: new Set(), until: endOfDay(NOON), rng: createRng(1), ...over });

describe("weightOf", () => {
  it("is higher for a command that is due, weak or missed than for one that is learned", () => {
    const due = known("find", { review: { box: 1, due: NOON - DAY_MS, last: null } });
    const later = known("find", { review: { box: 1, due: NOON + DAY_MS, last: null } });
    const weak = { ...later, do: { ...lit, lit: false } };
    const missed = recordVim(later, "do", false, { day: "2026-12-28", now: NOON, until: NOON, lights: ["know", "do", "choose"] });
    expect(weightOf(later, NOON)).toBe(1);
    expect(weightOf(due, NOON)).toBeGreaterThan(weightOf(weak, NOON));
    expect(weightOf(weak, NOON)).toBeGreaterThan(weightOf(later, NOON));
    expect(weightOf(missed, NOON)).toBeGreaterThan(weightOf(weak, NOON));
    // Never met: as weak as can be, but nothing says that it was missed.
    expect(weightOf(undefined, NOON)).toBe(weightOf(newVimKnowledge("find", NOON), NOON));
  });

  it("goes by the learner's day: what falls due this evening is due all day", () => {
    const tonight = known("find", { review: { box: 1, due: new Date(2026, 11, 28, 20).getTime(), last: null } });
    const tomorrow = known("find", { review: { box: 1, due: new Date(2026, 11, 29, 0, 5).getTime(), last: null } });
    const morning = new Date(2026, 11, 28, 7).getTime();
    expect(weightOf(tonight, endOfDay(morning))).toBe(4);
    expect(weightOf(tomorrow, endOfDay(morning))).toBe(1);
  });
});

describe("arrange", () => {
  it("never puts two of a kind side by side when that can be avoided", () => {
    for (let seed = 0; seed < 200; seed++) {
      const list = arrange(["a", "a", "a", "a", "a", "b", "b", "c", "d"], (x) => x, createRng(seed));
      for (let i = 1; i < list.length; i++) expect(list[i], `${seed}: ${list}`).not.toBe(list[i - 1]);
    }
  });

  it("keeps everything when it cannot be avoided", () => {
    expect(arrange(["a", "a", "a", "b"], (x) => x, createRng(3)).toSorted()).toEqual(["a", "a", "a", "b"]);
  });
});

describe("pickTasks", () => {
  const grammar = metUpTo("vim-dot");
  const tasks = wantedTasks("edit", ["start", "move", "type", "grammar"].flatMap((s) => pools[s].tasks));

  it("takes ten different tasks, only with commands that were met", () => {
    const met = new Set(grammar);
    for (let seed = 0; seed < 40; seed++) {
      const round = pickTasks("edit", input({ tasks, notes: notesOf(grammar), rng: createRng(seed) }));
      expect(round).toHaveLength(ROUND_TASKS);
      expect(new Set(round.map(taskKey)).size).toBe(ROUND_TASKS);
      for (const t of round) for (const id of t.skills) expect(met, `${t.id} ${id}`).toContain(id);
    }
  });

  it("never asks for the same command twice in a row", () => {
    for (let seed = 0; seed < 30; seed++) {
      const round = pickTasks("edit", input({ tasks, notes: notesOf(grammar), rng: createRng(seed) }));
      for (let i = 1; i < round.length; i++) expect(round[i].skills[0], `seed ${seed}`).not.toBe(round[i - 1].skills[0]);
    }
  });

  it("takes the same round for the same seed, and another one for another", () => {
    const pick = (seed: number) => pickTasks("edit", input({ tasks, notes: notesOf(grammar), rng: createRng(seed) })).map(taskKey);
    expect(pick(7)).toEqual(pick(7));
    expect(pick(7)).not.toEqual(pick(8));
  });

  it("takes nothing that was seen while there is something new, and then what was seen longest ago", () => {
    const few = Array.from({ length: 12 }, (_, i) => task(`t${i}`, i % 2 ? "insert" : "append"));
    const notes = notesOf(["insert", "append"]);
    // t0 to t7 were seen, t0 first. 4 are new, so the 6 seen longest ago fill the round: t0 to t5.
    const round = pickTasks("review", input({ tasks: few, notes, seen: new Set(few.slice(0, 8).map(taskKey)) })).map((t) => t.id);
    expect(round.toSorted()).toEqual(["t0", "t1", "t10", "t11", "t2", "t3", "t4", "t5", "t8", "t9"]);
  });

  it("takes weak and due commands more often than learned ones", () => {
    const many = ["insert", "append", "dot", "undo"].flatMap((id) => Array.from({ length: 10 }, (_, i) => task(`${id}${i}`, id)));
    const notes = {
      insert: known("insert", { review: { box: 3, due: NOON + DAY_MS, last: NOON } }),
      undo: known("undo", { review: { box: 3, due: NOON + DAY_MS, last: NOON } }),
      append: known("append", { review: { box: 0, due: NOON - 3 * DAY_MS, last: null } }),
      dot: { ...newVimKnowledge("dot", NOON - 3 * DAY_MS), missed: 2 },
    };
    const count: Record<string, number> = { insert: 0, append: 0, dot: 0, undo: 0 };
    for (let seed = 0; seed < 100; seed++) for (const t of pickTasks("review", input({ tasks: many, notes, rng: createRng(seed) }))) count[t.skills[0]]++;
    expect(count.append).toBeGreaterThan(1.3 * count.insert);
    expect(count.dot).toBeGreaterThan(1.3 * count.undo);
  });

  it("gives somebody new the tasks of the first two stages", () => {
    const first = wantedTasks("edit", ["start", "move"].flatMap((s) => pools[s].tasks));
    expect(pickTasks("edit", input({ tasks: first }))).toHaveLength(ROUND_TASKS);
  });

  it("can be tried before its unit: then with the first and easiest tasks", () => {
    const macros = wantedTasks("macro", pools.macros.tasks);
    const round = pickTasks("macro", input({ tasks: macros, notes: notesOf(["insert", "esc"]) }));
    expect(round.length).toBe(ROUND_TASKS);
    const place = round.map((t) => macros.indexOf(t));
    expect(Math.max(...place)).toBeLessThan(2 * ROUND_TASKS);
  });

  it("fills a round that would be very short with tasks that ask for little more", () => {
    const list = [task("own", "insert"), task("one more", "insert", "dot"), task("two more", "dot", "undo"), task("d", "redo"), task("e", "undo"), task("f", "dot"), task("g", "a", "b", "c")];
    const round = pickTasks("review", input({ tasks: list, notes: notesOf(["insert"]) })).map((t) => t.id);
    expect(round).toHaveLength(5);
    expect(round).toContain("own");
    expect(round).not.toContain("g");
  });

  it("mixes the Dot drill by the change that is repeated", () => {
    const dots = wantedTasks("dot", Object.values(pools).flatMap((p) => p.tasks));
    const all = notesOf(VIM_UNITS.flatMap((u) => u.teaches));
    for (let seed = 0; seed < 50; seed++) {
      const round = pickTasks("dot", input({ tasks: dots, notes: all, rng: createRng(seed) }));
      for (let i = 1; i < round.length; i++) expect(mixCommand("dot", round[i]), `seed ${seed}`).not.toBe(mixCommand("dot", round[i - 1]));
    }
  });

  it("starts with proofs where a mode has them, more often than chance would", () => {
    const lines = wantedTasks("lines", pools.ex.tasks);
    const share = lines.filter((t) => t.proof).length / lines.length;
    let proofs = 0;
    for (let seed = 0; seed < 50; seed++) proofs += pickTasks("lines", input({ tasks: lines, notes: notesOf(VIM_UNITS.flatMap((u) => u.teaches)), rng: createRng(seed) })).filter((t) => t.proof).length;
    expect(proofs / 500).toBeGreaterThan(1.3 * share);
    expect(MODE_WANTS.lines.prefers).toBeDefined();
  });

  it("gives nothing when there is nothing", () => {
    expect(pickTasks("edit", input())).toEqual([]);
  });
});

describe("pickReviews", () => {
  const tasks = wantedTasks("review", ["start", "move"].flatMap((s) => pools[s].tasks));
  const questions: VimQuestion[] = ["start", "move"].flatMap((s) => pools[s].questions);
  const all = metUpTo("vim-move-check");
  const reviews = (due: readonly string[], notes: Record<string, VimKnowledge>, seed = 1) => pickReviews(due, { ...input({ tasks, notes, rng: createRng(seed) }), questions });

  it("asks for a goal with every command that is due, one task for up to three of them", () => {
    const due = ["word-forward", "word-back", "dot", "change-word", "undo", "search"];
    const notes = { ...notesOf(all), ...Object.fromEntries(due.map((id) => [id, known(id, { do: { ...lit, lit: false } })])) };
    for (let seed = 0; seed < 30; seed++) {
      const round = reviews(due, notes, seed);
      const covered = new Set(round.flatMap((r) => (r.kind === "task" ? r.due : [])));
      expect([...covered].toSorted(), `seed ${seed}`).toEqual(due.toSorted());
      for (const r of round) if (r.kind === "task") expect(r.due.length).toBeLessThanOrEqual(3);
      // Two of these six share tasks (dot and change-word), so there are fewer tasks than commands.
      expect(round.length).toBeLessThanOrEqual(due.length);
    }
  });

  it("asks what a command does when its Know light is out", () => {
    const notes = { ...notesOf(all), undo: known("undo", { know: { ...lit, lit: false } }) };
    const round = reviews(["undo"], notes);
    expect(round.map((r) => r.kind).toSorted()).toEqual(["question", "task"]);
    const question = round.find((r) => r.kind === "question")!;
    expect(question.kind === "question" && question.question.skills).toContain("undo");
  });

  it("asks nothing that needs a command that was not met, while there is another question", () => {
    const question = (ask: string, ...skills: string[]): VimQuestion => ({ ask, choices: ["a", "b"], answer: 0, why: "", skills });
    const both = [question("later", "delete-char", "paste"), question("now", "delete-char")];
    const notes = notesOf(["esc", "insert", "delete-char"]);
    const asked = (about: readonly VimQuestion[], seed: number) =>
      pickReviews(["delete-char"], { ...input({ tasks: [task("x", "delete-char")], notes, rng: createRng(seed) }), questions: about }).flatMap((r) => (r.kind === "question" ? [r.question.ask] : []));
    for (let seed = 0; seed < 20; seed++) expect(asked(both, seed), `seed ${seed}`).toEqual(["now"]);
    expect(asked(both.slice(0, 1), 1)).toEqual(["later"]);
  });

  it("asks only a question about a command that can only be known", () => {
    const search = pickReviews(["no-highlight"], { ...input({ tasks: pools.search.tasks as VimTask[], notes: notesOf([...metUpTo("vim-star")]) }), questions: pools.search.questions });
    expect(search.map((r) => r.kind)).toEqual(["question"]);
  });

  it("gives a goal also where its other commands were not met, the one with the fewest of them", () => {
    // What a placement that stops early can leave: copying is met, pasting is not.
    const { tasks: grammar, questions: about } = pools.grammar;
    const notes = notesOf(["esc", "insert", "word-forward", "copy-line"]);
    const round = pickReviews(["copy-line"], { ...input({ tasks: wantedTasks("review", grammar), notes }), questions: about });
    const [item] = round.filter((r) => r.kind === "task");
    expect(item?.kind === "task" && item.due).toEqual(["copy-line"]);
    const unmet = (t: VimTask) => t.skills.filter((id) => !notes[id]).length;
    const least = Math.min(...wantedTasks("review", grammar).filter((t) => t.skills.includes("copy-line")).map(unmet));
    expect(least).toBeGreaterThan(0);
    expect(item?.kind === "task" && unmet(item.task)).toBe(least);
  });

  it("keeps to ten, with every due task in it", () => {
    const due = ["insert", "esc", "hjkl", "delete-char", "append", "undo", "cancel", "redo", "save-quit", "word-end"];
    const round = reviews(due, notesOf(all));
    expect(round.length).toBeLessThanOrEqual(ROUND_TASKS);
    expect(new Set(round.flatMap((r) => (r.kind === "task" ? r.due : []))).size).toBe(due.length);
  });

  it("never asks about the same command twice in a row when it can be avoided", () => {
    const due = ["undo", "dot", "word-end"];
    for (let seed = 0; seed < 30; seed++) {
      const about = reviews(due, notesOf(all), seed).map((r) => (r.kind === "task" ? r.task.skills[0] : r.question.skills[0]));
      for (let i = 1; i < about.length; i++) expect(about[i], `seed ${seed}: ${about}`).not.toBe(about[i - 1]);
    }
  });

  it("is empty when nothing is due", () => {
    expect(reviews([], notesOf(all))).toEqual([]);
  });
});

describe("the Edit of the day", () => {
  const pool = (day: string) => dailyTask(day, (stage) => pools[stage].tasks);

  it("is the same all day and for everybody", () => {
    expect(pool("2026-12-28")).toBe(pool("2026-12-28"));
  });

  it("is another one for at least half a year", () => {
    const days = Array.from({ length: 183 }, (_, i) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10));
    expect(new Set(days.map((d) => pool(d).id)).size).toBe(days.length);
  });

  it("starts the week easy and ends it hard", () => {
    // 28 December 2026 is a Monday, 3 January 2027 a Sunday.
    expect(pools.start.tasks.concat(pools.type.tasks)).toContain(pool("2026-12-28"));
    expect(pools.ex.tasks.concat(pools.shape.tasks, pools.visual.tasks)).toContain(pool("2027-01-03"));
  });
});
