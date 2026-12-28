/**
 * What Typid knows about one Vim command: up to three lights and a day to come
 * back to it. The rules are in docs/VIM.md, "What Typid knows about a command".
 *
 * - Know: said right what it does, on two different days.
 * - Do: reached a goal with it at the first try, on three days.
 * - Choose: used it unasked where it was a good way, on two days.
 *
 * Not every command can earn all three (`lightsOf` in `src/content/vim/skills.ts`),
 * so the functions here are told which ones count. Pure, as `mastery.ts` is: the
 * caller says what time and which day it is, and gets a new note back.
 */
import type { VimLight } from "@/content/vim/types";
import { countDay, type StreakLight } from "./mastery";
import { REVIEW_INTERVALS_DAYS, applyReview, isDue, newReview, type ReviewItem } from "./review";

/** Days that light Know. */
export const KNOW_DAYS = 2;
/** Days that light Do. */
export const DO_DAYS = 3;
/** Days that light Choose. */
export const CHOOSE_DAYS = 2;

const DAYS: Readonly<Record<VimLight, number>> = { know: KNOW_DAYS, do: DO_DAYS, choose: CHOOSE_DAYS };

/** Plain data, safe to store: one note for each command that was met. */
export interface VimKnowledge {
  /** Id in `VIM_SKILLS`. */
  id: string;
  /** Epoch ms when the command was met. */
  introduced: number;
  know: StreakLight;
  do: StreakLight;
  choose: StreakLight;
  /** How often a goal was reached with it; for a command that is only asked about, how often the answer was right. */
  used: number;
  /** How often one of its lights was missed. */
  missed: number;
  review: ReviewItem;
}

const DARK: StreakLight = { streak: 0, lastDay: null, lit: false };

/** A command met at `now`: no lights, and first asked about a day later. */
export function newVimKnowledge(id: string, now: number): VimKnowledge {
  return { id, introduced: now, know: { ...DARK }, do: { ...DARK }, choose: { ...DARK }, used: 0, missed: 0, review: newReview(now) };
}

export interface VimMoment {
  /** The learner's calendar day, "YYYY-MM-DD". */
  day: string;
  /** Epoch ms. */
  now: number;
  /** Epoch ms: the end of that day. A review that falls due by then is today's, as in `planVimReviews`. */
  until: number;
  /** The lights this command can earn (`lightsOf`). */
  lights: readonly VimLight[];
}

/**
 * Records one answer for one light. Right counts once a day; a miss turns that
 * light off and makes the review due at once. A right answer moves the review on
 * only when it is due that day, and only for Do, or for Know where that is the only light:
 * what has to stay in the hands is not reviewed by saying what it does. A light
 * the command cannot earn changes nothing.
 */
export function recordVim(k: VimKnowledge, light: VimLight, right: boolean, { day, now, until, lights }: VimMoment): VimKnowledge {
  if (!lights.includes(light)) return k;
  const next = { ...k, [light]: countDay(k[light], right, day, DAYS[light]) };
  if (!right) return { ...next, missed: k.missed + 1, review: applyReview(k.review, false, now) };
  const main: VimLight = lights.every((x) => x === "know") ? "know" : "do";
  if (light !== main) return next;
  return { ...next, used: k.used + 1, review: isDue(k.review, until) ? applyReview(k.review, true, now) : k.review };
}

/** True when every light the command can earn is on. */
export function isLearned(k: VimKnowledge, lights: readonly VimLight[]): boolean {
  return lights.length > 0 && lights.every((light) => k[light].lit);
}

type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value);
const isTime = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;

function readLight(value: unknown): StreakLight | null {
  if (!isFields(value) || !isCount(value.streak) || typeof value.lit !== "boolean") return null;
  const { streak, lit, lastDay } = value;
  if (lastDay !== null && !(typeof lastDay === "string" && /^\d{4}-\d\d-\d\d$/.test(lastDay))) return null;
  return { streak, lastDay, lit };
}

/** A stored note, or null when it is not a whole one: a copy may come from a file or from another device. */
export function readVimKnowledge(value: unknown): VimKnowledge | null {
  if (!isFields(value) || typeof value.id !== "string" || value.id === "" || !isTime(value.introduced)) return null;
  const [know, does, choose] = [readLight(value.know), readLight(value.do), readLight(value.choose)];
  const review = value.review;
  if (!know || !does || !choose || !isCount(value.used) || !isCount(value.missed) || !isFields(review)) return null;
  const { box, due, last } = review;
  if (!isCount(box) || box >= REVIEW_INTERVALS_DAYS.length || !isTime(due) || (last !== null && !isTime(last))) return null;
  return { id: value.id, introduced: value.introduced, know, do: does, choose, used: value.used, missed: value.missed, review: { box, due, last } };
}
