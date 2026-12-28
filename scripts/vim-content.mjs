/**
 * Checks what the Vim course says against real Vim: every model answer must reach
 * its goal, every demonstration must run, every question about a result must be right.
 * It also checks the rules of docs/VIM.md that a machine can check.
 *
 *   node scripts/vim-content.mjs              all stages
 *   node scripts/vim-content.mjs move type    only these
 */
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { judge, parseMarked } from "./vim-judge.mjs";

const ROOT = fileURLToPath(new URL("../src/content/vim/", import.meta.url));
const load = async (file, name) => (existsSync(ROOT + file) ? (await import(pathToFileURL(ROOT + file).href))[name] : undefined);

const { VIM_UNITS, VIM_STAGES, skillsUpTo } = await import(pathToFileURL(`${ROOT}units.ts`).href);
const { VIM_SKILLS } = await import(pathToFileURL(`${ROOT}skills.ts`).href);
const SKILLS = new Map(VIM_SKILLS.map((s) => [s.id, s]));
const MODES = { normal: ["n"], insert: ["i"], visual: ["v"], "visual-line": ["V"], "visual-block": ["\u0016"] };

const wanted = process.argv.slice(2);
const stages = VIM_STAGES.map((s) => s.id).filter((id) => wanted.length === 0 || wanted.includes(id));
const problems = [];
const runs = [];
const seen = new Map();
const ids = new Set();
let tasks = 0;
let questions = 0;

const say = (where, text) => problems.push(`${where}: ${text}`);
/** Queues one run in Vim; `check` gets the answer and gives a complaint or nothing. */
const queue = (where, text, keys, check) => runs.push({ where, text, keys, check });
const shown = (a) => `${JSON.stringify(a.lines?.join("\n"))} at ${a.cursor} in mode ${JSON.stringify(a.mode)}`;

function sameResult(a, goal, { mode = "normal", registers = {}, top } = {}, keys = "") {
  if (a.skipped) return "was not judged: Vim does not run file commands here";
  if (a.missing) return "Vim did not come back from these keys";
  if (a.pending) return "the keys end in the middle of a command";
  const want = parseMarked(goal);
  const place = (p) => p.join(",");
  if (a.lines.join("\n") !== want.lines.join("\n")) return `gives ${shown(a)}`;
  if (goal.includes("▮") && place(a.cursor) !== place(want.cursor)) return `cursor ends at ${a.cursor}, not ${want.cursor}`;
  if (want.anchor && place(a.anchor) !== place(want.anchor)) return `the other end of the selection is at ${a.anchor}, not ${want.anchor}`;
  if (!MODES[mode].includes(a.mode)) return `ends in mode ${JSON.stringify(a.mode)}, not ${mode}`;
  if (top !== undefined && a.top + 1 !== top) return `line ${a.top + 1} is at the top of the window, not ${top}`;
  for (const [name, text] of Object.entries(registers)) {
    const got = (a.registers[name]?.[0] ?? "").replace(/\n$/, "");
    if (got !== text) return `register ${name} holds ${JSON.stringify(got)}, not ${JSON.stringify(text)}`;
  }
  // A recording may end on a failing step: that is how it stops.
  return a.error && !/@/.test(keys) ? `Vim said ${a.error}` : null;
}

function checkSkills(where, ids, allowed) {
  if (!ids?.length) say(where, "names no skill");
  for (const id of ids ?? []) {
    const s = SKILLS.get(id);
    if (!s) say(where, `unknown skill ${id}`);
    else if (!allowed.has(id)) say(where, `uses ${id}, which is taught later`);
  }
}

function checkText(where, text, long) {
  const lines = parseMarked(text).lines;
  if (lines.length > (long ? 100 : 12)) say(where, `has ${lines.length} lines`);
  for (const l of lines) if ([...l].length > 60) say(where, `line too long (${[...l].length}): ${l.slice(0, 30)}…`);
  if (/\t/.test(text)) say(where, "has a tab character");
  if (/\b(foo|baz|lorem|ipsum)\b/i.test(text)) say(where, "uses foo, baz or lorem");
}

