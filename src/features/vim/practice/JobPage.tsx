"use client";

import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { jobs } from "@/content/vim/jobs";
import type { VimJob } from "@/content/vim/types";
import { JobRun } from "../learn/jobRun";
import { JobView } from "../learn/JobView";
import { readJobPlace } from "../place";
import type { VimNotes } from "../store";
import { keysText } from "./summary";
import { useRecorder } from "./useRecorder";

/** The longer texts, and the one that is open. Each time through a job is one round. */
export function JobPage({ notes, met }: { notes: VimNotes; met: ReadonlySet<string> }) {
  const [open, setOpen] = useState<VimJob | null>(null);
  /** The job before, to come back to. */
  const [left, setLeft] = useState<VimJob | null>(null);
  const choose = (job: VimJob | null) => {
    setLeft(open);
    setOpen(job);
    window.scrollTo?.({ top: 0 });
  };
  if (open) return <Job key={open.id} job={open} notes={notes} met={met} onBack={() => choose(null)} />;
  return <Jobs notes={notes} left={left} onOpen={choose} />;
}

function Jobs({ notes, left, onOpen }: { notes: VimNotes; left: VimJob | null; onOpen(job: VimJob): void }) {
  // The button that led back here is gone. The focus goes to the job and not to its button, which an Enter that is still down would press.
  const back = useRef<HTMLLIElement>(null);
  useEffect(() => back.current?.focus({ preventScroll: true }), []);
  /** Of the jobs that were left before their end: the notes that are still to do. */
  const [open] = useState(() =>
    jobs.map((job) => {
      const place = readJobPlace(job.id, job.notes.length);
      return place && new JobRun(job, place).ticked.filter((is) => !is).length;
    }),
  );
  return (
    <section aria-label="Jobs" className="flex flex-col gap-5">
      <p className="text-text">Pick a text. You get a list of things to change in it, in any order you like.</p>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {jobs.map((job, i) => {
          const best = notes.bests[job.id];
          return (
            <li key={job.id} ref={job === left ? back : undefined} tabIndex={job === left ? -1 : undefined} className="rounded-theme">
              <button
                type="button"
                onClick={() => onOpen(job)}
                className="flex h-full w-full flex-col gap-2 rounded-theme border border-line bg-surface p-5 text-left transition-colors hover:border-main motion-reduce:transition-none"
              >
                <span className="text-lg font-medium text-text">{job.title}</span>
                <span className="text-sm text-sub">
                  {job.notes.length} things to change{job.language === "text" ? "" : `, in ${NAMES[job.language] ?? job.language}`}
                </span>
                <span className="flex min-h-5 items-center gap-1.5 text-sm text-sub">
                  {open[i] !== null ? (
                    <span className="text-main">
                      Go on: {open[i]} of {job.notes.length} to go
                    </span>
                  ) : (
                    best && (
                      <>
                        <Check aria-hidden className={`size-4 ${best.helped ? "" : "text-success"}`} />
                        {best.helped ? "Done, with help" : `Done. Your best: ${keysText(best.keys)}`}
                      </>
                    )
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const NAMES: Readonly<Record<string, string>> = { javascript: "JavaScript", python: "Python", html: "HTML", css: "CSS" };

function Job({ job, notes, met, onBack }: { job: VimJob; notes: VimNotes; met: ReadonlySet<string>; onBack(): void }) {
  const recorder = useRecorder("job", notes.skills);
  return (
    <JobView
      job={job}
      met={met}
      nextLabel="All jobs"
      onNote={(n, { finished, right, ms }) => {
        // Doing the job again is for the best count, which the view keeps.
        if (recorder.has(n)) return;
        recorder.put(n, { kind: "task", finished, right, ms, skills: job.notes[n].skills, keys: null, par: null, rating: null, helped: !right });
        if (n === job.notes.length - 1) void recorder.finish();
      }}
      onNext={onBack}
    />
  );
}
