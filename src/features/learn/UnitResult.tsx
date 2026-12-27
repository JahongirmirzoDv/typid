"use client";

import { ArrowRight, RotateCcw, Star } from "lucide-react";
import { STAR_ACCURACY, type Unit } from "@/content/curriculum/types";
import { FINGER_DAYS, FLUENCY_DAYS, PLACE_DAYS, type KeyKnowledge } from "@/engine/mastery";
import { Button, ButtonLink, Stat } from "@/ui";
import { encouragementFor, nextStarHint, type Stars } from "./scoring";
import { Keycap, useFocusSoon } from "./steps/shared";
import type { CourseUnit } from "./useCourse";

/** The pages that open a unit and want its result to lead back to them. */
export type UnitOrigin = "today" | "assignment";

const WAY_BACK: Readonly<Record<UnitOrigin, { href: string; label: string }>> = {
  today: { href: "/today/", label: "Back to today's session" },
  assignment: { href: "/assignment/", label: "Back to your assignment" },
};

/** The address of a unit with the mark that says where it was opened from. */
const unitFrom = (unitId: string, from: UnitOrigin) => `/learn/${unitId}/?from=${from}`;

/** The address of a unit as today's session opens it. */
export function unitFromTodayHref(unitId: string): string {
  return unitFrom(unitId, "today");
}

/** The address of a unit as a teacher's assignment opens it. */
export function unitFromAssignmentHref(unitId: string): string {
  return unitFrom(unitId, "assignment");
}

/**
 * Where the address says the unit was opened from; null when it does not say.
 * Give it `window.location.search`, read once the page is running in the
 * browser: the unit pages are plain files, so nothing on the server ever sees
 * the address.
 */
export function openedFrom(search: string): UnitOrigin | null {
  const from = new URLSearchParams(search).get("from");
  return from === "today" || from === "assignment" ? from : null;
}

/** True when the address says the unit was opened from today's session. */
export function openedFromToday(search: string): boolean {
  return openedFrom(search) === "today";
}

export interface UnitResultProps {
  unit: Unit;
  stars: Stars;
  /** True when this run made the unit count as learned. */
  passed: boolean;
  /** Accuracy of the scored typing; null when the unit measures nothing. */
  accuracy: number | null;
  /** Best speed in the scored typing; null before the Fluency stage, where speed is not shown. */
  wpm: number | null;
  /** Experience points this run earned. */
  xp: number;
  /** Saved knowledge by key, for the three lights of each new key. */
  knowledge: Readonly<Record<string, KeyKnowledge>>;
  /** The unit to go on to; null when there is none left. */
  next: CourseUnit | null;
  /** The page the unit was opened from: the way back leads there, not to the course. */
  from?: UnitOrigin | null;
  onAgain(): void;
}

/**
 * The accuracy as a whole figure. A unit that fell short of the accuracy it
 * needs never shows that figure: 89.8% reads 89%, not the 90% that would have
 * passed. The key check does the same on its own screen.
 */
function shownAccuracy(accuracy: number, passed: boolean): number {
  return !passed && accuracy < STAR_ACCURACY.one ? Math.floor(accuracy) : Math.round(accuracy);
}

function StarRow({ stars }: { stars: Stars }) {
  return (
    <div role="img" aria-label={`${stars} of 3 stars`} className="flex gap-2">
      {[1, 2, 3].map((n) => (
        <Star
          key={n}
          aria-hidden
          strokeWidth={1.5}
          className={`size-12 ${n <= stars ? "fill-main text-main" : "text-line"}`}
        />
      ))}
    </div>
  );
}

/** One of a key's three lights. On and off differ by fill, not by colour alone. */
function Light({ name, on, days, needed }: { name: string; on: boolean; days: number; needed: number }) {
  return (
    <span className="flex flex-col items-center gap-1">
      <span aria-hidden className={`size-3.5 rounded-full border-2 ${on ? "border-main bg-main" : "border-line"}`} />
      <span className="text-xs text-sub">{name}</span>
      <span className="sr-only">{on ? "lit" : `not lit yet, ${Math.min(days, needed)} of ${needed} days`}</span>
    </span>
  );
}

function KeyLights({ name, k }: { name: string; k: KeyKnowledge | undefined }) {
  return (
    <li className="flex items-center gap-4 rounded-theme bg-surface px-4 py-3">
      <Keycap>{name === " " ? "Space" : name}</Keycap>
      <span className="flex gap-3">
        <Light name="Place" on={k?.place.lit ?? false} days={k?.place.streak ?? 0} needed={PLACE_DAYS} />
        <Light name="Finger" on={k?.finger.lit ?? false} days={k?.finger.streak ?? 0} needed={FINGER_DAYS} />
        <Light name="Fluency" on={k?.fluency.lit ?? false} days={k?.fluency.days.length ?? 0} needed={FLUENCY_DAYS} />
      </span>
    </li>
  );
}