/** A `say` must state the goal. Naming the keys gives the answer away. */
const NAMES_A_KEY = /`|\bpress\b|\bEsc\b|\bCtrl\b|\bNormal mode\b/i;

function checkTask(where, task, allowed, long) {
  tasks += 1;
  checkText(where, task.start, long);
  checkSkills(where, task.skills, allowed);
  for (const id of task.skills ?? []) if (SKILLS.get(id)?.cards) say(where, `asks for ${id}, which is taught with cards only`);
  if (NAMES_A_KEY.test(task.say)) say(where, `"say" names a key: ${task.say}`);
  const named = task.mode || task.registers || task.quit || task.before || task.saved || task.top || task.uses;
  if (task.start === task.goal && !named) say(where, "is reached before it starts");
  if (task.uses && SKILLS.get(task.uses)?.lights?.join() !== "know") say(where, `"uses" is only for commands that leave no trace, not ${task.uses}`);
  if (/^visual/.test(task.mode ?? "") && !task.goal.includes("▯")) say(where, "ends with a selection, so its goal needs ▯ at the other end");
  if (/<C-[wnt]>/i.test(task.best)) say(where, "needs a key that browsers keep for themselves");
  const key = JSON.stringify([task.before, task.start, task.goal, task.registers, task.mode, task.top, task.saved, task.quit, task.uses]);
  if (seen.has(key)) say(where, `is the same task as ${seen.get(key)}`);
  seen.set(key, where);
  if (task.quit || task.saved) return;
  for (const [name, keys] of [["best", task.best], ...(task.also ?? []).map((k, i) => [`also ${i + 1}`, k])]) {
    queue(`${where} ${name} ${keys}`, task.start, (task.before ?? "") + keys, (a) => sameResult(a, task.goal, task, keys));
    if (task.proof) queue(`${where} proof with ${keys}`, task.proof.start, (task.before ?? "") + keys, (a) => sameResult(a, parseMarked(task.proof.goal).lines.join("\n"), { mode: task.mode }, keys));
  }
}

function checkQuestion(where, q, allowed) {
  questions += 1;
  checkSkills(where, q.skills, allowed);
  if (q.choices.length < 2 || q.choices.length > 4) say(where, `has ${q.choices.length} choices`);
  if (new Set(q.choices).size !== q.choices.length) say(where, "has the same choice twice");
  if (!(q.answer >= 0 && q.answer < q.choices.length)) say(where, "answer is not one of the choices");
  if (q.text) checkText(where, q.text, true);
  if (!q.runs) return;
  if (q.text === undefined) say(where, "runs keys on no text");
  else queue(`${where} runs ${q.runs.keys}`, q.text, q.runs.keys, (a) => sameResult(a, q.runs.gives, { mode: Object.keys(MODES).find((m) => MODES[m].includes(a.mode)) ?? "normal" }, "@"));
}

/** Every note of a job in turn, each from where the one before ended. */
function checkJob(where, job, allowed) {
  let keys = "";
  job.notes.forEach((note, i) => {
    checkSkills(`${where} note ${i + 1}`, note.skills, allowed);
    keys += note.best;
    const wants = job.notes.slice(0, i + 1);
    queue(`${where} note ${i + 1} ${note.best}`, job.start, keys, (a) => {
      if (a.missing || a.pending) return "does not end in Normal mode";
      if (a.mode !== "n") return `ends in mode ${JSON.stringify(a.mode)}`;
      const text = a.lines.join("\n");
      for (const n of wants) {
        for (const has of n.has ?? []) if (!text.includes(has)) return `after it the text lacks ${JSON.stringify(has)} (${n.say})`;
        for (const gone of n.gone ?? []) if (text.includes(gone)) return `after it the text still has ${JSON.stringify(gone)} (${n.say})`;
      }
      return i === job.notes.length - 1 && text !== job.goal ? `gives ${JSON.stringify(text)}` : null;
    });
    const start = parseMarked(job.start).lines.join("\n");
    if ((note.has ?? []).every((x) => start.includes(x)) && (note.gone ?? []).every((x) => !start.includes(x))) say(`${where} note ${i + 1}`, "is ticked before anything is done");
  });
}

const COUNTS = { lesson: [6, 9], review: [3, 8], checkpoint: [2, 2], cards: [3, 8], exam: [2, 2] };
/** Tasks and questions in the check of each kind of unit, from and to. */
const CHECKS = { lesson: [[5, 6], [2, 2]], review: [[5, 8], [0, 3]], checkpoint: [[8, 10], [2, 4]], cards: [[0, 0], [4, 7]], exam: [[12, 12], [0, 0]] };

for (const stage of stages) {
  const longStage = stage === "travel" || stage === "master";
  const lessons = (await load(`lessons/${stage}.ts`, "lessons")) ?? {};
  if (Object.keys(lessons).length === 0) console.log(`(no lessons yet for ${stage})`);
  const units = VIM_UNITS.filter((u) => u.stage === stage);
  for (const id of Object.keys(lessons)) if (!units.some((u) => u.id === id)) say(id, `is not a unit of ${stage}`);
  for (const unit of units) {
    const steps = lessons[unit.id];
    if (!steps) {
      if (Object.keys(lessons).length) say(unit.id, "has no steps");
      continue;
    }
    const allowed = new Set(skillsUpTo(unit.id));
    const long = longStage || ["vim-scroll", "vim-move-check", "vim-search"].includes(unit.id);
    const [min, max] = COUNTS[unit.kind];
    if (steps.length < min || steps.length > max) say(unit.id, `has ${steps.length} steps, not ${min} to ${max}`);
    const last = steps.at(-1);
    if (last?.kind !== "check") say(unit.id, "does not end with a check");
    else {
      const [t, q] = CHECKS[unit.kind];
      const [nt, nq] = [last.tasks.length, (last.questions ?? []).length];
      if (nt < t[0] || nt > t[1] || nq < q[0] || nq > q[1]) say(unit.id, `its check has ${nt} tasks and ${nq} questions, not ${t.join(" to ")} and ${q.join(" to ")}`);
    }
    const practised = new Set();
    steps.forEach((step, i) => {
      const where = `${unit.id}.${i + 1}`;
      if (!step.title || !step.instruction) say(where, "has no title or instruction");
      if (step.kind === "watch") {
        checkText(where, step.start, long);
        const keys = step.beats.map((b) => b.keys).join("");
        queue(`${where} watch ${keys}`, step.start, keys, (a) =>
          a.skipped ? null : a.missing ? "Vim did not come back" : a.pending ? "ends in the middle of a command" : a.error && !step.beats.some((b) => b.fails) ? `Vim said ${a.error}` : null,
        );
      }
      if (step.kind === "fingers") {
        checkSkills(where, step.skills, allowed);
      }
      (step.tasks ?? []).forEach((t, k) => {
        checkTask(`${where} task ${k + 1}`, t, allowed, long);
        for (const id of t.skills ?? []) practised.add(id);
      });
      (step.questions ?? []).forEach((q, k) => {
        checkQuestion(`${where} question ${k + 1}`, q, allowed);
        for (const id of q.skills ?? []) practised.add(id);
      });
      if (step.kind === "job") {
        checkJob(where, step.job, allowed);
        for (const n of step.job.notes) for (const id of n.skills) practised.add(id);
      }
    });
    for (const id of unit.teaches) if (!practised.has(id)) say(unit.id, `teaches ${id} and never practises it`);
  }
  const pool = (await load(`pool/${stage}.ts`, "pool")) ?? { tasks: [], questions: [] };
  const stageSkills = new Set(units.length ? skillsUpTo(units.at(-1).id) : []);
  pool.tasks.forEach((t) => {
    if (!/^[a-z]+(-[a-z0-9]+)+$/.test(t.id ?? "") || !t.id.startsWith(`${stage}-`) || t.id.length > 60) say(`pool ${stage}`, `bad id ${JSON.stringify(t.id)}`);
    if (ids.has(t.id)) say(`pool ${stage}`, `id ${t.id} is used twice`);
    ids.add(t.id);
    checkTask(`pool ${t.id}`, t, stageSkills, longStage || stage === "move");
  });
  pool.questions.forEach((q, i) => checkQuestion(`pool ${stage} question ${i + 1}`, q, stageSkills));
  if (pool.tasks.length + pool.questions.length) {
    for (const id of units.flatMap((u) => u.teaches)) {
      const { cards, browserKey, lights } = SKILLS.get(id);
      const onlyKnown = cards || browserKey || lights?.length === 1;
      const made = pool.tasks.filter((t) => t.skills[0] === id).length;
      const asked = pool.questions.filter((q) => q.skills.includes(id)).length;
      if (!onlyKnown && made < 4) say(`pool ${stage}`, `has ${made} tasks about ${id} (first in skills), not 4`);
      if (asked < (onlyKnown ? 3 : 2)) say(`pool ${stage}`, `has ${asked} questions about ${id}, not ${onlyKnown ? 3 : 2}`);
    }
  }
}

if (wanted.length === 0) {
  const jobs = (await load("jobs.ts", "jobs")) ?? [];
  const all = new Set(VIM_SKILLS.map((s) => s.id));
  jobs.forEach((job) => checkJob(`job ${job.id}`, job, all));
  ((await load("exit.ts", "EXIT_TASKS")) ?? []).forEach((task, i) => checkTask(`exit task ${i + 1}`, task, all));
}

// Real Vim must open, save and leave by itself only in the learner's hands: those tasks are checked with the engine (content.test.ts).
const answers = await judge(runs.map(({ text, keys }) => ({ text, keys })));
answers.forEach((a, i) => {
  const wrong = runs[i].check(a);
  if (wrong) problems.push(`${runs[i].where}: ${wrong}`);
});
console.log(problems.join("\n"));
console.log(`${tasks} tasks, ${questions} questions, ${runs.length} runs in Vim: ${problems.length} problems`);
process.exitCode = problems.length ? 1 : 0;
