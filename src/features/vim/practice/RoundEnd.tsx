"use client";

import { ArrowRight, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { vimHabit } from "@/content/vim/habits";
import { vimSkill } from "@/content/vim/skills";
import { unitOfSkill } from "@/content/vim/units";
import type { VimLight } from "@/content/vim/types";
import { Button, ButtonLink, Kbd } from "@/ui";
import { keysText, type Moved, type Summary, type Why } from "./summary";
import { GUARD_MS, useDoneKeys } from "./useDoneKeys";
import type { Finished } from "./useRecorder";

const WHY: Readonly<Record<Why, string>> = {
  skipped: "You skipped it this time. It gets easy after a few tries.",
  helped: "You looked at the keys. Next time try it without them.",
  wrong: "It went wrong here. A second look at it helps.",
  long: "You reached the goal, and there is a shorter way.",
};
const LIGHT: Readonly<Record<VimLight, string>> = { know: "Know", do: "Do", choose: "Choose" };
const MOST_MOVED = 5;

/** The end of a round: what went well, one thing to train next, and what moved on. */
export function RoundEnd({ finished, onAgain, againLabel = "Again", children }: { finished: Finished; onAgain(): void; againLabel?: string; children?: ReactNode }) {
  const { summary, moved, run } = finished;
  const again = useRef<HTMLButtonElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    window.scrollTo?.({ top: 0 });
    const timer = window.setTimeout(() => again.current?.focus({ preventScroll: true }), GUARD_MS);
    return () => window.clearTimeout(timer);
  }, []);
  useDoneKeys({ Enter: onAgain });

  return (
    <section aria-label="Your round" className="mx-auto flex w-full max-w-3xl flex-col gap-10">
      <div>
        <h2 ref={title} tabIndex={-1} className="text-3xl font-semibold tracking-tight text-text outline-none">
          {summary.well || "Done."}
        </h2>
        {run && run.award.xp > 0 && <p className="mt-2 text-sub">+{run.award.xp} XP</p>}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button ref={again} variant="primary" onClick={onAgain}>
            <RotateCcw aria-hidden className="size-4" />
            {againLabel}
            <Kbd>Enter</Kbd>
          </Button>
          <ButtonLink href="/vim/practice/">Something else</ButtonLink>
        </div>
      </div>

      {summary.keys > 0 && <Against summary={summary} />}
      {children}
      {summary.next && <Next next={summary.next} />}
      {moved.length > 0 && <MovedOn moved={moved} />}
    </section>
  );
}

/** The learner's keys and those of the short way, for all that was reached without help. */
function Against({ summary: { keys, short } }: { summary: Summary }) {
  if (keys <= short) return <p className="text-text">You needed {keysText(keys)} for all of it. No way of ours is shorter.</p>;
  const most = Math.max(keys, short);
  const rows = [
    { name: "Your keys", n: keys, color: "bg-main" },
    { name: "Our short way", n: short, color: "bg-sub" },
  ];
  return (
    <div>
      <h3 className="mb-3 text-sm text-sub">Keys you pressed</h3>
      <dl className="flex flex-col gap-2">
        {rows.map(({ name, n, color }) => (
          <div key={name} className="grid grid-cols-[7.5rem_1fr_3rem] items-center gap-3">
            <dt className="text-text">{name}</dt>
            <dd aria-hidden className="h-3 rounded-full bg-surface-2">
              <span className={`block h-full rounded-full ${color}`} style={{ width: `${(100 * n) / most}%` }} />
            </dd>
            <dd className="text-right font-mono tabular-nums text-text">{n}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Next({ next }: { next: NonNullable<Summary["next"]> }) {
  if ("habit" in next) {
    const habit = vimHabit(next.habit);
    if (!habit) return null;
    return (
      <Panel title="Train this next">
        <p className="font-medium text-text">{habit.name}</p>
        <p className="mt-1 text-text">{habit.say}</p>
        <Go href="/vim/practice/slow/">Drop the slow way</Go>
      </Panel>
    );
  }
  const skill = vimSkill(next.skill);
  if (!skill) return null;
  const unit = unitOfSkill(skill.id);
  return (
    <Panel title="Train this next">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <code className="rounded bg-surface-2 px-2 py-1 font-mono text-main">{skill.keys}</code>
        <span className="font-medium text-text">{skill.name}</span>
      </p>
      <p className="mt-2 text-text">{WHY[next.why]}</p>
      {unit && <Go href={`/vim/${unit.id}/`}>Go to the lesson “{unit.title}”</Go>}
    </Panel>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-theme bg-surface p-5">
      <h3 className="mb-3 text-sm text-sub">{title}</h3>
      {children}
    </div>
  );
}

function Go({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="mt-4 inline-flex items-center gap-1.5 text-main hover:underline">
      {children}
      <ArrowRight aria-hidden className="size-4" />
    </Link>
  );
}

function MovedOn({ moved }: { moved: readonly Moved[] }) {
  const more = moved.length - MOST_MOVED;
  return (
    <div>
      <h3 className="text-sm text-sub">What moved on</h3>
      <p className="mb-2 mt-1 text-text">Get a command right on a few different days, and it stays with you.</p>
      <ul className="flex flex-col divide-y divide-line">
        {moved.slice(0, MOST_MOVED).map(({ skill: id, light, days, of, lit, learned }) => {
          const skill = vimSkill(id)!;
          return (
            <li key={id} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-3 sm:grid-cols-[9rem_1fr_auto]">
              <code className="col-span-2 font-mono text-main sm:col-span-1">{skill.keys}</code>
              <span className="text-text">{skill.name}</span>
              <span className={`text-sm ${lit ? "text-success" : "text-sub"}`}>
                {learned ? "Learned" : lit ? `The light “${LIGHT[light]}” is on` : `${days} of ${of} days`}
              </span>
            </li>
          );
        })}
      </ul>
      {more > 0 && <p className="mt-2 text-sm text-sub">And {more} more.</p>}
    </div>
  );
}
