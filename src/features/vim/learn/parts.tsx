import { Star } from "lucide-react";
import type { ReactNode } from "react";
import type { VimStep } from "@/content/vim/types";
import { CALM, Dots, type Mark } from "@/features/learn/steps/shared";
import type { VimDone } from "../scoring";

/** What every kind of step is given. */
export interface StepViewProps<K extends VimStep["kind"]> {
  step: Extract<VimStep, { kind: K }>;
  /** Entries that are there already: it goes on after them. */
  from: number;
  /** The commands the learner knows of, those of this unit included. */
  met: ReadonlySet<string>;
  /** What the button says that leads out of the step. */
  leave: string;
  /** Entry `n` of the step is there. It takes the place of an older one, and of all after it. */
  onDone(n: number, entry: VimDone): void;
  onEnd(): void;
}

export function StarRow({ stars, size }: { stars: number; size: "sm" | "lg" }) {
  return (
    <span role="img" aria-label={`${stars} of 3 stars`} className={`inline-flex ${size === "lg" ? "gap-2" : "gap-0.5"}`}>
      {[1, 2, 3].map((n) => (
        <Star key={n} aria-hidden strokeWidth={1.5} className={`${size === "lg" ? "size-12" : "size-4"} ${n <= stars ? "fill-main text-main" : "text-line"}`} />
      ))}
    </span>
  );
}

/** The slim bar at the top: one piece for each step. */
export function StepBar({ total, index, finished }: { total: number; index: number; finished: boolean }) {
  return (
    <div
      role="progressbar"
      aria-label="Steps in this unit"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={finished ? total : index}
      aria-valuetext={finished ? "All steps done" : `Step ${index + 1} of ${total}`}
      className="flex gap-1"
    >
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors ${finished || i < index ? "bg-main" : i === index ? "bg-main/50" : "bg-surface-2"} ${CALM}`} />
      ))}
    </div>
  );
}

/** A task or a question with the count over it. It is as wide as what is in it: some tasks take the whole page. */
export function Counted({ count, children }: { count: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full flex-col gap-4 has-[section.max-w-3xl]:max-w-3xl">
      {count}
      {children}
    </div>
  );
}

/** "2 of 5" with a dot for each. `aside`: a few words about the last one, which have their place kept. */
export function Count({ at, marks, what, aside }: { at: number; marks: readonly Mark[]; what: string; aside?: ReactNode }) {
  const now = Math.min(at + 1, marks.length);
  return (
    <div className="flex min-h-6 flex-wrap items-center gap-x-4 gap-y-1">
      <p className="font-mono text-sm tabular-nums text-sub">
        <span className="sr-only">{what} </span>
        {now} of {marks.length}
      </p>
      <Dots marks={marks} label={`${marks.filter((m) => m !== "todo").length} of ${marks.length} done`} />
      {aside}
    </div>
  );
}
