"use client";

import { ArrowRight, Brain, CalendarDays, Check, Clock, Flame, Lightbulb, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { Layout } from "@/content/types";
import type { KeyKnowledge } from "@/engine/mastery";
import { MasteryMap } from "@/features/learn/MasteryMap";
import { lightsGainedOn } from "@/features/learn/mastery-view";
import { useFocusSoon } from "@/features/learn/steps/shared";
import { GoalRing, loadToday, useStatus, useToday } from "@/features/motivation";
import { db, localDay } from "@/store/db";
import { useProgress } from "@/store/progress";
import { useSettings } from "@/store/settings";
import { Button, ButtonLink } from "@/ui";
import type { PlanUnit, ReviewProgress } from "./plan";
import { dueByTomorrow, goOn, recapLines } from "./recap";
import { inReviews } from "./review";

function Line({ icon: Icon, children }: { icon: LucideIcon; children: string }) {
  return (
    <li className="flex items-start gap-3">
      <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-sub" />
      <span>{children}</span>
    </li>
  );
}

/**
 * Part 5: how today went. Minutes against the daily goal, the keys reviewed,
 * lights gained, the streak, and what tomorrow holds. Once "Done for today"
 * has been pressed the same page is what a later visit shows.
 */
export function Recap({
  day,
  review,
  reviewSkipped,
  list,
  layout,
  taught,
  knownKeys,
  nextUnit,
  finished,
  onDone,
}: {
  /** The local day of the session, "YYYY-MM-DD". */
  day: string;
  review: ReviewProgress | null;
  /** True when the review part was skipped today. */
  reviewSkipped: boolean;
  /** The learner's key knowledge, as it stands now. */
  list: readonly KeyKnowledge[];
  layout: Layout;
  /** The new keys of the units learned so far: the characters that come up for review. */
  taught: ReadonlySet<string>;
  /** The characters the learner can practise with. */
  knownKeys: readonly string[];
  /** What the course offers next; null when it is finished. */
  nextUnit: PlanUnit | null;
  /** True once the learner has closed the session for today. */
  finished: boolean;
  onDone(): void;
}) {
  const goalMinutes = useSettings((s) => s.dailyGoalMinutes);
  const activeDay = useToday((s) => s.day);
  const activeMs = useToday((s) => s.activeMs);
  const status = useStatus();
  const bestStreak = useProgress((s) => s.streak.best);
  const more = goOn(knownKeys, nextUnit);
  const [now] = useState(() => Date.now());
  const done = useFocusSoon<HTMLButtonElement>();

  // The last run may still be on its way into the day's total.
  useEffect(() => {
    void loadToday(Date.now());
  }, []);

  // Past midnight the header counts the new day. The session is still that of the day before, so its minutes stay,
  // and what was typed since comes on top.
  const [before, setBefore] = useState(0);
  const pastMidnight = activeDay !== null && activeDay > day;
  useEffect(() => {
    if (!pastMidnight) return;
    let live = true;
    db()
      .days.get(day)
      .then((row) => live && setBefore(row?.activeMs ?? 0))
      .catch(() => {
        // The day cannot be read: what the header shows is all there is to say.
      });
    return () => {
      live = false;
    };
  }, [pastMidnight, day]);
  const minutesMs = pastMidnight ? before + activeMs : activeDay === day ? activeMs : 0;

  const lines = useMemo(
    () =>
      recapLines({
        activeMs: minutesMs,
        goalMinutes,
        review,
        reviewSkipped,
        lightsGained: lightsGainedOn(list, day),
        streakDays: status?.streakDays ?? 0,
        bestStreak,
        dueTomorrow: dueByTomorrow(
          list.filter((k) => inReviews(layout, taught, k.key)),
          now,
          localDay,
        ),
        nextUnit,
      }),
    [minutesMs, day, goalMinutes, review, reviewSkipped, list, layout, taught, status, bestStreak, now, nextUnit],
  );

  return (
    <section aria-labelledby="today-recap" className="flex flex-col gap-10">
      {/* Announced when "Done for today" turns the recap into the day's last word. */}
      <div aria-live="polite" className="mx-auto flex w-full max-w-3xl flex-col gap-2 text-center">
        <p className="text-sm font-medium text-main">{finished ? "Today's session is done" : "Recap"}</p>
        <h2 id="today-recap" className="text-2xl font-semibold tracking-tight text-text sm:text-3xl">
          {finished ? "See you tomorrow" : "How today went"}
        </h2>
      </div>

      <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-8 sm:flex-row sm:items-start sm:gap-10">
        <GoalRing value={lines.goalValue} label={lines.goal} size={132} stroke={10}>
          <span className="flex flex-col items-center leading-none">
            <span className="font-mono text-4xl tabular-nums text-text">{lines.minutes}</span>
            <span className="mt-1 text-xs text-sub">of {goalMinutes} min</span>
          </span>
        </GoalRing>
        <ul className="flex flex-1 flex-col gap-3 text-text">
          <Line icon={lines.goalMet ? Check : Clock}>{lines.goal}</Line>
          <Line icon={Brain}>{lines.reviewed}</Line>
          <Line icon={Lightbulb}>{lines.lights}</Line>
          <Line icon={Flame}>{lines.streak}</Line>
          <Line icon={CalendarDays}>{lines.tomorrow}</Line>
        </ul>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        {!finished && (
          <Button ref={done} variant={lines.goalMet ? "primary" : "secondary"} size="lg" onClick={onDone}>
            Done for today
          </Button>
        )}
        <ButtonLink href={more.href} variant={!finished && lines.goalMet ? "secondary" : "primary"} size="lg">
          Keep practising
          <ArrowRight aria-hidden className="size-4" />
        </ButtonLink>
        {finished && (
          <ButtonLink href="/learn/" variant="ghost" size="lg">
            Back to the course
          </ButtonLink>
        )}
      </div>
      {(more.note || (!finished && !lines.goalMet)) && (
        <p className="-mt-6 text-center text-sm text-sub">
          {!finished && !lines.goalMet && <>A little more practice will reach today&apos;s goal. </>}
          {more.note}
        </p>
      )}

      <MasteryMap compact />
    </section>
  );
}
