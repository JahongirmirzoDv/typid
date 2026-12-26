import { ExternalLink } from "lucide-react";
import { CREDITS } from "@/content/credits";
import { PageHeader } from "@/ui";
import { TextLink } from "./Prose";
import { hostName } from "./site";
import { SOFTWARE_CREDITS } from "./software";

const COLUMNS = ["What", "Title", "By", "Licence", "Link", "Changes"];

/** The rows of the table: where the content came from, then the icons and the software the site runs on. */
const ROWS = [...CREDITS, ...SOFTWARE_CREDITS];

/** The third-party sources the site uses, as a table. */
export function CreditsPage() {
  return (
    <div className="pb-16">
      <PageHeader
        title="Credits"
        lead="Typid is built on a few openly licensed sources. This page lists them, with each licence and what was changed."
      />

      <div className="max-w-2xl space-y-4 leading-7 text-text">
        <p>
          All the lesson text, guides, code snippets, themes and drawings are original. They were written and drawn for
          Typid.
        </p>
        <p>
          The word lists, the book passages, the typefaces, the icons and the software the site runs on come from
          other people&apos;s work. Thank you to everyone who shares their work freely.
        </p>
      </div>

      <p className="mt-10 text-sm text-sub lg:hidden">Swipe sideways to see the whole table.</p>

      {/*
        Six columns do not fit a phone: the table scrolls sideways inside this box, which the keyboard can reach.
        `relative` keeps the hidden screen-reader text inside the box, so it cannot widen the page.
      */}
      <div
        role="region"
        aria-label="Table of credits"
        tabIndex={0}
        className="relative mt-3 overflow-x-auto rounded-theme bg-surface lg:mt-10"
      >
        <table className="w-full min-w-[60rem] border-collapse text-left text-sm">
          <caption className="sr-only">Sources used by Typid, their authors, licences and what was changed</caption>
          <thead>
            <tr className="border-b border-line text-sub">
              {COLUMNS.map((name) => (
                <th key={name} scope="col" className="px-4 py-3 font-medium">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((credit) => (
              <tr key={`${credit.what}:${credit.title}`} className="border-b border-line/60 align-top last:border-b-0">
                <td className="min-w-[8rem] px-4 py-3 text-sub">{credit.what}</td>
                <th scope="row" className="min-w-[12rem] max-w-[18rem] px-4 py-3 font-medium text-text">
                  {credit.title}
                </th>
                <td className="min-w-[10rem] max-w-[14rem] px-4 py-3 text-text">{credit.by}</td>
                <td className="whitespace-nowrap px-4 py-3 text-text">{credit.licence}</td>
                <td className="whitespace-nowrap px-4 py-3">
                  <a
                    href={credit.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center gap-1 rounded-sm text-main underline underline-offset-4 hover:opacity-80"
                  >
                    {hostName(credit.url)}
                    <ExternalLink aria-hidden className="size-3.5" />
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </td>
                <td className="min-w-[16rem] px-4 py-3 text-sub">{credit.changes ?? "None"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-6 max-w-2xl text-sm leading-6 text-sub">
        The key sounds are made in your browser and the spoken instructions use your browser&apos;s own voice, so
        neither needs a credit. Typid loads nothing from the sites above. See the{" "}
        <TextLink href="/privacy/">privacy page</TextLink>.
      </p>
    </div>
  );
}
