import { ExternalLink } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { PageHeader } from "@/ui";

/** The frame of a page of plain reading: a title, then a column narrow enough to read comfortably. */
export function ProsePage({ title, lead, children }: { title: string; lead?: string; children: ReactNode }) {
  return (
    <div className="pb-16">
      <PageHeader title={title} lead={lead} />
      <div className="max-w-2xl space-y-12">{children}</div>
    </div>
  );
}

/** One titled part of a reading page. */
export function ProseSection({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="scroll-mt-6 text-xl font-semibold tracking-tight text-text">
        {title}
      </h2>
      <div className="mt-3 space-y-4 leading-7 text-text">{children}</div>
    </section>
  );
}

/** A smaller heading inside a section. */
export function ProseHeading({ children }: { children: ReactNode }) {
  return <h3 className="pt-2 font-semibold text-text">{children}</h3>;
}

/** A bulleted list, or numbered steps with `ordered`. */
export function ProseList({ ordered = false, children }: { ordered?: boolean; children: ReactNode }) {
  return ordered ? (
    <ol className="list-decimal space-y-2 pl-6 marker:font-mono marker:text-sm marker:text-main">{children}</ol>
  ) : (
    <ul className="list-disc space-y-2 pl-5 marker:text-main">{children}</ul>
  );
}

/** A link in running text, to a page of this site. */
export function TextLink(props: ComponentProps<typeof Link>) {
  return <Link className="rounded-sm text-main underline underline-offset-4 hover:opacity-80" {...props} />;
}

/** A link to another site. It opens in a new tab, so that nobody loses their place here. */
export function OutLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      className="inline-flex items-center gap-1 rounded-sm text-main underline underline-offset-4 hover:opacity-80"
    >
      {children}
      <ExternalLink aria-hidden className="size-3.5" />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