/**
 * The end of a unit: stars, accuracy, the three lights of each new key, one
 * sentence of encouragement, and where to go next.
 */
export function UnitResult({ unit, stars, passed, accuracy, wpm, xp, knowledge, next, from = null, onAgain }: UnitResultProps) {
  const forward = useFocusSoon<HTMLAnchorElement>();
  const again = useFocusSoon<HTMLButtonElement>();
  const hasCheck = unit.steps.some((s) => s.kind === "check");
  const hasScored = unit.steps.some((s) => s.kind === "type" && s.scored);
  const starHint = nextStarHint({ stars, quizAccuracy: accuracy, wpm: wpm ?? 0, speedGoal: wpm === null ? null : unit.speedGoal });
  const allLit = unit.newKeys.every((key) => {
    const k = knowledge[key];
    return k !== undefined && k.place.lit && k.finger.lit && k.fluency.lit;
  });
  // Go on when the unit is learned; otherwise the natural next thing is another go. A unit opened from
  // today's session or from an assignment goes on there: that page knows what comes next.
  const main: "back" | "next" | "again" = !passed ? "again" : from ? "back" : next ? "next" : "again";
  const back = from && (
    <ButtonLink ref={main === "back" ? forward : undefined} href={WAY_BACK[from].href} variant={main === "back" ? "primary" : "ghost"} size="lg">
      {WAY_BACK[from].label}
    </ButtonLink>
  );

  return (
    <section aria-labelledby="unit-result" className="mx-auto flex w-full max-w-3xl flex-col items-center gap-8 py-4 text-center">
      <StarRow stars={stars} />

      <div className="flex flex-col gap-3" role="status">
        <h2 id="unit-result" className="text-2xl font-semibold tracking-tight text-text sm:text-3xl">
          {passed ? "Unit learned" : "Not learned yet"}
        </h2>
        <p className="text-lg text-text">{encouragementFor(stars)}</p>
        {!passed && (
          <p className="text-sub">
            {hasCheck
              ? "A unit counts as learned once you pass its key check."
              : hasScored
                ? "A unit counts as learned once every step is done and the scored typing is 90% accurate."
                : "A unit counts as learned once every step is done."}
          </p>
        )}
        {starHint && <p className="text-sub">{starHint}</p>}
      </div>

      {(accuracy !== null || xp > 0) && (
        <div className="flex flex-wrap items-end justify-center gap-10">
          {accuracy !== null && <Stat label="accuracy" value={`${shownAccuracy(accuracy, passed)}%`} accent size="lg" />}
          {accuracy !== null && wpm !== null && <Stat label="wpm" value={Math.round(wpm)} size="lg" />}
          {xp > 0 && <Stat label="xp earned" value={`+${xp}`} />}
        </div>
      )}

      {unit.newKeys.length > 0 && (
        <div className="flex flex-col items-center gap-3">
          <h3 className="text-sm text-sub">{unit.newKeys.length === 1 ? "Your new key" : "Your new keys"}</h3>
          <ul className="flex flex-wrap justify-center gap-3">
            {unit.newKeys.map((key) => (
              <KeyLights key={key} name={key} k={knowledge[key]} />
            ))}
          </ul>
          {!allLit && (
            <p className="max-w-xl text-sm text-sub">
              A light turns on when you get a key right on separate days: its place, its finger, then typing it
              without hints. Come back tomorrow to light more.
            </p>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3">
        {main === "back" && back}
        {next && (
          <ButtonLink
            ref={main === "next" ? forward : undefined}
            href={`/learn/${next.id}/`}
            variant={main === "next" ? "primary" : "secondary"}
            size="lg"
          >
            Continue to {next.title}
            <ArrowRight aria-hidden className="size-4" />
          </ButtonLink>
        )}
        <Button ref={main === "again" ? again : undefined} variant={main === "again" ? "primary" : "secondary"} size="lg" onClick={onAgain}>
          <RotateCcw aria-hidden className="size-4" />
          Practise again
        </Button>
        {back ? (
          main !== "back" && back
        ) : (
          <ButtonLink href="/learn/" variant="ghost" size="lg">
            Back to the course
          </ButtonLink>
        )}
      </div>
      {!next && passed && <p className="text-sub">That was the last unit left. You have finished the whole course.</p>}
    </section>
  );
}
