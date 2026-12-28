"use client";

import { useRef, useState, type ReactNode } from "react";
import type { VimTask } from "@/content/vim/types";
import { Button, ButtonLink } from "@/ui";
import type { VimDaily } from "../notes";
import { noteDaily, type VimNotes } from "../store";
import { Calendar } from "./Calendar";
import { useHeadingFocus } from "./Choices";
import { keysOfPar, keysText, keysUsed } from "./summary";
import { TaskView } from "./TaskView";
import { useRecorder } from "./useRecorder";

/** One edit for everybody on this day. The first finish is the one that is kept: a skip uses up nothing. */
export function DailyView({ day, late, task, notes, met, onLeave }: {
  day: string;
  /** A new day has begun meanwhile. */
  late: boolean;
  task: VimTask;
  notes: VimNotes;
  met: ReadonlySet<string>;
  /** The learner has left the box, with the edit done or not. */
  onLeave(): void;
}) {
  const recorder = useRecorder("daily", notes.skills, true, day);
  /** On the screen at once. What is stored counts, also when it came from another tab. */
  const [own, setOwn] = useState<VimDaily>({});
  const days = { ...own, ...notes.daily };
  const first = days[day];
  const [round, setRound] = useState(0);
  const [open, setOpen] = useState(first === undefined);
  /** This try is the first finish. Doing it again counts for the commands, and not as another round. */
  const counts = useRef(false);

  return (
    <div className="flex flex-col gap-10">
      {open ? (
        <TaskView
          key={round}
          mode="daily"
          task={task}
          hint="unaided"
          met={met}
          nextLabel={late ? "Go to the new edit" : "Done for today"}
          onTry={(t) => {
            counts.current = !first && t.reached && t.proved;
            if (!counts.current) return;
            const now = Date.now();
            const one = { keys: keysUsed(task, t.keys), helped: t.helped };
            setOwn({ [day]: { ...one, at: now } });
            recorder.keep(noteDaily(day, one, now));
          }}
          onDone={(o) => {
            if (counts.current) recorder.put(0, o);
          }}
          onNote={recorder.keep}
          onNext={() => {
            void recorder.finish();
            setOpen(false);
            onLeave();
            window.scrollTo?.({ top: 0 });
          }}
        />
      ) : (
        <section aria-label="Today" className="flex flex-col items-start gap-4">
          <Heading>{first ? `Done in ${keysText(first.keys)}${first.helped ? ", with help" : ""}.` : "You skipped it for now."}</Heading>
          <p className="max-w-2xl text-text">
            {first
              ? `${first.helped ? "You looked at the keys. Do it again without them. That helps you remember them." : first.keys <= keysOfPar(task) ? "That is as short as it gets." : `Our way takes ${keysText(keysOfPar(task))}.`} The next edit comes tomorrow.`
              : "You can still do it today, and your first finish counts. The next edit comes tomorrow."}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button
              onClick={() => {
                setRound((n) => n + 1);
                setOpen(true);
              }}
            >
              {first ? "Do it again" : "Do it now"}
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
