"use client";

import { ArrowLeft } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { VimTask } from "@/content/vim/types";
import { Button } from "@/ui";
import { VimKeys } from "../box";
import { noteBest, type VimNotes } from "../store";
import { TaskView } from "./TaskView";
import { keysOfPar, keysText, keysUsed, type Outcome } from "./summary";
import { useRecorder } from "./useRecorder";

type Bests = VimNotes["bests"];

/** Twelve harder edits. Each one may be played as often as the learner likes, and the best count stays. */
export function GolfView({ holes, notes, met }: { holes: readonly VimTask[]; notes: VimNotes; met: ReadonlySet<string> }) {
  const [at, setAt] = useState<number | null>(null);
  /** The hole before, to come back to. */
  const [left, setLeft] = useState<number | null>(null);
  const [visits, setVisits] = useState(0);

  const open = (hole: number | null) => {
    setLeft(at);
    setAt(hole);
    setVisits((n) => n + 1);
    window.scrollTo?.({ top: 0 });
  };

  if (at !== null) {
    return (
      <Hole
        key={visits}
        number={at + 1}
        task={holes[at]}
        best={notes.bests[holes[at].id!]?.keys ?? null}
        notes={notes}
        met={met}
        last={at === holes.length - 1}
        onAll={() => open(null)}
        onNext={() => open(at + 1 < holes.length ? at + 1 : null)}
      />
    );
  }
  return <Holes holes={holes} bests={notes.bests} left={left} onOpen={open} />;
}

function Holes({ holes, bests, left, onOpen }: { holes: readonly VimTask[]; bests: Bests; left: number | null; onOpen(hole: number): void }) {
  // The button that led back here is gone. The focus goes to the hole and not to its button, which an Enter that is still down would press.
  const back = useRef<HTMLLIElement>(null);
  useEffect(() => back.current?.focus(), []);
  const played = holes.filter((h) => bests[h.id!]).length;
  return (
    <section aria-label="Holes" className="flex flex-col gap-5">
      <p className="text-text">
        Reach each goal with as few keys as you can.{" "}
        <span className="text-sub">{played === 0 ? "Start with any one you like." : `You have done ${played} of ${holes.length}.`}</span>
      </p>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {holes.map((task, i) => {
          const best = bests[task.id!];
          const par = keysOfPar(task);
          return (
            <li key={task.id} ref={i === left ? back : undefined} tabIndex={i === left ? -1 : undefined} className="rounded-theme">
              <button
                type="button"
                onClick={() => onOpen(i)}
                className="flex h-full w-full flex-col gap-3 rounded-theme border border-line bg-surface p-4 text-left transition-colors hover:border-main motion-reduce:transition-none"
              >
                <span className="font-mono text-2xl tabular-nums text-main">
                  <span className="sr-only">Hole </span>
                  {i + 1}
                </span>
                <span className="line-clamp-3 flex-1 text-text">{task.say}</span>
                <span className="flex flex-wrap items-center justify-between gap-2 text-sm text-sub">
                  <span>{best ? `Your best: ${keysText(best.keys)}` : "Not done yet"}</span>
                  {best && best.keys <= par && <span className="text-success">{best.keys < par ? "Shorter than ours" : "As short as ours"}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Hole({ number, task, best: known, notes, met, last, onAll, onNext }: {
  number: number;
  task: VimTask;
  /** The best count so far, or null when the goal was never reached. */
  best: number | null;
  notes: VimNotes;
  met: ReadonlySet<string>;
  last: boolean;
  onAll(): void;
  onNext(): void;
}) {
  // One hole is one round: there is no end after which all twelve would count.
  const recorder = useRecorder("golf", notes.skills, true);
  const [best, setBest] = useState(known);
  const [news, setNews] = useState("");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const par = keysOfPar(task);

  const count = (keys: number, ms: number) => {
    recorder.keep(
      noteBest(task.id!, { keys, ms }, Date.now()).then(({ best: now, better }) => {
        setBest(now.keys);
        setNews(better ? (best === null ? `${keysText(keys)}. That is your first count here.` : `${keysText(keys)}. That is your new best!`) : `${keysText(keys)}. Your best stays at ${now.keys}.`);
      }),
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <Button variant="ghost" size="sm" onClick={onAll}>
            <ArrowLeft aria-hidden className="size-4" />
            All holes
          </Button>
          <p className="text-sm text-sub">
            Hole {number}
            {best !== null && (
              <>
                <span aria-hidden> · </span>
                <span className="text-text">Your best: {best}</span>
                <span aria-hidden> · </span>Our way: {par}
              </>
            )}
          </p>
        </div>
        {/* The line has its place from the start, so the text below stays where it is. */}
        <p role="status" className="mt-2 min-h-6 text-text sm:text-right">
          {news}
        </p>
      </div>
      <TaskView
        mode="golf"
        task={task}
        hint="unaided"
        met={met}
        nextLabel={last ? "All holes" : "Next hole"}
        onTry={(t) => {
          if (!t.reached) return;
          // With our answer on the screen it is only a best once it had been found alone.
          if (!t.helped || best !== null) count(keysUsed(task, t.keys), t.ms);
          else setNews("You had our keys on the screen, so this one does not count. Now try it alone.");
        }}
        onDone={(o) => {
          recorder.put(0, o);
          setOutcome(o);
        }}
        onNote={recorder.keep}
        onNext={onNext}
      />
      {best !== null && outcome === null && (
        <details className="max-w-3xl rounded-theme border border-line p-4">
          <summary className="cursor-pointer text-sub hover:text-text">Our answer</summary>
          <div className="mt-4 flex flex-col gap-3">
            <VimKeys keys={task.best} />
            {task.why && <p className="text-text">{task.why}</p>}
          </div>
        </details>
      )}
    </div>
  );
}
