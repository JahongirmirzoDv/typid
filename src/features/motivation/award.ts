import { newBadges, type Badge, type BadgeContext } from "@/content/achievements";
import { loadKnowledge } from "@/features/learn/knowledge";
import { HOME_CODES } from "@/content/keys";
import { getLayout } from "@/content/layouts";
import { isLearned } from "@/engine/mastery";
import { levelFor, nextStreak, xpForRun } from "@/engine/motivation";
import type { Stats } from "@/engine/types";
import { db, getDays, getValue, localDay, setValue, type RunKind } from "@/store/db";
import { getProgress, useProgress, type StreakState } from "@/store/progress";
import { getSettings } from "@/store/settings";
import { toast } from "@/ui/toast";
import { loadCourse, type Course } from "./courseData";
import { useToday } from "./today";
import { buildContext, foldRun, sanitizeTotals, totalsFromRuns, type RunFact, type Totals } from "./totals";

/** What a finished run earned. */
export interface Award {
  /** Experience points earned by this run. */
  xp: number;
  /** The learner's level after the run. */
  level: number;
  leveledUp: boolean;
  streak: StreakState;
  /** Ids of badges earned by this run. */
  newBadges: string[];
}

export interface AwardInput {
  kind: RunKind;
  mode: string;
  stats: Stats;
  failed: boolean;
  /** Epoch ms when the run ended. */
  at: number;
  /**
   * True when the run is already stored: its row is among the saved results
   * and its time is in the day's row. `completeRun` saves first and passes
   * true. Left out, the run counts as not saved yet.
   */
  saved?: boolean;
}

/** Where the running totals are kept in the key-value table. */
export const TOTALS_KEY = "motivation.totals";

/** With more new badges than this at once, one message names the count instead of each badge. */
const MAX_BADGE_TOASTS = 3;

// Awards are worked out one at a time, so two runs finishing together cannot
// both read the same totals and lose one of the two.
let queue: Promise<unknown> = Promise.resolve();

function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const result = queue.then(job);
  queue = result.catch(() => undefined);
  return result;
}

/**
 * Works out and records what a finished run earned: XP, level, streak, badges.
 * Called once per run by `completeRun`, after the run itself is saved
 * (`saved: true`), so a run that could not be stored earns nothing; features
 * never call it directly.
 *
 * It never throws. If anything fails (the database cannot be read, say) the
 * run earns nothing and the learner's standing is returned unchanged.
 */
export function awardForRun(input: AwardInput): Promise<Award> {
  return inTurn(() => award(input)).catch(standing);
}

/**
 * Checks for badges earned outside a typing run (a unit completed, a key's
 * third light, a new game score), records them and announces them. Gives no XP
 * and leaves the streak alone. Returns the new badge ids. Never throws.
 *
 * Does nothing until saved progress has loaded: before that every badge would
 * look new.
 */
export function syncBadges(at: number = Date.now()): Promise<string[]> {
  return inTurn(async () => {
    if (!useProgress.getState().hydrated) return [];
    const stored = await readStored();
    if (stored.recounted) await setValue(TOTALS_KEY, stored.totals, at);
    const progress = getProgress();
    const fresh = newBadges(contextFor(stored, stored.totals, stored.days, progress.streak.best), progress.badges);
    for (const badge of fresh) useProgress.getState().earnBadge(badge.id, at);
    announce(null, fresh);
    return fresh.map((b) => b.id);
  }).catch(() => []);
}

/** The learner's standing with nothing earned. */
function standing(): Award {
  const progress = getProgress();
  return { xp: 0, level: levelFor(progress.xp).level, leveledUp: false, streak: progress.streak, newBadges: [] };
}

