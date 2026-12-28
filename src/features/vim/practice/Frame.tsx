import { ArrowLeft, Star } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { CALM } from "@/features/learn/steps/shared";
import type { VimModeInfo } from "./catalog";

export interface Progress {
  /** The task on screen, from 0. The same as `total` at the end. */
  at: number;
  total: number;
}

/** The slim line at the top, one piece for each task. It says how far, and never how well. */
function Line({ at, total }: Progress) {
  return (
    <div
      role="progressbar"
      aria-label="Tasks in this round"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={at}
      aria-valuetext={at >= total ? "All done" : `${at + 1} of ${total}`}
      className="flex gap-1"
    >
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors ${i < at ? "bg-main" : i === at ? "bg-main/50" : "bg-surface-2"} ${CALM}`} />
      ))}
    </div>
  );
}

/** Stars for one edit. */
export function Stars({ stars, size = "size-4" }: { stars: number; size?: string }) {
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={`${stars} of 3 stars`}>
      {[1, 2, 3].map((n) => (
        <Star key={n} aria-hidden strokeWidth={1.75} className={`${size} ${n <= stars ? "fill-main text-main" : "text-line"}`} />
      ))}
    </span>
  );
}

/** The page of one practice mode: the way back, its name, how far the round is, and the round itself. */
export function Frame({ info, progress, aside, note, children }: { info: VimModeInfo; progress?: Progress; aside?: ReactNode; note?: ReactNode; children: ReactNode }) {
  const running = progress !== undefined && progress.at < progress.total;
  return (
    <div className="flex flex-1 flex-col gap-8 py-6">
      <header className="flex flex-col gap-3">
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/vim/practice/" className="inline-flex shrink-0 items-center gap-1.5 rounded-md py-1 pr-1 text-sm text-sub hover:text-text">
              <ArrowLeft aria-hidden className="size-4" />
              Practice
            </Link>
            <h1 className="min-w-0 text-base font-medium text-text">{info.name}</h1>
          </div>
          {(aside || running) && (
            <div className="flex items-center gap-4">
              {aside}
              {running && progress.total > 1 && (
                <p className="font-mono text-sm tabular-nums text-sub">
                  {progress.at + 1} of {progress.total}
                </p>
              )}
            </div>
          )}
        </div>
        {progress && progress.total > 1 && <Line {...progress} />}
        {note && <p className="text-sm text-sub">{note}</p>}
      </header>
      <div className="flex flex-1 flex-col">{children}</div>
    </div>
  );
}
