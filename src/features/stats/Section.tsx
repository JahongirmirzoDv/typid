import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Card, EmptyState } from "@/ui";
import { LINKS } from "./links";

/** Switches a transition off for learners who asked for less motion, by system setting or in Typid's settings. */
const CALM = "motion-reduce:transition-none [html[data-motion=reduce]_&]:transition-none";

/**
 * A quiet button that sits on a card. (The shared secondary button is the
 * colour of a card, so on one it would vanish.)
 */
const ON_CARD = `inline-flex items-center justify-center gap-2 rounded-theme bg-surface-2 px-3 py-1.5 text-sm font-medium text-text transition-colors ${CALM} hover:bg-line disabled:cursor-not-allowed disabled:opacity-50`;

export function CardButton({ className = "", type = "button", ...rest }: ComponentProps<"button">) {
  return <button type={type} className={`${ON_CARD} ${className}`} {...rest} />;
}

export function CardLink({ className = "", ...rest }: ComponentProps<typeof Link>) {
  return <Link className={`${ON_CARD} ${className}`} {...rest} />;
}

/** One card of the stats page: a heading, a line about it, and its content. */
export function Section({
  id,
  title,
  lead,
  actions,
  children,
  className = "",
}: {
  /** Also the anchor the section list at the top jumps to. */
  id: string;
  title: string;
  lead?: string;
  /** Controls that belong to the whole section, shown beside the heading. */
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={`min-w-0 scroll-mt-24 ${className}`}>
      <Card className="h-full sm:p-6">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h2 id={`${id}-title`} className="text-lg font-semibold tracking-tight text-text">
              {title}
            </h2>
            {lead && <p className="mt-1 max-w-2xl text-sm text-sub">{lead}</p>}
          </div>
          {actions}
        </div>
        {children}
      </Card>
    </section>
  );
}

/** What a section shows before there is anything to show, with the way to change that. */
export function Empty({
  title = "Nothing here yet",
  children = "Take a test or a lesson and your numbers will appear here.",
  links = "both",
}: {
  title?: string;
  children?: ReactNode;
  links?: "both" | "test" | "learn" | "none";
}) {
  return (
    <EmptyState title={title}>
      <p>{children}</p>
      {links !== "none" && (
        <p className="mt-4 flex flex-wrap justify-center gap-3">
          {links !== "learn" && <CardLink href={LINKS.test}>Take a test</CardLink>}
          {links !== "test" && <CardLink href={LINKS.learn}>Start a lesson</CardLink>}
        </p>
      )}
    </EmptyState>
  );
}

/** A row of choices with a hairline around it, so it reads as one control on a card. */
export function ControlFrame({ children }: { children: ReactNode }) {
  return <div className="inline-flex rounded-theme ring-1 ring-line">{children}</div>;
}
