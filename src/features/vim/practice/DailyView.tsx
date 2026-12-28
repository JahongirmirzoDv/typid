"use client";

import { useState, type ReactNode } from "react";
import type { VimTask } from "@/content/vim/types";
import { Button, ButtonLink } from "@/ui";
import { noteDaily, type VimNotes } from "../store";
import { Calendar } from "./Calendar";
import { useHeadingFocus } from "./Choices";
import { keysOfPar, keysText, keysUsed } from "./summary";
import { TaskView } from "./TaskView";
import { useRecorder } from "./useRecorder";

/** One edit for everybody on this day. Only the first try is kept. */
export function DailyView({ day, task, notes, met }: { day: string; task: VimTask; notes: VimNotes; met: ReadonlySet<string> }) {
  const recorder = useRecorder("daily", notes.skills, true);
  const [days, setDays] = useState(notes.daily);
  const [round, setRound] = useState(0);
  const [open, setOpen] = useState(() => notes.daily[day] === undefined);
  const first = days[day];

  return (
    <div className="flex flex-col gap-10">
      {open ? (
        <TaskView
          key={round}
          mode="daily"
          task={task}
          hint="unaided"
          met={met}
          nextLabel="Done for today"
          onTry={(t, _seen, isFirst) => {
            if (!isFirst || days[day]) return;
            const keys = keysUsed(task, t.keys);
            // On the screen at once; the store answers with the try of another tab, if there was one.
            setDays((d) => ({ ...d, [day]: { at: Date.now(), keys, reached: t.reached } }));
            recorder.keep(noteDaily(day, { keys, reached: t.reached }, Date.now()).then((one) => setDays((d) => ({ ...d, [day]: one }))));
          }}
          onDone={(o) => {
            // Practising it again counts for the commands, and not as another round.
            if (round === 0 && !notes.daily[day]) recorder.put(0, o);
          }}
          onNote={recorder.keep}
          onNext={() => {
            void recorder.finish();
            setOpen(false);
            window.scrollTo?.({ top: 0 });
          }}
        />
      ) : (
        <section aria-label="Today" className="flex flex-col items-start gap-4">
          <Heading>{first?.reached ? `Done in ${keysText(first.keys)}.` : "That was the edit of today."}</Heading>
          <p className="max-w-2xl text-text">
            {first?.reached
              ? first.keys <= keysOfPar(task)
                ? "That is as short as it gets. The next edit comes tomorrow."
                : `Our way takes ${keysText(keysOfPar(task))}. The next edit comes tomorrow.`
              : "You can still do it now. The next one comes tomorrow."}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button
              onClick={() => {
                setRound((n) => n + 1);
                setOpen(true);
              }}
            >
              Do it again
            </Button>
            <ButtonLink href="/vim/practice/">Something else</ButtonLink>
          </div>
        </section>
      )}
      <Calendar today={day} days={days} />
    </div>
  );
}

function Heading({ children }: { children: ReactNode }) {
  return (
    <h2 ref={useHeadingFocus()} tabIndex={-1} className="text-3xl font-semibold tracking-tight text-text outline-none">
      {children}
    </h2>
  );
}
