import { Check, ChevronDown, Star } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { vimSkill } from "@/content/vim/skills";
import type { VimUnitMeta } from "@/content/vim/types";
import { VIM_STAGES, VIM_UNITS, vimUnit, vimUnitsOfStage } from "@/content/vim/units";
import type { UnitProgress } from "@/store/progress";
import { Button, Kbd } from "@/ui";
import { namesOf } from "../commands/names";
import { inHours, minutesUpTo } from "./view";

/** Keys shown on a card before the rest are summed up. */
const MAX_KEYS = 6;
const KIND: Readonly<Record<VimUnitMeta["kind"], string | null>> = { lesson: null, review: "Review", checkpoint: "Check", cards: "To read", exam: "Exam" };

function Stars({ earned }: { earned: number }) {
  return (
    <span role="img" aria-label={`${earned} of 3 stars`} className="flex gap-0.5">
      {[1, 2, 3].map((n) => (
        <Star key={n} aria-hidden strokeWidth={1.75} className={`size-4 ${n <= earned ? "fill-main text-main" : "text-line"}`} />
      ))}
    </span>
  );
}

function UnitCard({ unit, progress, upNext }: { unit: VimUnitMeta; progress: UnitProgress | undefined; upNext: boolean }) {
  const learned = progress?.checkPassed === true;
  const names = unit.teaches.flatMap((id) => namesOf(vimSkill(id)?.keys ?? "").names);
  const more = names.length - MAX_KEYS;
  const kind = KIND[unit.kind];
  return (
    <li>
      <Link
        href={`/vim/${unit.id}/`}
        // The whole course is on this page: all its lessons ahead of time would be a lot to load.
        prefetch={false}
        className={`flex h-full flex-col gap-3 rounded-theme bg-surface p-4 transition-colors hover:bg-surface-2 ${upNext ? "ring-2 ring-main" : ""}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-xs tabular-nums text-sub">
              <span className="sr-only">Unit </span>
              {String(unit.number).padStart(2, "0")}
              {kind && <span className="ml-2 font-sans">{kind}</span>}
              {upNext && <span className="ml-2 font-sans text-main">Up next</span>}
            </p>
            <h4 className="mt-0.5 font-medium text-text">{unit.title}</h4>
          </div>
          {learned && (
            <span className="flex shrink-0 items-center text-success">
              <Check aria-hidden className="size-5" />
              <span className="sr-only">Learned</span>
            </span>
          )}
        </div>
        {names.length > 0 && (
          <p className="flex flex-wrap items-center gap-1" translate="no">
            <span className="sr-only">Commands: </span>
            {names.slice(0, MAX_KEYS).map((name, i) => (
              <Kbd key={name + i}>{name}</Kbd>
            ))}
            {more > 0 && <span className="ml-1 font-mono text-xs text-sub">+{more}</span>}
          </p>
        )}
        <div className="mt-auto flex items-center justify-between gap-3 pt-1">
          <Stars earned={progress?.stars ?? 0} />
          <span className="font-mono text-xs tabular-nums text-sub">{unit.minutes} min</span>
        </div>
      </Link>
    </li>
  );
}

/** The stages as rows that open, the learner's own one open already. Nothing is locked. `aside`: units that are there but not counted. */
export function StageMap({ units, aside, next }: { units: Readonly<Record<string, UnitProgress>>; aside: readonly VimUnitMeta[]; next: VimUnitMeta | null }) {
  const [all, setAll] = useState(false);
  const current = next?.stage ?? VIM_STAGES[0].id;
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="max-w-3xl">
          <h2 id="course" className="text-xl font-semibold tracking-tight text-text">
            The course
          </h2>
          <p className="mt-1 text-sub">
            {VIM_STAGES.length} stages, {VIM_UNITS.length - aside.length} short units, about {inHours(minutesUpTo(VIM_UNITS.at(-1)!.id))} in all. Take them in order, or open any unit you like: nothing is
            locked.
          </p>
          <p className="mt-1 text-sub">
            After the first stage, about {inHours(minutesUpTo(vimUnitsOfStage("start").at(-1)!.id))}, you can keep a note or a list in Vim. After unit{" "}
            {vimUnit("vim-your-editor")!.number}, about {inHours(minutesUpTo("vim-your-editor"))}, you can use Vim for your work.
          </p>
        </div>
        <Button variant="secondary" size="sm" aria-pressed={all} onClick={() => setAll(!all)}>
          {all ? "Show one stage" : "Show all units"}
        </Button>
      </div>
      <div className="mt-6 border-t border-line">
        {VIM_STAGES.map((stage) => {
          const inStage = vimUnitsOfStage(stage.id);
          const learned = inStage.filter((u) => units[u.id]?.checkPassed === true).length;
          const counted = inStage.filter((u) => !aside.includes(u)).length;
          return (
            <details key={stage.id} open={all || stage.id === current} className="group border-b border-line">
              <summary className="flex cursor-pointer list-none items-center gap-4 rounded-md py-4 hover:bg-surface sm:px-3 [&::-webkit-details-marker]:hidden">
                <span aria-hidden className={`hidden w-7 shrink-0 text-right font-mono text-lg tabular-nums sm:block ${learned === counted ? "text-main" : "text-sub"}`}>
                  {stage.number + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <h3 className="font-semibold tracking-tight text-text">
                    <span className="sr-only">Stage {stage.number + 1}: </span>
                    {stage.title}
                  </h3>
                  <span className="mt-0.5 block text-sm text-sub">{stage.summary}</span>
                </span>
                <span className="shrink-0 font-mono text-sm tabular-nums text-sub">
                  {learned}/{counted}
                  <span className="sr-only"> units learned</span>
                </span>
                <ChevronDown aria-hidden className="size-5 shrink-0 text-sub transition-transform group-open:rotate-180 motion-reduce:transition-none" />
              </summary>
              <ul className="grid gap-3 pb-6 pt-2 sm:grid-cols-2 lg:grid-cols-3">
                {inStage.map((unit) => (
                  <UnitCard key={unit.id} unit={unit} progress={units[unit.id]} upNext={next?.id === unit.id} />
                ))}
              </ul>
            </details>
          );
        })}
      </div>
    </>
  );
}
