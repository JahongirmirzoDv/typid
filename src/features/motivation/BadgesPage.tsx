"use client";

import {
  Brain,
  Check,
  Clock,
  Compass,
  Flame,
  Gauge,
  GraduationCap,
  Lock,
  SquareTerminal,
  Target,
  type LucideIcon,
} from "lucide-react";
import { useEffect } from "react";
import { BADGES, BADGE_GROUPS, type Badge, type BadgeGroup } from "@/content/achievements";
import { useProgress } from "@/store/progress";
import { ButtonLink, Card, PageHeader } from "@/ui";
import { syncBadges } from "./award";
import { certificateDate } from "./certificate";
import { GoalRing } from "./GoalRing";
import { LevelBar } from "./LevelBar";
import { statusView } from "./statusText";
import { useStatus, useTodaySync } from "./useStatus";

const GROUP_ICON: Record<BadgeGroup, LucideIcon> = {
  speed: Gauge,
  accuracy: Target,
  streaks: Flame,
  time: Clock,
  course: GraduationCap,
  memory: Brain,
  explore: Compass,
  vim: SquareTerminal,
};

/** What a visitor with no saved progress sees, and what is prerendered. */
const FRESH = statusView({
  streak: { current: 0, best: 0, lastDay: null, freezes: 0 },
  today: "1970-01-01",
  activeMs: 0,
  goalMinutes: 10,
  xp: 0,
});

function BadgeCard({ badge, earnedAt }: { badge: Badge; earnedAt: number | undefined }) {
  const Icon = GROUP_ICON[badge.group];
  const earned = earnedAt !== undefined;
  return (
    <li
      className={`flex gap-3 rounded-theme border p-4 ${
        earned ? "border-main/60 bg-surface" : "border-dashed border-line"
      }`}
    >
      <span
        aria-hidden
        className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${
          earned ? "bg-main text-on-main" : "bg-surface text-sub"
        }`}
      >
        <Icon size={18} strokeWidth={2} />
      </span>
      <div className="min-w-0">
        <h3 className={`font-medium leading-snug ${earned ? "text-text" : "text-sub"}`}>{badge.title}</h3>
        <p className="mt-1 text-sm leading-snug text-sub">{badge.description}</p>
        <p className={`mt-2 flex items-center gap-1.5 text-xs ${earned ? "text-main" : "text-sub"}`}>
          {earned ? (
            <>
              <Check aria-hidden size={14} strokeWidth={2.5} />
              <span>
                Earned <span className="font-mono tabular-nums">{certificateDate(earnedAt)}</span>
              </span>
            </>
          ) : (
            <>
              <Lock aria-hidden size={13} strokeWidth={2} />
              <span>Not earned yet</span>
            </>
          )}
        </p>
      </div>
    </li>
  );
}

/** Every badge by group: the earned ones with their date, the rest with what earns them. */
export function BadgesPage() {
  const ready = useProgress((s) => s.hydrated);
  const earned = useProgress((s) => s.badges);
  const xp = useProgress((s) => s.xp);
  const bestStreak = useProgress((s) => s.streak.best);
  useTodaySync();
  const status = useStatus() ?? FRESH;

  // Catch up on anything earned since the last check, so the page is never behind.
  useEffect(() => {
    if (ready) void syncBadges();
  }, [ready]);

  const earnedCount = BADGES.filter((b) => earned[b.id] !== undefined).length;

  return (
    <div className="pb-16">
      <PageHeader
        title="Badges"
        lead="Small rewards for showing up, getting faster and knowing your keys. Each one says what earns it."
      >
        <p className="font-mono text-sm tabular-nums text-sub">
          <span className="text-2xl text-main">{earnedCount}</span> / {BADGES.length} earned
        </p>
      </PageHeader>

      <Card className="mb-12 grid items-center gap-6 sm:grid-cols-3 sm:gap-8">
        <LevelBar xp={xp} />
        <div className="flex items-center gap-3">
          <Flame
            aria-hidden
            size={28}
            strokeWidth={1.75}
            className={status.practisedToday ? "shrink-0 fill-main text-main" : "shrink-0 text-sub"}
          />
          <div className="min-w-0">
            <p className="text-text">{status.streakLabel}</p>
            <p className="text-sm text-sub">
              {status.streakTip}
              {bestStreak > status.streakDays && ` Your best: ${bestStreak} ${bestStreak === 1 ? "day" : "days"}.`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <GoalRing value={status.goalValue} label={`${status.goalLabel}.`} size={44} stroke={5}>
            <span className="font-mono text-sm tabular-nums text-text">{status.minutesDone}</span>
          </GoalRing>
          <div className="min-w-0">
            <p className="text-text">{status.goalMet ? "Daily goal reached" : "Daily goal"}</p>
            <p className="text-sm text-sub">{status.goalTip}</p>
          </div>
        </div>
      </Card>

      <div className="flex flex-col gap-12">
        {BADGE_GROUPS.map((group) => {
          const badges = BADGES.filter((b) => b.group === group.id);
          const have = badges.filter((b) => earned[b.id] !== undefined).length;
          const headingId = `badges-${group.id}`;
          return (
            <section key={group.id} aria-labelledby={headingId}>
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <div>
                  <h2 id={headingId} className="text-lg font-semibold text-text">
                    {group.title}
                  </h2>
                  <p className="text-sm text-sub">{group.about}</p>
                </div>
                <p className="font-mono text-sm tabular-nums text-sub">
                  {have} / {badges.length}
                </p>
              </div>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {badges.map((badge) => (
                  <BadgeCard key={badge.id} badge={badge} earnedAt={earned[badge.id]} />
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <div className="mt-12 flex flex-wrap gap-3">
        <ButtonLink href="/certificate/">Your certificate</ButtonLink>
        <ButtonLink href="/stats/" variant="ghost">
          See your stats
        </ButtonLink>
      </div>
    </div>
  );
}
