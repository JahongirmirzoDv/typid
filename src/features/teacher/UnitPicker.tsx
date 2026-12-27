"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import { STAGES, unitsOfStage, type UnitMeta } from "@/content/curriculum";
import type { Stage } from "@/content/curriculum/types";
import { CALM } from "@/features/learn/steps/shared";

const CHECKBOX = "size-5 shrink-0 cursor-pointer accent-main";

/** One stage: a checkbox for all of it, and its lessons behind a button. */
function StageRow({
  stage,
  picked,
  onChange,
}: {
  stage: Stage;
  picked: ReadonlySet<string>;
  /** Picks these lessons, or puts them back. */
  onChange(units: readonly UnitMeta[], on: boolean): void;
}) {
  const id = useId();
  const units = unitsOfStage(stage.id);
  const count = units.filter((u) => picked.has(u.id)).length;
  const all = count === units.length;
  const some = count > 0 && !all;
  // A stage that is partly picked opens by itself, so that it can be seen which of its lessons are.
  const [open, setOpen] = useState(some);

  return (
    <li className="px-3 py-2 sm:px-4">
      <div className="flex items-center gap-2 sm:gap-3">
        <input
          id={id}
          type="checkbox"
          checked={all}
          ref={(el) => {
            if (el) el.indeterminate = some;
          }}
          onChange={() => onChange(units, !all)}
          className={CHECKBOX}
        />
        <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer py-1.5 font-medium text-text">
          {stage.title}
        </label>
        <span className="shrink-0 font-mono text-sm tabular-nums text-sub">
          {count}/{units.length}
          <span className="sr-only"> lessons picked</span>
        </span>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`${id}-lessons`}
          aria-label={`Lessons in ${stage.title}`}
          onClick={() => setOpen(!open)}
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1.5 text-sm text-sub hover:bg-surface hover:text-text"
        >
          Lessons
          <ChevronDown aria-hidden className={`size-4 transition-transform ${CALM} ${open ? "rotate-180" : ""}`} />
        </button>
      </div>
      <ul id={`${id}-lessons`} hidden={!open} className="grid gap-x-6 pb-2 pl-8 sm:grid-cols-2">
        {units.map((unit) => (
          <li key={unit.id} className="flex items-center gap-3">
            <input
              id={`${id}-${unit.id}`}
              type="checkbox"
              checked={picked.has(unit.id)}
              onChange={(e) => onChange([unit], e.target.checked)}
              className={CHECKBOX}
            />
            <label htmlFor={`${id}-${unit.id}`} className="flex min-w-0 flex-1 cursor-pointer items-baseline gap-2 py-1.5 text-sm text-text">
              <span className="font-mono tabular-nums text-sub">{unit.number}</span> {unit.title}{" "}
              <span className="ml-auto shrink-0 font-mono text-xs tabular-nums text-sub">{unit.minutes} min</span>
            </label>
          </li>
        ))}
      </ul>
    </li>
  );
}

/** The course as checkboxes: whole stages, or the lessons in them one by one. */
export function UnitPicker({ picked, onChange }: { picked: ReadonlySet<string>; onChange(next: ReadonlySet<string>): void }) {
  const change = (units: readonly UnitMeta[], on: boolean) => {
    const next = new Set(picked);
    for (const unit of units) {
      if (on) next.add(unit.id);
      else next.delete(unit.id);
    }
    onChange(next);
  };
  return (
    <ul className="divide-y divide-line rounded-theme border border-line">
      {STAGES.map((stage) => (
        <StageRow key={stage.id} stage={stage} picked={picked} onChange={change} />
      ))}
    </ul>
  );
}
