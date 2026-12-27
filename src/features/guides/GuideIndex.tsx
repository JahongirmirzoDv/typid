import Link from "next/link";
import { GUIDES } from "@/content/guides";
import { PageHeader } from "@/ui";
import { StructuredData } from "./StructuredData";
import { guideIndexBreadcrumbsLd, guideListLd } from "./jsonLd";
import { guidePath } from "./site";

/** The list of every guide, in reading order. */
export function GuideIndex() {
  return (
    <div className="pb-16">
      <StructuredData data={guideIndexBreadcrumbsLd()} />
      <StructuredData data={guideListLd()} />
      <PageHeader
        title="Guides"
        lead={`${GUIDES.length} short guides on how to learn to type and how to practise. Each one takes two or three minutes to read.`}
      />
      <ol className="grid gap-3 md:grid-cols-2">
        {GUIDES.map((guide, i) => (
          <li key={guide.slug}>
            <Link
              href={guidePath(guide.slug)}
              className="group flex h-full gap-4 rounded-theme bg-surface p-5 transition-colors hover:bg-surface-2"
            >
              <span aria-hidden className="pt-0.5 font-mono text-sm tabular-nums text-sub">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="min-w-0">
                <span className="block font-medium text-text group-hover:text-main">{guide.title}</span>
                <span className="mt-1 block text-sm leading-6 text-sub">{guide.summary}</span>
                <span className="mt-3 block font-mono text-xs tabular-nums text-sub">{guide.minutes} min read</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