async function award(input: AwardInput): Promise<Award> {
  const { stats } = input;
  const day = localDay(input.at);
  const run: RunFact = {
    kind: input.kind,
    mode: input.mode,
    wpm: stats.wpm,
    accuracy: stats.accuracy,
    durationMs: stats.durationMs,
    failed: input.failed,
  };

  // Everything that can fail comes first; nothing is earned until it has all worked.
  const stored = await readStored();
  // Totals counted afresh from the saved results already hold a run that was saved first.
  const totals = stored.recounted && input.saved ? stored.totals : foldRun(stored.totals, run);
  await setValue(TOTALS_KEY, totals, input.at);

  // From here on nothing waits, so the learner's progress cannot change under us.
  const before = getProgress();
  const xp = xpForRun({ durationMs: stats.durationMs, accuracy: stats.accuracy, kind: input.kind, failed: input.failed });
  const streak = nextStreak(before.streak, day);
  const levelBefore = levelFor(before.xp).level;
  const level = levelFor(before.xp + xp).level;

  // A saved run's time is in the day's row already; one that is not saved yet is added by hand.
  const today = (stored.days.find((d) => d.day === day)?.activeMs ?? 0) + (input.saved ? 0 : Math.max(0, stats.durationMs));
  const days = [...stored.days.filter((d) => d.day !== day), { day, activeMs: today }];
  const fresh = newBadges(contextFor(stored, totals, days, streak.best), before.badges);

  const progress = useProgress.getState();
  if (xp > 0) progress.addXp(xp);
  if (streak !== before.streak) progress.setStreak(streak);
  for (const badge of fresh) progress.earnBadge(badge.id, input.at);
  useToday.getState().set(day, today);

  announce(level > levelBefore ? level : null, fresh);
  return { xp, level, leveledUp: level > levelBefore, streak, newBadges: fresh.map((b) => b.id) };
}

interface Stored {
  totals: Totals;
  /** True when the totals were missing and have just been counted from the saved results. */
  recounted: boolean;
  days: { day: string; activeMs: number }[];
  /** Keys of the learner's layout with all three lights. */
  learnedKeys: string[];
  homeChars: string[];
  scores: { game: string; score: number }[];
  course: Course;
}

async function readStored(): Promise<Stored> {
  const layoutId = getSettings().layout;
  const [rawTotals, days, knowledge, scores, course] = await Promise.all([
    getValue<unknown>(TOTALS_KEY),
    getDays(),
    loadKnowledge(layoutId),
    db().scores.toArray(),
    loadCourse(),
  ]);
  const saved = sanitizeTotals(rawTotals);
  const layout = getLayout(layoutId);
  return {
    totals: saved ?? (await countTotals()),
    recounted: saved === null,
    days,
    learnedKeys: knowledge.filter(isLearned).map((k) => k.key),
    homeChars: HOME_CODES.flatMap((code) => layout.chars[code]?.[0] ?? []),
    scores,
    course,
  };
}

/** Counts the totals from every saved result, oldest first. Needed once: after that they are kept up to date. */
async function countTotals(): Promise<Totals> {
  const runs: RunFact[] = [];
  await db()
    .results.orderBy("at")
    .each((r) => {
      runs.push({
        kind: r.kind,
        mode: r.mode,
        wpm: r.wpm,
        accuracy: r.accuracy,
        durationMs: r.durationMs,
        failed: r.failed === true,
      });
    });
  return totalsFromRuns(runs);
}

function contextFor(
  stored: Stored,
  totals: Totals,
  days: readonly { activeMs: number }[],
  bestStreak: number,
): BadgeContext {
  const progress = getProgress();
  return buildContext({
    totals,
    days,
    goalMinutes: getSettings().dailyGoalMinutes,
    bestStreak,
    lessonsDone: Object.values(progress.lessons).filter((l) => l?.done).length,
    course: stored.course.facts(progress.units),
    learnedKeys: stored.learnedKeys,
    homeChars: stored.homeChars,
    scores: stored.scores,
  });
}

/** Tells the learner what they just earned. A message that cannot be shown is dropped, never thrown. */
function announce(level: number | null, badges: readonly Badge[]): void {
  if (typeof window === "undefined") return;
  try {
    if (level !== null) toast(`You reached level ${level}.`, "success");
    if (badges.length > MAX_BADGE_TOASTS) {
      toast(`${badges.length} new badges earned. See them on the badges page.`, "success");
    } else {
      for (const badge of badges) toast(`Badge earned: ${badge.title}.`, "success");
    }
  } catch {
    // Nothing to do: the award itself is already recorded.
  }
}
