"use client";

import { useEffect, useMemo, useState } from "react";
import { getValue } from "@/store/db";
import { PageHeader } from "@/ui";
import { CollectResults } from "./CollectResults";
import { MakeAssignment } from "./MakeAssignment";
import { TEACHER_KEY, readSavedList, type SavedAssignment } from "./saved";

const SECTIONS = [
  { id: "make", label: "Make an assignment" },
  { id: "collect", label: "Collect the results" },
] as const;

/**
 * Teacher mode: pick lessons and share one link, then open the files the
 * pupils hand in. The assignment is in the link and the files are read in the
 * browser, so there are no accounts and nothing is sent to the site.
 */
export function TeacherPage() {
  const [saved, setSaved] = useState<SavedAssignment[]>([]);

  useEffect(() => {
    let live = true;
    getValue(TEACHER_KEY)
      .then((value) => {
        if (live) setSaved(readSavedList(value));
      })
      // Without storage there are no earlier assignments to show.
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  const known = useMemo(() => saved.map((one) => one.assignment), [saved]);

  return (
    <div className="pb-16">
      <PageHeader
        title="For teachers"
        lead="Pick lessons for your class and send one link. Your pupils do the lessons and hand in a small file each. Open the files here to see how everyone is doing. Nobody needs an account."
      />
      <nav aria-label="Sections of this page" className="mb-8">
        <ul className="flex flex-wrap gap-2">
          {SECTIONS.map(({ id, label }) => (
            <li key={id}>
              <a href={`#${id}`} className="block rounded-full bg-surface px-3 py-1 text-sm text-sub hover:text-text">
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <section id="make" aria-labelledby="make-title" className="scroll-mt-24">
        <h2 id="make-title" className="text-lg font-semibold tracking-tight text-text">
          Make an assignment
        </h2>
        <p className="mb-4 mt-1 max-w-2xl text-sub">
          Do pupils share a computer? On the assignment page the next pupil presses I am someone else: the progress of the one before
          goes into a file, and the next one starts clean.
        </p>
        <MakeAssignment saved={saved} onSaved={setSaved} />
      </section>

      <section id="collect" aria-labelledby="collect-title" className="mt-14 scroll-mt-24">
        <h2 id="collect-title" className="text-lg font-semibold tracking-tight text-text">
          Collect the results
        </h2>
        <p className="mb-4 mt-1 max-w-2xl text-sub">
          Ask your pupils to press Save my results on their assignment page and to give you the file, the way your class always
          hands in work. Then open all the files here.
        </p>
        <CollectResults known={known} />
      </section>
    </div>
  );
}
