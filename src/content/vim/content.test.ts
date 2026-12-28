import { describe, expect, it } from "vitest";
import { createVim, parseMarked, run, type VimEvent, type VimState } from "@/engine/vim";
import { isReached, proves, startTask, whatIsMissing } from "@/engine/vim/task";
import { parseKeys } from "@/engine/vim/keys";
import { EXIT_TASKS } from "./exit";
import { vimUnitSteps } from "./index";
import { jobs } from "./jobs";
import { loadPool } from "./pool";
import { vimSkill } from "./skills";
import type { VimJob, VimQuestion, VimStep, VimTask } from "./types";
import { VIM_STAGES, VIM_UNITS } from "./units";

/**
 * Every answer the course gives, played in the practice box. scripts/vim-content.mjs plays the same in real Vim, so
 * a problem that only this test finds is one of the engine.
 */
const shown = (state: VimState) => {
  const lines = state.lines.map((line, i) => {
    if (i !== state.cursor.line) return line;
    const c = [...line];
    return [...c.slice(0, state.cursor.col), "▮", ...c.slice(state.cursor.col)].join("");
  });
  return `${JSON.stringify(lines.join("\n"))} in ${state.mode}${state.message ? `, "${state.message}"` : ""}`;
};

const strange = (events: readonly VimEvent[]) => events.flatMap((e) => (e.type === "command" && e.unknown ? [`the box does not know ${e.name}`] : []));

function problemsOfTask(where: string, task: VimTask): string[] {
  const start = startTask(task);
  const out: string[] = [];
  if (!task.uses && !task.saved && !task.quit && isReached(task, start, [])) out.push(`${where}: is reached before it starts`);
  for (const keys of [task.best, ...(task.also ?? [])]) {
    const { state, events } = run(start, keys);
    const say = (what: string) => out.push(`${where} ${keys}: ${what}`);
    strange(events).forEach(say);
    const missing = whatIsMissing(task, state, events);
    if (missing) say(`${missing} is not as in the goal ${JSON.stringify(task.goal)}, but ${shown(state)}`);
    if (!proves(task, parseKeys(keys))) say("does not pass the proof");
  }
  return out;
}

function problemsOfJob(where: string, job: VimJob): string[] {
  const out: string[] = [];
  let state = createVim(job.start);
  job.notes.forEach((note, i) => {
    const { state: after, events } = run(state, note.best);
    const say = (what: string) => out.push(`${where} note ${i + 1} ${note.best}: ${what}`);
    strange(events).forEach(say);
    const text = after.lines.join("\n");
    for (const n of job.notes.slice(0, i + 1)) {
      for (const has of n.has ?? []) if (!text.includes(has)) say(`lacks ${JSON.stringify(has)}`);
      for (const gone of n.gone ?? []) if (text.includes(gone)) say(`still has ${JSON.stringify(gone)}`);
    }
    if (after.mode !== "normal" || after.pending !== "") say(`ends in ${after.mode} with "${after.pending}"`);
    state = after;
  });
  if (state.lines.join("\n") !== job.goal) out.push(`${where}: ends as ${shown(state)}`);
  return out;
}

function problemsOfStep(where: string, step: VimStep): string[] {
  if (step.kind === "job") return problemsOfJob(where, step.job);
  if (step.kind === "watch") {
    let state = createVim(step.start);
    return step.beats.flatMap((beat, i) => {
      const { state: after, events } = run(state, beat.keys);
      state = after;
      const failed = events.some((e) => e.type === "command" && e.failed && !e.replayed);
      return [...strange(events), ...(failed !== (beat.fails ?? false) ? [failed ? "fails" : "does not fail"] : [])].map((what) => `${where} beat ${i + 1} ${beat.keys}: ${what}, ${shown(after)}`);
    });
  }
  const tasks = step.kind === "do" || step.kind === "check" ? step.tasks : [];
  const questions = step.kind === "ask" || step.kind === "check" ? (step.questions ?? []) : [];
  return [
    ...tasks.flatMap((task, i) => problemsOfTask(`${where} task ${i + 1}`, task)),
    ...questions.flatMap((q, i) => {
      if (!q.runs || q.text === undefined) return [];
      const { state, events } = run(createVim(q.text), q.runs.keys);
      const goal = parseMarked(q.runs.gives);
      const same = state.lines.join("\n") === goal.lines.join("\n") && (!goal.marked || (state.cursor.line === goal.cursor.line && state.cursor.col === goal.cursor.col));
      return [...strange(events), ...(same ? [] : [`gives ${shown(state)} and not ${JSON.stringify(q.runs.gives)}`])].map((what) => `${where} question ${i + 1} ${q.runs?.keys}: ${what}`);
    }),
  ];
}

/** Keys of a shown answer that Vim refuses: somebody who follows it would be told to press a key that does nothing. */
function refusedKeys(where: string, task: VimTask): string[] {
  return run(startTask(task), task.best).events.flatMap((e) => (e.type === "command" && e.failed && !e.replayed ? [`${where} ${task.best}: Vim refuses ${e.keys.join("")}`] : []));
}

