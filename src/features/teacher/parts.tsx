import { Star } from "lucide-react";
import type { Stars } from "@/features/learn/scoring";
import { plural } from "@/features/stats/format";

/** How the text fields of both pages look. */
export const FIELD = "w-full rounded-theme border border-line bg-surface px-3 py-2 text-text placeholder:text-sub";

export function StarRow({ stars }: { stars: Stars }) {
  return (
    <span className="inline-flex gap-0.5">
      {[1, 2, 3].map((n) => (
        <Star key={n} aria-hidden strokeWidth={1.75} className={`size-4 shrink-0 ${n <= stars ? "fill-main text-main" : "text-line"}`} />
      ))}
    </span>
  );
}

/** "1 lesson of this assignment is not in this copy of Typid": a newer copy of the site made it. */
export function notHere(count: number): string {
  return `${plural(count, "lesson")} of this assignment ${count === 1 ? "is" : "are"} not in this copy of Typid`;
}

/** What went wrong with a form, said aloud as well as shown. */
export function Problem({ children }: { children: string }) {
  return (
    <p role="alert" className="text-sm text-error">
      {children}
    </p>
  );
}
