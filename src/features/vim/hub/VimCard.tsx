import { ArrowRight, SquareTerminal } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "@/ui";

/** The way from another page of the site to the Vim course. It stands at the end of the page, apart from what that page counts. */
export function VimCard({ title, href, action, children }: { title: string; href: string; action: string; children: ReactNode }) {
  return (
    <Card className="mb-16 grid grid-cols-[auto_1fr] gap-x-4 gap-y-4 sm:grid-cols-[auto_1fr_auto]">
      <SquareTerminal aria-hidden size={22} className="mt-1 text-main" />
      <div className="min-w-0">
        <h2 className="text-lg font-semibold tracking-tight text-text">{title}</h2>
        <p className="mt-1 max-w-2xl text-sub">{children}</p>
      </div>
      <Link
        href={href}
        className="col-start-2 inline-flex items-center gap-2 self-center justify-self-start rounded-theme bg-bg px-4 py-2 text-sm font-medium text-text hover:text-main sm:col-start-3"
      >
        {action}
        <ArrowRight aria-hidden className="size-4" />
      </Link>
    </Card>
  );
}

/** Under the map of the typing course. */
export function VimCourseCard() {
  return (
    <VimCard title="Another course: Vim" href="/vim/" action="See the Vim course">
      Change text with the keyboard alone. It starts from zero, and it is easier when you can type the letters without
      looking.
    </VimCard>
  );
}

/** Under the ways to practise typing. */
export function VimPracticeCard() {
  return (
    <VimCard title="Practise Vim" href="/vim/practice/" action="Open Vim practice">
      Short rounds with Vim&apos;s commands, real jobs, and one edit a day. New to Vim?{" "}
      <Link href="/vim/" className="text-text underline underline-offset-4 hover:text-main">
        Start with the course
      </Link>
      .
    </VimCard>
  );
}