/** The keys of a choice like `fa`, or null when it is something else. */
const keysOf = (choice: string) => /^`([^`]+)`$/.exec(choice)?.[1].replace(/^[:/?].*$/, "$&<CR>") ?? null;

/**
 * Choices that do the same as the right one, on the text of the question. Not where the choices are texts, or the keys have
 * to do for two lines, or go on from something the learner "has done": there the right ones do nothing on the text alone.
 */
function rightTwice(where: string, { ask, text, choices, answer, runs }: VimQuestion): string[] {
  const right = keysOf(choices[answer]);
  if (text === undefined || !right || (runs && runs.keys !== right) || /\bboth\b/i.test(ask)) return [];
  const after = (keys: string) => {
    const { state } = run(createVim(text), keys);
    return `${shown(state)} ${state.pending}`;
  };
  if (after(right) === after("")) return [];
  return choices.flatMap((choice, i) => {
    const keys = i === answer ? null : keysOf(choice);
    return keys && after(keys) === after(right) ? [`${where}: ${ask} ${choice} does the same as ${choices[answer]}`] : [];
  });
}

const NUMBERS = "zero one two three four five six seven eight nine ten eleven twelve".split(" ");
const ORDINALS = "zeroth first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth".split(" ");
/** Up to here a number is seen at one look. */
const AT_A_LOOK = 5;

/** Moves that somebody would have to count out, although the task does not say how many. The seventh name is six names on. */
function untoldCounts(where: string, task: VimTask): string[] {
  const told = (n: number) => [n, n + 1].some((k) => new RegExp(`\\b(${k}|${NUMBERS[k]}|${ORDINALS[k]})\\b`, "i").test(task.say));
  return run(startTask(task), task.best).events.flatMap((e) =>
    e.type === "command" && !e.replayed && e.operator === null && e.count !== null && e.count > AT_A_LOOK && /^[webjkhlWEB}{]$/.test(e.name) && !told(e.count) ? [`${where}: ${e.count}${e.name}, but it says: ${task.say}`] : [],
  );
}

describe("the Vim course in the practice box", () => {
  it.each(VIM_STAGES.map((s) => s.id))("reaches every goal of the lessons of %s", (stage) => {
    const problems = VIM_UNITS.filter((u) => u.stage === stage).flatMap((u) => vimUnitSteps(u.id)?.steps.flatMap((step) => problemsOfStep(step.id, step)) ?? []);
    expect(problems).toEqual([]);
  });

  it.each(VIM_STAGES.map((s) => s.id))("reaches every goal of the pool of %s", async (stage) => {
    const { tasks } = await loadPool(stage);
    expect(tasks.flatMap((task) => problemsOfTask(task.id, task))).toEqual([]);
  });

  it("never makes a learner count further than five without saying the number", async () => {
    const lessons = VIM_UNITS.flatMap((u) => (vimUnitSteps(u.id)?.steps ?? []).flatMap((step) => (step.kind === "do" || step.kind === "check" ? step.tasks.map((t) => [step.id, t] as const) : [])));
    const pools = (await Promise.all(VIM_STAGES.map((s) => loadPool(s.id)))).flatMap(({ tasks }) => tasks.map((t) => [t.id, t] as const));
    expect([...lessons, ...pools].flatMap(([where, task]) => untoldCounts(where, task))).toEqual([]);
  });

  it("shows no answer with a key that does nothing", async () => {
    const lessons = VIM_UNITS.flatMap((u) => (vimUnitSteps(u.id)?.steps ?? []).flatMap((step) => (step.kind === "do" || step.kind === "check" ? step.tasks.flatMap((t, i) => refusedKeys(`${step.id} task ${i + 1}`, t)) : [])));
    const pools = (await Promise.all(VIM_STAGES.map((s) => loadPool(s.id)))).flatMap(({ tasks }) => tasks.flatMap((t) => refusedKeys(`${t.id}`, t)));
    expect([...lessons, ...pools]).toEqual([]);
  });

  it("calls no choice wrong that does the same as the right one", async () => {
    const lessons = VIM_UNITS.flatMap((u) => (vimUnitSteps(u.id)?.steps ?? []).flatMap((step) => (step.kind === "ask" || step.kind === "check" ? (step.questions ?? []).flatMap((q, i) => rightTwice(`${step.id} question ${i + 1}`, q)) : [])));
    const pools = (await Promise.all(VIM_STAGES.map(async (s) => (await loadPool(s.id)).questions.flatMap((q, i) => rightTwice(`pool ${s.id} question ${i + 1}`, q))))).flat();
    expect([...lessons, ...pools]).toEqual([]);
  });

  it("shows every plain key of a command in the unit that teaches it", () => {
    // The page at the end of a unit lists these keys as new. "c + move" and "f{char}" are no plain keys.
    const missing = VIM_UNITS.flatMap((u) => {
      const text = JSON.stringify(vimUnitSteps(u.id)?.steps);
      const keys = u.teaches.flatMap((id) => vimSkill(id)!.keys.split(/ {2,}/));
      return keys.filter((k) => /^[A-Za-z]{1,3}$/.test(k) && !text.includes(k)).map((k) => `${u.id}: ${k}`);
    });
    expect(missing).toEqual([]);
  });

  it("lets everybody out on the page for those who are stuck", () => {
    expect(EXIT_TASKS.flatMap((task, i) => [...problemsOfTask(`exit task ${i + 1}`, task), ...refusedKeys(`exit task ${i + 1}`, task)])).toEqual([]);
  });

  it("ticks every note of the jobs", () => {
    expect(jobs.flatMap((job) => problemsOfJob(job.id, job))).toEqual([]);
  });
});
