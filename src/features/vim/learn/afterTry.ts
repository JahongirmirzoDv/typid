/** What is seen in a finished try: which commands it used, how it compares with a good answer, and what the coach says. Pure. */
import { skillsUsed } from "@/content/vim/match";
import { vimSkill } from "@/content/vim/skills";
import type { VimTask } from "@/content/vim/types";
import { advise, findHabits } from "@/engine/vim/coach";
import type { Advice } from "@/engine/vim/coach.types";
import { run } from "@/engine/vim/index";
import { parseKeys } from "@/engine/vim/keys";
import { keyCost, parOf, rate, startTask, withinCheck, type Rating } from "@/engine/vim/task";
import { usedWithProof } from "../rules";
import { isFirstTry, type VimTry } from "../types";

export interface Seen {
  used: ReadonlySet<string>;
  rating: Rating;
  /** The one thing to say, or null. */
  advice: Advice | null;
  /** Ids of the slow ways that showed, without those that the good answer takes as well. */
  habits: readonly string[];
}

/** `met`: the commands the learner knows of. The coach speaks about no others. */
export function lookAt({ task, keys, events, hint, reached }: VimTry, met: ReadonlySet<string>): Seen {
  const seen = { used: skillsUsed(events), rating: rate(keyCost(task, keys), parOf(task)) };
  // With the keys on the screen, the way was not the learner's own. A try that was given up says nothing about habits.
  if (hint === "guided" || !reached) return { ...seen, advice: null, habits: [] };
  const start = startTask(task);
  const usual = new Set(findHabits(start, parseKeys(task.best), met).map((h) => h.id));
  const habits = findHabits(start, keys, met).flatMap(({ id }) => (usual.has(id) ? [] : [id]));
  return { ...seen, advice: advise(task, keys, met), habits };
}

/** The good answer as a try of its own, to see which commands it takes. */
function bestUses(task: VimTask, id: string): boolean {
  const { events } = run(startTask(task), task.best);
  return skillsUsed(events).has(id) || usedWithProof(id, { task, events, proved: true });
}

/**
 * The command a task is about, when it was solved without it. Any way counts, but whoever always finds another one never
 * gets to know the command, and its review would stay due for ever. So a lesson and a review ask for it once more.
 */
export function commandLeftOut(t: VimTry, used: ReadonlySet<string>): string | null {
  const id = t.task.skills[0];
  if (t.hint === "guided" || !t.reached || !t.proved || id === undefined || !vimSkill(id)) return null;
  return used.has(id) || usedWithProof(id, t) || !bestUses(t.task, id) ? null : id;
}

/** Whether a task of a check counts as right (docs/VIM.md, "How a try is judged"). */
export function rightInCheck(t: VimTry): boolean {
  return isFirstTry(t) && withinCheck(t.task, keyCost(t.task, t.keys));
}

/** The same in words, for the line above the box. */
export function checkWords(t: VimTry): string {
  if (!t.reached) return "Skipped.";
  if (rightInCheck(t)) return "Right.";
  if (t.helped) return "With help it does not count here. You will see it again.";
  if (t.restarts > 0) return "Only a first try counts here. You will see it again.";
  if (!t.proved) return "It has to work on the second text too. You will see it again.";
  return "The text is right, but it took too many keys to count.";
}
