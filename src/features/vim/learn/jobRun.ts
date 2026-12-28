/** A longer text with a list of notes: which are done, what each of them took, and a way to do one. Pure. */
import type { VimJob, VimTask } from "@/content/vim/types";
import { press } from "@/engine/vim/index";
import { parseKeys } from "@/engine/vim/keys";
import { formatMarked, parseMarked } from "@/engine/vim/marked";
import { keyCost, parOf, rate, startTask, type Rating } from "@/engine/vim/task";
import type { Pressed, VimEvent, VimKey, VimState } from "@/engine/vim/types";

/** Which notes this text fulfils. */
export function notesDone(job: VimJob, text: string): boolean[] {
  return job.notes.map(({ has = [], gone = [] }) => has.every((part) => text.includes(part)) && !gone.some((part) => text.includes(part)));
}

const textOf = (state: VimState) => state.lines.join("\n");
/** Nothing is half typed, so the text is meant as it is. */
const isResting = (state: VimState) => state.mode === "normal" && state.pending === "" && state.prompt === "";

/** The keys from one tick to the next. */
export interface JobPart {
  /** Notes that were ticked for the first time at its end. */
  notes: readonly number[];
  start: VimState;
  keys: readonly VimKey[];
  events: readonly VimEvent[];
}

export class JobRun {
  state: VimState;
  ticked: readonly boolean[];
  readonly parts: JobPart[] = [];
  private readonly goal: string;
  private readonly counted = new Set<number>();
  /** What was pressed since the last tick. */
  private now: { start: VimState; keys: VimKey[]; events: VimEvent[] };

  constructor(readonly job: VimJob) {
    this.state = startTask(job);
    this.goal = parseMarked(job.goal).lines.join("\n");
    this.ticked = notesDone(job, textOf(this.state));
    this.now = { start: this.state, keys: [], events: [] };
  }

  get done(): boolean {
    return isResting(this.state) && (this.ticked.every(Boolean) || textOf(this.state) === this.goal);
  }

  /** `news`: the notes that were ticked by this key. `left`: it closed Vim, and the text was brought back. */
  press(key: VimKey): Pressed & { before: VimState; news: readonly number[]; left: VimState["quit"] } {
    const before = this.state;
    const pressed = press(before, key);
    const left = pressed.state.quit;
    this.state = left ? press(before, "<Esc>").state : pressed.state;
    this.now.keys.push(key);
    this.now.events.push(...pressed.events);

    let news: number[] = [];
    if (isResting(this.state)) {
      const ticked = notesDone(this.job, textOf(this.state));
      news = ticked.flatMap((is, i) => (is && !this.ticked[i] ? [i] : []));
      this.ticked = ticked;
      const first = news.filter((i) => !this.counted.has(i));
      if (first.length > 0) {
        for (const i of first) this.counted.add(i);
        this.parts.push({ notes: first, ...this.now });
        this.now = { start: this.state, keys: [], events: [] };
      }
    }
    return { ...pressed, state: this.state, before, news, left };
  }
}

const total = (cost: { command: number; typed: number }) => cost.command + cost.typed;

/** A note as a task of its own, from where the learner began with it: what the coach and the notes about commands ask for. */
export function taskOfNote(job: VimJob, note: number, start: VimState): VimTask {
  const { say, best, skills } = job.notes[note];
  return { say, start: formatMarked(start.lines, start.cursor), goal: job.goal, best, skills };
}

export interface NoteCost {
  keys: number;
  /** What a good answer takes. */
  par: number;
  rating: Rating;
}

/** What a part of the job took. Notes that were done in one go are counted together. */
export function costOf(job: VimJob, { notes, start, keys }: JobPart): NoteCost {
  const spent = keyCost({ start: formatMarked(start.lines, start.cursor) }, keys);
  const par = notes.map((i) => parOf(taskOfNote(job, i, start))).reduce((a, b) => ({ command: a.command + b.command, typed: a.typed + b.typed }));
  return { keys: total(spent), par: total(par), rating: rate(spent, par) };
}

export interface Dear extends NoteCost {
  note: number;
  part: JobPart;
}

/** The notes that took far more keys than a good answer, the worst first, and the sums of the whole job. */
export function dearest(run: JobRun, most = 3): { list: Dear[]; keys: number; par: number } {
  const costs = run.parts.map((part) => ({ note: part.notes[0], part, ...costOf(run.job, part) }));
  const list = costs
    .filter((c) => c.rating === "long")
    .sort((a, b) => b.keys - b.par - (a.keys - a.par))
    .slice(0, most);
  return { list, keys: costs.reduce((n, c) => n + c.keys, 0), par: costs.reduce((n, c) => n + c.par, 0) };
}

/** Where the good answer to a note begins: the lines and the cursor after all the answers before it. */
function placeOf(job: VimJob, note: number): VimState {
  let state = startTask(job);
  for (const { best } of job.notes.slice(0, note)) for (const key of parseKeys(best)) state = press(state, key).state;
  return state;
}

/** Keys that go to where the good answer may begin. Earlier notes change lines and move them, so all lines are tried, the likely ones first. */
function backTo(run: JobRun, note: number): string[] {
  const { lines, cursor } = placeOf(run.job, note);
  const now = run.state.lines;
  const same = now.indexOf(lines[cursor.line]);
  const likely = same < 0 ? cursor.line : same;
  const order = now.map((_, i) => i).sort((a, b) => Math.abs(a - likely) - Math.abs(b - likely));
  const across = cursor.col === 0 ? "0" : cursor.col === 1 ? "0l" : `0${cursor.col}l`;
  return order.flatMap((i) => [`${i + 1}G`, `${i + 1}G${across}`]);
}

/**
 * Keys that do a note from where the learner is now, without undoing another one. Null when the good answer does not fit:
 * most often because it counts on a note above it.
 */
export function wayTo(run: JobRun, note: number): string | null {
  const { job, state } = run;
  const { best } = job.notes[note];
  const out = isResting(state) ? "" : "<Esc>";
  for (const way of ["", "gg", ...backTo(run, note)]) {
    let now = state;
    for (const key of parseKeys(out + way + best)) now = press(now, key).state;
    if (!isResting(now) || now.quit) continue;
    const after = notesDone(job, textOf(now));
    if (after[note] && run.ticked.every((was, i) => !was || after[i])) return out + way + best;
  }
  return null;
}
