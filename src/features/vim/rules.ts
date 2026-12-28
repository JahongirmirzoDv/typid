/**
 * What one try at a task says about the commands it is about: the rules "After a
 * try" of docs/VIM.md. Pure; `store.ts` writes the result into the notes.
 */
import { vimSkill } from "@/content/vim/skills";
import type { VimLight } from "@/content/vim/types";
import type { Rating } from "@/engine/vim/task";
import { isFirstTry, type VimTry } from "./types";

export interface TryFacts {
  /** The commands that were used: `skillsUsed(events)`. */
  used: Iterable<string>;
  /** How many keys it took, against the par of the task: `rate`. */
  rating: Rating;
  /**
   * True in a round about one thing only, such as the Dot drill: whoever uses a
   * command there did not choose it. Leave it out for lessons, checks and mixed rounds.
   */
  oneThing?: boolean;
}

/** One light of one command, right or missed. */
export interface Mark {
  skill: string;
  light: VimLight;
  right: boolean;
}

/**
 * A command that is proved on a second text (`SkillMatch.proof`): it was used when
 * these keys did it and worked there as well. `skillsUsed` sees only the events, so
 * it leaves these out.
 */
export function usedWithProof(id: string, t: Pick<VimTry, "task" | "proved" | "events">): boolean {
  if (!t.task.proof || !t.proved) return false;
  const names = (vimSkill(id)?.match ?? []).flatMap((m) => (m.proof && m.name !== undefined ? m.name : []));
  return t.events.some((e) => e.type === "command" && !e.failed && !e.replayed && names.includes(e.name));
}

/** What to note after a try, Do before Choose. Most often nothing or a few. */
export function marksOfTry(t: VimTry, { used, rating, oneThing = false }: TryFacts): Mark[] {
  if (t.hint === "guided") return [];
  const seen = new Set(used);
  const about = t.task.skills[0];
  const good = [...new Set(t.task.skills)].filter((id) => seen.has(id) || usedWithProof(id, t));
  const all = (light: VimLight): Mark[] => good.map((skill) => ({ skill, light, right: true }));

  // Asked for one command by name: using it is Do for that one. Nothing was chosen, and a second go blames nobody.
  if (t.asked !== undefined) return isFirstTry(t) && good.includes(t.asked) ? [{ skill: t.asked, light: "do", right: true }] : [];

  const marks: Mark[] = isFirstTry(t) ? all("do") : [];
  // With the keys on request there is no miss, and nothing was chosen.
  if (t.hint !== "unaided") return marks;
  if (!t.reached || t.helped) return about === undefined ? [] : [{ skill: about, light: "do", right: false }];
  if (oneThing || !t.proved) return marks;
  if (rating !== "long") marks.push(...all("choose"));
  else if (about !== undefined && !good.includes(about)) marks.push({ skill: about, light: "choose", right: false });
  return marks;
}
