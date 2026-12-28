"use client";

/**
 * Writes what a learner does in Vim: what they know of each command, the slow ways
 * the coach saw, best answers, and finished units and rounds (docs/VIM.md, "What
 * Typid knows about a command" and "Stored"). The lesson and practice players call it,
 * once for each finished task; the box never does.
 *
 * A note that cannot be stored (a full disk, a private window) is dropped, and the
 * lesson goes on: the functions that write notes never reject.
 */
import { vimHabit } from "@/content/vim/habits";
import { lightsOf, vimSkill } from "@/content/vim/skills";
import type { VimUnitMeta } from "@/content/vim/types";
import { vimUnitsOfStage } from "@/content/vim/units";
import { newVimKnowledge, readVimKnowledge, recordVim, type VimKnowledge } from "@/engine/vimSkill";
import type { Stars } from "@/features/learn/scoring";
import { loadToday } from "@/features/motivation/today";
import { completeRun, type Completed } from "@/features/progress/complete";
import { db, endOfDay, localDay, updateValue } from "@/store/db";
import { mergeUnit, useProgress } from "@/store/progress";
import { BEST_NOTE, DAILY_NOTE, HABIT_NOTE, PLACED_NOTE, SKILL_NOTE, betterVimBest, readVimBest, readVimDaily, readVimHabit, type VimBest, type VimDaily, type VimDailyTry, type VimHabitNote, type VimPlaced } from "./notes";
import { forgetPlace, forgetRoundPlace, readRoundPlaces } from "./place";
import { vimMode, vimModeRun, type VimModeId } from "./practice/catalog";
import { useVimWrites } from "./read";
import { marksOfTry, type Mark, type TryFacts } from "./rules";
import { percentRight, tally, vimRun, vimStars, type VimDone } from "./scoring";
import type { VimTry } from "./types";

export { NO_NOTES, readVim, useVimWrites, type VimNotes } from "./read";
export { forgetPlace, keepPlace, readPlace, type VimPlace } from "./place";

/** Finished tasks from which on a round that was left is worth saving. */
export const ROUND_MIN_TASKS = 3;

/** Does the writing of one call and tells the pages that show the notes. */
async function write(job: () => Promise<unknown>): Promise<void> {
  try {
    await job();
  } catch {
    // Dropped; see the top of the file. What was written before it stays.
  }
  useVimWrites.setState((s) => ({ count: s.count + 1 }));
}

/**
 * Writes a note for each of these commands the learner has now met. A command met
 * before keeps its note as it is, so that doing a unit again puts off no review.
 */
export function markMet(skillIds: readonly string[], at: number): Promise<void> {
  return write(async () => {
    for (const id of skillIds) {
      if (!vimSkill(id)) continue;
      await updateValue<VimKnowledge>(SKILL_NOTE + id, (old) => (readVimKnowledge(old) ? undefined : newVimKnowledge(id, at)), at);
    }
  });
}

async function writeMarks(marks: readonly Mark[], at: number): Promise<void> {
  const day = localDay(at);
  for (const id of new Set(marks.map((m) => m.skill))) {
    const skill = vimSkill(id);
    if (!skill) continue;
    const lights = lightsOf(skill);
    const own = marks.filter((m) => m.skill === id && lights.includes(m.light));
    if (own.length === 0) continue;
    await updateValue<VimKnowledge>(
      SKILL_NOTE + id,
      (old) => {
        const known = readVimKnowledge(old);
        // Used right before its unit was finished: the day counts. Missed before it was ever
        // taught: that says nothing, and must not ask for a review of it.
        if (!known && !own.some((m) => m.right)) return undefined;
        return own.reduce((k, m) => recordVim(k, m.light, m.right, { day, now: at, until: endOfDay(at), lights }), known ?? newVimKnowledge(id, at));
      },
      at,
    );
  }
}

/** Notes what a finished task says about its commands. Which ones is decided in `rules.ts`. */
export function noteTry(result: VimTry, facts: TryFacts, at: number): Promise<void> {
  const marks = marksOfTry(result, facts);
  return marks.length === 0 ? Promise.resolve() : write(() => writeMarks(marks, at));
}

/** Notes the answer to a question, for each of its `skills`. */
export function noteAnswer(skills: readonly string[], right: boolean, at: number): Promise<void> {
  return write(() => writeMarks(skills.map((skill) => ({ skill, light: "know", right })), at));
}

/** Notes a slow way: that it was seen in a task, or that the learner took the short way when asked to drop it. */
export function noteHabit(id: string, what: "seen" | "dropped", at: number): Promise<void> {
  if (!vimHabit(id)) return Promise.resolve();
  return write(() =>
    updateValue<VimHabitNote>(
      HABIT_NOTE + id,
      (old) => {
        const { n, fixed, last } = readVimHabit(old) ?? { n: 0, fixed: 0, last: at };
        return { id, n: n + (what === "seen" ? 1 : 0), fixed: fixed + (what === "dropped" ? 1 : 0), last: Math.max(last, at) };
      },
      at,
    ),
  );
}

/** Keeps the best answer to a golf hole or a job. `id` is the id of its task. Gives the best, and whether this was it. */
export async function noteBest(id: string, score: Omit<VimBest, "at">, at: number): Promise<{ best: VimBest; better: boolean }> {
  const now: VimBest = { ...score, at };
  let out = { best: now, better: true };
  await write(() =>
    updateValue<VimBest>(
      BEST_NOTE + id,
      (old) => {
        const before = readVimBest(old);
        const better = !before || betterVimBest(before, now) === now;
        out = { best: better ? now : before, better };
        return better ? now : undefined;
      },
      at,
    ),
  );
  return out;
}

