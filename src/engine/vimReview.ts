/**
 * Which Vim commands to come back to today. Ten a day at most, so that a week off
 * never ends in a mountain: what does not fit waits, and the page never says how
 * much that is. Pure: the clock, the calendar and the course come in as arguments.
 */
import type { SkillLevel } from "@/content/vim/types";
import { DAY_MS } from "./review";
import type { VimKnowledge } from "./vimSkill";

/** The most commands to review in one day. */
export const REVIEWS_A_DAY = 10;
/** Calendar days without Vim after which the learner is welcomed back. */
export const AWAY_DAYS = 7;

const RANK: Readonly<Record<SkillLevel, number>> = { essential: 0, common: 1, expert: 2 };

export interface VimReviewPlan {
  /** Ids of the commands, first the ones to ask first. */
  skills: string[];
  /** A week or more has passed since the last Vim: "Welcome back. Ten to warm up." */
  welcomeBack: boolean;
}

export interface VimReviewClock {
  /** Epoch ms. */
  now: number;
  /** The learner's calendar day of an instant, "YYYY-MM-DD" (`localDay`). */
  dayOf(at: number): string;
  /** The level of a command, or undefined when the course does not teach it any more. */
  levelOf(id: string): SkillLevel | undefined;
}

/** The last calendar day on which anything was done with this command. */
function lastDay(k: VimKnowledge, dayOf: (at: number) => string): string {
  const days = [dayOf(k.introduced), k.know.lastDay, k.do.lastDay, k.choose.lastDay, k.review.last === null ? null : dayOf(k.review.last)];
  // "YYYY-MM-DD" sorts as text.
  return days.reduce<string>((a, b) => (b !== null && b > a ? b : a), "");
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

/**
 * Today's reviews: the commands that fall due by the end of the learner's day, the
 * most overdue first, counted in calendar days; among those the essential ones
 * before the common and the expert ones. A command met at eight last night is asked
 * at any hour of today, not only after eight. What was reviewed earlier today counts towards the ten; a command that
 * was missed today is due again and is asked again.
 *
 * After a week away the list is filled up to ten with the commands that are due
 * next, as long as the learner has met that many.
 */
export function planVimReviews(notes: readonly VimKnowledge[], { now, dayOf, levelOf }: VimReviewClock): VimReviewPlan {
  const today = dayOf(now);
  const taught = notes.flatMap((k) => {
    const level = levelOf(k.id);
    return level ? [{ k, rank: RANK[level], late: daysBetween(dayOf(k.review.due), today) }] : [];
  });
  if (taught.length === 0) return { skills: [], welcomeBack: false };

  taught.sort((a, b) => b.late - a.late || a.rank - b.rank || a.k.review.due - b.k.review.due || (a.k.id < b.k.id ? -1 : 1));
  const last = taught.map(({ k }) => lastDay(k, dayOf)).reduce((a, b) => (b > a ? b : a));
  const welcomeBack = daysBetween(last, today) >= AWAY_DAYS;
  const done = taught.filter(({ k, late }) => late < 0 && k.review.last !== null && dayOf(k.review.last) === today).length;
  const asked = welcomeBack ? taught : taught.filter(({ late }) => late >= 0);
  return { skills: asked.slice(0, Math.max(0, REVIEWS_A_DAY - done)).map(({ k }) => k.id), welcomeBack };
}
