"use client";

import { FileSpreadsheet } from "lucide-react";
import { useId } from "react";
import { unitMeta } from "@/content/curriculum";
import { formatDateTime, percent, plural } from "@/features/stats/format";
import { Button, toast } from "@/ui";
import { StarRow, notHere } from "./parts";
import type { LessonResult } from "./results";
import { saveFile } from "./share";
import { groupToCsv, lessonCount, tableFileName, type FileGroup } from "./table";

/** "Ada", "Ada and Sam", "Ada, Kim and Sam". */
const NAMES = new Intl.ListFormat("en-GB", { type: "conjunction" });

function LessonCell({ lesson }: { lesson: LessonResult | null }) {
  if (!lesson || (lesson.stars === 0 && lesson.accuracy === null)) {
    return (
      <span className="text-sub">
        <span aria-hidden>–</span>
        <span className="sr-only">Not done</span>
      </span>
    );
  }
  return (
    <span className="flex flex-col gap-0.5">
      <StarRow stars={lesson.stars} />
      <span className="sr-only">{plural(lesson.stars, "star")}</span>
      {lesson.accuracy !== null && (
        <span className={`font-mono text-xs tabular-nums ${lesson.learned ? "text-text" : "text-sub"}`}>{percent(lesson.accuracy)}</span>
      )}
    </span>
  );
}

/** One assignment's results: a row for each pupil and a column for each lesson. */
export function ResultsTable({ group }: { group: FileGroup }) {
  const id = useId();
  const { rows, units, unknown, stars, replaced } = group;

  const save = () => {
    const name = tableFileName(group.title);
    saveFile(new File([groupToCsv(group)], name, { type: "text/csv;charset=utf-8" }));
    toast(`Saved as ${name}. Look in your downloads.`, "success");
  };

  return (
    <section aria-labelledby={id} className="min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h3 id={id} className="break-words text-base font-semibold text-text">
            {group.title}
          </h3>
          <p className="mt-1 text-sm text-text">
            Finished: {group.finished} of {plural(rows.length, "pupil")}.{" "}
            <span className="text-sub">
              {stars === 1 ? "A lesson is done when it is learned." : `A lesson is done with ${stars} stars${stars === 2 ? " or more" : ""}.`}
            </span>
          </p>
        </div>
        <Button onClick={save}>
          <FileSpreadsheet aria-hidden size={16} />
          Save as a spreadsheet
        </Button>
      </div>
      {unknown > 0 && (
        <p className="mt-2 max-w-2xl text-sm text-text">
          {notHere(unknown)}, so {unknown === 1 ? "it has" : "they have"} no column. Load this page again to get the newest version,
          then open the files again.
        </p>
      )}
      {group.sameTitle && (
        <p className="mt-2 text-sm text-sub">Another assignment here has the same title. The files in this table came from a different link.</p>
      )}
      {replaced.length > 0 && (
        <p className="mt-2 max-w-2xl break-words text-sm text-text">
          There is more than one file from {NAMES.format(replaced)}. Only the newest one counts. If two pupils share a name, ask
          one of them to hand in again with another name.
        </p>
      )}

      {/* The table is wider than most screens: it scrolls in its own box, and the names stay in place. */}
      <div role="region" aria-label={`Results of ${group.title}`} tabIndex={0} className="relative mt-4 overflow-x-auto rounded">
        <table className="w-full border-separate border-spacing-0 text-left text-sm">
          <thead>
            <tr className="align-bottom text-sub">
              <th scope="col" className="sticky left-0 z-10 border-r border-line bg-bg py-2 pr-3 font-normal">
                Name
              </th>
              <th scope="col" className="whitespace-nowrap py-2 pl-3 pr-4 font-normal">
                Done
              </th>
              {units.map((unit) => (
                <th key={unit} scope="col" className="min-w-24 max-w-36 py-2 pr-4 font-normal">
                  <span className="font-mono tabular-nums">{unitMeta(unit)?.number}</span> {unitMeta(unit)?.title}
                </th>
              ))}
              <th scope="col" className="py-2 pr-4 text-right font-normal">
                Minutes
              </th>
              <th scope="col" className="whitespace-nowrap py-2 font-normal">
                Handed in
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.name} className="align-top">
                <th
                  scope="row"
                  className="sticky left-0 z-10 min-w-24 max-w-36 break-words border-r border-t border-line bg-bg py-2 pr-3 font-medium text-text sm:max-w-56"
                >
                  {row.name}
                </th>
                <td className="whitespace-nowrap border-t border-line py-2 pl-3 pr-4 font-mono tabular-nums text-text">
                  {row.done} of {lessonCount(group)}
                </td>
                {row.lessons.map((lesson, i) => (
                  <td key={units[i]} className="border-t border-line py-2 pr-4">
                    <LessonCell lesson={lesson} />
                  </td>
                ))}
                <td className="border-t border-line py-2 pr-4 text-right font-mono tabular-nums text-text">{Math.round(row.minutes)}</td>
                <td className="whitespace-nowrap border-t border-line py-2 font-mono tabular-nums text-sub">{formatDateTime(row.madeAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