/** Keeps the first finish of the Edit of the day, and gives the one that counts. */
export async function noteDaily(day: string, result: Omit<VimDailyTry, "at">, at: number): Promise<VimDailyTry> {
  const now: VimDailyTry = { ...result, at };
  let counts = now;
  await write(() =>
    updateValue<VimDaily>(
      DAILY_NOTE,
      (old) => {
        const days = readVimDaily(old);
        counts = days[day] ?? now;
        return days[day] ? undefined : { ...days, [day]: now };
      },
      at,
    ),
  );
  return counts;
}

/** Keeps where the placement put the learner. A new one takes the place of the one before, also when it found less. */
export function notePlaced(stages: readonly string[], at: number): Promise<void> {
  return write(() => updateValue<VimPlaced>(PLACED_NOTE, () => ({ stages: [...stages], at }), at));
}

/**
 * Saves the one result of a unit or a round. Null when nothing in it was finished, because skipping
 * is no day of practice, or when the browser could not store it: then it earns nothing.
 */
async function saveOnce(mode: string, name: { unit: string } | { round: string; id?: string }, done: readonly VimDone[], at: number): Promise<Completed | null> {
  const { right, finished, total } = tally(done);
  if (finished === 0) return null;
  try {
    return await completeRun({ kind: "vim", mode, run: vimRun(done), info: { ...name, right, total }, learn: false, at });
  } catch {
    return null;
  }
}

export interface FinishedUnit {
  stars: Stars;
  /** The check was passed this time. */
  passed: boolean;
  /** The unit was learned just now, for the first time. */
  first: boolean;
  /** The saved result with what it earned, or null when nothing was finished or it could not be saved. */
  run: Completed | null;
}

/**
 * Ends a run through a unit. `done` is everything that was done in it, the check
 * included; `check` is what counted in its check. Call it once, also when the check
 * was not passed: the practice counts. It stores the commands that are now met, the
 * unit, and one result, and forgets the place in the unit.
 */
export async function finishUnit(
  unit: VimUnitMeta,
  { done, check, at }: { done: readonly VimDone[]; check: { right: number; total: number }; at: number },
): Promise<FinishedUnit> {
  const stars = vimStars(check.right, check.total);
  const passed = stars > 0;
  // The check of a stage says that all of its commands are known, also to somebody who took it first.
  if (passed) await markMet(unit.kind === "checkpoint" ? vimUnitsOfStage(unit.stage).flatMap((u) => u.teaches) : unit.teaches, at);

  // Read and written in one go: another tab may have saved something meanwhile. Never `lessons`:
  // older copies of the site would give badges for typing for them.
  const { units, patch } = useProgress.getState();
  const first = passed && units[unit.id]?.checkPassed !== true;
  const result = { stars, checkPassed: passed, accuracy: percentRight(check.right, check.total), wpm: 0, at };
  patch({ units: { ...units, [unit.id]: mergeUnit(units[unit.id], result) } });

  const run = await saveOnce(unit.id, { unit: unit.id }, done, at);
  forgetPlace(unit.id);
  return { stars, passed, first, run };
}

/**
 * Ends a round of practice and saves one result for it. `left` is true when the
 * learner went away before its end: then it is saved only from three finished tasks on.
 * With an `id` it is never saved a second time. Null when there was nothing to save, or
 * it could not be stored.
 */
export async function finishRound(mode: VimModeId, { id, done, at, left = false }: { id?: string; done: readonly VimDone[]; at: number; left?: boolean }): Promise<Completed | null> {
  const { finished } = tally(done);
  if (left && finished < ROUND_MIN_TASKS) return null;
  const run = vimModeRun(mode);
  if (id === undefined) return saveOnce(run, { round: mode }, done, at);
  return (await isSaved(run, id)) ? null : saveOnce(run, { round: mode, id }, done, at);
}

const isSaved = (run: string, id: string): Promise<boolean> =>
  db()
    .results.where("mode")
    .equals(run)
    .filter((row) => row.info?.id === id)
    .count()
    .then((n) => n > 0, () => false);

/** Rounds that are held, in a browser without locks: there only this page knows of them. */
const held = new Set<string>();

/**
 * Keeps every other page off a round while this one plays or saves it. Gives the way to let go of it, or null when
 * somebody has it. When a page is closed, the browser lets go for it.
 */
export function holdRound(id: string): Promise<(() => void) | null> {
  const alone = () => {
    if (held.has(id)) return null;
    held.add(id);
    return () => void held.delete(id);
  };
  if (!navigator.locks) return Promise.resolve(alone());
  return new Promise((give) => {
    navigator.locks
      .request(`typid-vim-round-${id}`, { ifAvailable: true }, (lock) => (lock ? new Promise<void>((free) => give(free)) : give(null)))
      .catch(() => give(alone()));
  });
}

/**
 * Saves the rounds whose page was closed before their end, for the day they were made: a page that is closing cannot
 * do it itself. One that still goes on, here or in another tab, is left alone.
 */
export async function saveLeftRounds(): Promise<void> {
  for (const { id } of readRoundPlaces()) {
    const free = await holdRound(id);
    if (!free) continue;
    // Read again: another tab may have saved it just now.
    const round = readRoundPlaces().find((one) => one.id === id);
    const mode = round && vimMode(round.mode);
    // The pages that show results read them again.
    if (mode && (await finishRound(mode.id, round))) useVimWrites.setState((s) => ({ count: s.count + 1 }));
    // What the browser could not store now, it may store the next time.
    if (!mode || tally(round.done).finished === 0 || (await isSaved(vimModeRun(mode.id), id))) forgetRoundPlace(id);
    free();
    // The time of an older day must not stand in the header as that of today.
    await loadToday(Date.now());
  }
}
