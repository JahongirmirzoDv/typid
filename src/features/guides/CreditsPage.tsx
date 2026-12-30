import { CREDITS } from "@/content/credits";
import { PageHeader } from "@/ui";
import { OutLink, TextLink } from "./Prose";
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

        From `lg` up the table fits the box, and the line above about swiping is hidden. That holds while the
        narrowest each column can be adds up to less than the box at `lg` (60rem, or 59rem beside a scroll bar):
        7 + 10.5 + 9 + 8.5 + 14 = 49rem, and about 10rem for the longest site name in the Link column. So every
        cell but the site name wraps, and a licence that carries its web address may break inside the address.
      */}
      <div
        role="region"
        aria-label="Table of credits"
        tabIndex={0}
        className="relative mt-3 overflow-x-auto rounded-theme bg-surface lg:mt-10"
      >
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">Sources used by Typid, their authors, licences and what was changed</caption>
          <thead>
            <tr className="border-b border-line text-sub">
              {COLUMNS.map((name) => (
                <th key={name} scope="col" className="px-3 py-3 font-medium">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((credit) => (
              <tr key={`${credit.what}:${credit.title}`} className="border-b border-line/60 align-top last:border-b-0">
                <td className="min-w-[7rem] px-3 py-3 text-sub">{credit.what}</td>
                <th scope="row" className="min-w-[10.5rem] max-w-[18rem] px-3 py-3 font-medium text-text">
                  {credit.title}
                </th>
                <td className="min-w-[9rem] max-w-[14rem] px-3 py-3 text-text">{credit.by}</td>
                <td className="min-w-[8.5rem] max-w-[14rem] px-3 py-3 text-text wrap-anywhere">{credit.licence}</td>
                <td className="whitespace-nowrap px-3 py-3">
                  <OutLink href={credit.url}>{hostName(credit.url)}</OutLink>
                </td>
                <td className="min-w-[14rem] px-3 py-3 text-sub">{credit.changes ?? "None"}</td>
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
      <p className="mt-3 max-w-2xl text-sm leading-6 text-sub">
        The licences of the software, the icons and the typefaces ask that their full text goes with every copy. Here
        they are,{" "}
        {/* A plain file, not a page: next/link would ask for page data that is not there. */}
        <a href="/third-party-licences.txt" className="rounded-sm text-main underline underline-offset-4 hover:opacity-80">
          in one file
        </a>
        .
      </p>
    </div>
  );
}
