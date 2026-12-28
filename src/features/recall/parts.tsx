"use client";

import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { Button, Kbd, ProgressBar } from "@/ui";

/** "Question 3 of 20" with a bar under the page title. */
export function RoundProgress({ done, total, noun = "Question" }: { done: number; total: number; noun?: string }) {
  return (
    <div className="flex items-center gap-4">
      <span className="shrink-0 font-mono text-sm tabular-nums text-sub">
        {noun} {Math.min(done + 1, total)} of {total}
      </span>
      <ProgressBar value={total > 0 ? done / total : 0} label="Round progress" className="flex-1" />
    </div>
  );
}

/** The one line that says what to do, above the thing to answer. Announced when it changes. */
export function Prompt({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <p aria-live="polite" aria-atomic="true" className={`text-center text-lg text-text ${className}`}>
      {children}
    </p>
  );
}

/**
 * A key name drawn large, as the thing being asked about. It is hidden from
 * screen readers: the `Prompt` beside it carries the same name.
 */
export function BigKey({ name }: { name: string }) {
  return (
    <span
      aria-hidden
      className="mx-auto grid h-28 min-w-28 place-items-center rounded-theme bg-surface-2 px-6 font-mono text-7xl leading-none text-main"
    >
      {name}
    </span>
  );
}

/** A key name drawn as a small keycap, for lists of keys. */
export function Keycap({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "right" | "wrong" | "empty" }) {
  const look =
    tone === "right"
      ? "bg-surface-2 text-text"
      : tone === "wrong"
        ? "border border-dashed border-error text-error"
        : tone === "empty"
          ? "border border-dashed border-line text-sub"
          : "bg-surface-2 text-text";
  return (
    <span className={`inline-grid h-10 min-w-10 place-items-center rounded-theme px-2 font-mono text-lg leading-none ${look}`}>
      {children}
    </span>
  );
}

/** Shown after a wrong answer: the learner looks at the right answer, then goes on. */
export function GoOn({ onNext, focus = false, keys = false }: { onNext(): void; focus?: boolean; keys?: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <Button variant="primary" onClick={onNext} autoFocus={focus}>
        Next
        <ArrowRight aria-hidden size={16} />
      </Button>
      {keys && (
        <span className="text-sm text-sub">
          or press <Kbd>Enter</Kbd>
        </span>
      )}
    </div>
  );
}

/** On an upright phone the keys of a whole keyboard are smaller than a thumb. On its side they are nearly twice as big. */
export function TurnPhone() {
  return <p className="hidden text-center text-sm text-sub pointer-coarse:portrait:max-sm:block">Turn your phone on its side for bigger keys.</p>;
}
