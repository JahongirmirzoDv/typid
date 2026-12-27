import { ArrowLeft, ArrowRight, Lightbulb } from "lucide-react";
import Link from "next/link";
import { GUIDES, guideNeighbours, sectionId, type Guide, type GuideBlock } from "@/content/guides";
import { ButtonLink, Card } from "@/ui";
import { Rich } from "./Rich";
import { StructuredData } from "./StructuredData";
import { guideArticleLd, guideBreadcrumbsLd } from "./jsonLd";
import { guidePath } from "./site";

function Block({ block }: { block: GuideBlock }) {
  if (block.type === "p") {
    return (
      <p>
        <Rich text={block.text} />
      </p>
    );
  }
  if (block.type === "tip") {
    return (
      <aside role="note" className="flex gap-3 rounded-theme bg-surface p-4">
        <Lightbulb aria-hidden className="mt-1 size-[1.125rem] shrink-0 text-main" />
        <p>
          <span className="sr-only">Tip: </span>
          <Rich text={block.text} />
        </p>
      </aside>
    );
  }
  const items = block.items.map((item, i) => (
    <li key={i} className="pl-1">
      <Rich text={item} />
    </li>
  ));
  return block.ordered ? (
    <ol className="list-decimal space-y-2 pl-6 marker:font-mono marker:text-sm marker:text-main">{items}</ol>
  ) : (
    <ul className="list-disc space-y-2 pl-5 marker:text-main">{items}</ul>
  );
}

/** A card that leads to the guide before or after this one. */
function Neighbour({ guide, direction }: { guide: Guide; direction: "previous" | "next" }) {
  const next = direction === "next";
  return (
    <Link
      href={guidePath(guide.slug)}
      rel={next ? "next" : "prev"}
      className={`group block rounded-theme bg-surface p-4 transition-colors hover:bg-surface-2 ${
        next ? "sm:col-start-2 sm:text-right" : ""
      }`}
    >
      <span className={`flex items-center gap-1.5 text-sm text-sub ${next ? "sm:justify-end" : ""}`}>
        {!next && <ArrowLeft aria-hidden className="size-4" />}
        {next ? "Next guide" : "Previous guide"}
        {next && <ArrowRight aria-hidden className="size-4" />}
      </span>
      <span className="mt-1 block font-medium text-text group-hover:text-main">{guide.title}</span>
    </Link>
  );
}

/** One guide: its text, a table of contents, a way to try it, and the guides either side. */
export function GuideArticle({ guide }: { guide: Guide }) {
  const { previous, next } = guideNeighbours(guide.slug);
  const position = GUIDES.findIndex((g) => g.slug === guide.slug) + 1;
  const sections = guide.sections.map((section) => ({ ...section, id: sectionId(section.heading) }));

  return (
    <div className="pb-16 pt-6">
      <StructuredData data={guideArticleLd(guide)} />
      <StructuredData data={guideBreadcrumbsLd(guide)} />
      <Link href="/guide/" className="inline-flex items-center gap-1.5 rounded-sm text-sm text-sub hover:text-text">
        <ArrowLeft aria-hidden className="size-4" />
        All guides
      </Link>

      {/* One column on a phone: title, contents, text. From `lg` the contents sit beside the text and stay in view. */}
      <article className="mt-6 lg:grid lg:grid-cols-[minmax(0,42rem)_14rem] lg:gap-x-16">
        <header className="lg:col-start-1 lg:row-start-1">
          <p className="font-mono text-sm tabular-nums text-sub">
            Guide {position} of {GUIDES.length} · {guide.minutes} min read
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-text sm:text-4xl">{guide.title}</h1>
          <p className="mt-3 text-lg leading-8 text-sub">{guide.summary}</p>
        </header>

        <div className="mt-8 lg:sticky lg:top-8 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-1 lg:self-start">
          <nav aria-label="On this page" className="border-l border-line pl-4">
            <p className="text-sm font-medium text-text">On this page</p>
            <ol className="mt-2 space-y-1.5 text-sm">
              {sections.map((section) => (
                <li key={section.id}>
                  <a href={`#${section.id}`} className="rounded-sm text-sub hover:text-text">
                    {section.heading}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          {/* Beside the text on a wide screen; the card under the text does this job on a narrow one. */}
          <div className="mt-6 hidden lg:block">
            <ButtonLink href={guide.tryIt.href} variant="primary">
              {guide.tryIt.label}
              <ArrowRight aria-hidden className="size-4" />
            </ButtonLink>
          </div>
        </div>

        <div className="lg:col-start-1 lg:row-start-2">
          {sections.map((section) => (
            <section key={section.id} aria-labelledby={section.id} className="mt-10">
              <h2 id={section.id} className="scroll-mt-6 text-xl font-semibold tracking-tight text-text">
                {section.heading}
              </h2>
              <div className="mt-3 space-y-4 leading-7 text-text">
                {section.blocks.map((block, i) => (
                  <Block key={i} block={block} />
                ))}
              </div>
            </section>
          ))}

          <Card className="mt-12 flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-text">Try it now</h2>
              <p className="mt-1 text-sub">Reading helps. Doing it is what teaches your fingers.</p>
            </div>
            <ButtonLink href={guide.tryIt.href} variant="primary" size="lg" className="shrink-0">
              {guide.tryIt.label}
              <ArrowRight aria-hidden className="size-4" />
            </ButtonLink>
          </Card>

          <nav aria-label="More guides" className="mt-4 grid gap-3 sm:grid-cols-2">
            {previous && <Neighbour guide={previous} direction="previous" />}
            {next && <Neighbour guide={next} direction="next" />}
          </nav>
        </div>
      </article>
    </div>
  );
}
