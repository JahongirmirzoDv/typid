"use client";

import { Copy, Eye, Send } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { STAR_ACCURACY } from "@/content/curriculum/types";
import { formatDate, plural } from "@/features/stats/format";
import { getValue, setValue } from "@/store/db";
import { Button, ButtonLink, Segmented, toast } from "@/ui";
import { NOTE_MAX, TITLE_MAX, UNITS_MAX, makeAssignment, minutesOf, type DraftProblem, type StarsAsked } from "./assignment";
import { FIELD, Problem } from "./parts";
import { TEACHER_KEY, addSaved, readSavedList, type SavedAssignment } from "./saved";
import { openShareSheet } from "./share";
import { UnitPicker } from "./UnitPicker";

/** What the form holds while it is being filled in. */
interface Form {
  title: string;
  note: string;
  /** What the date field gives: "YYYY-MM-DD", or empty. */
  due: string;
  stars: StarsAsked;
  units: ReadonlySet<string>;
}

const EMPTY: Form = { title: "", note: "", due: "", stars: 1, units: new Set() };

const STARS: readonly { value: StarsAsked; label: string }[] = [
  { value: 1, label: "Learned" },
  { value: 2, label: "2 stars" },
  { value: 3, label: "3 stars" },
];

const STARS_MEAN: Readonly<Record<StarsAsked, string>> = {
  1: `A lesson is learned when it is finished with at least ${STAR_ACCURACY.one}% accuracy. This is right for most classes.`,
  2: `Two stars need ${STAR_ACCURACY.two}% accuracy.`,
  3: `Three stars need ${STAR_ACCURACY.three}% accuracy. From the Fluency stage on they need a set speed too.`,
};

function problemText(problem: DraftProblem, picked: number): string {
  switch (problem) {
    case "title":
      return "Give the assignment a title.";
    case "due":
      return "That day is not complete or not in the calendar. Check the day, the month and all four digits of the year.";
    case "no-units":
      return "Pick at least one lesson.";
    case "too-many":
      return `Pick at most ${UNITS_MAX} lessons. You have ${picked}.`;
  }
}

/** The finished link, with the ways to pass it on. */
function LinkPanel({ made }: { made: SavedAssignment }) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const box = useRef<HTMLInputElement>(null);
  const page = `/assignment/#${made.code}`;
  // This panel only ever appears after a press of a button, so there is a window to ask.
  const link = `${window.location.origin}${page}`;
  const { title } = made.assignment;

  // The link is what was asked for: go to it, wherever on the page the button was.
  useEffect(() => heading.current?.focus(), [made.code]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast("Link copied. Paste it where your class will see it.", "success");
    } catch {
      box.current?.focus();
      box.current?.select();
      toast("The link is selected. Press Ctrl and C to copy it, or Cmd and C on a Mac.");
    }
  };
  const send = async () => {
    if (await openShareSheet({ title, text: `Your typing assignment: ${title}`, url: link })) return;
    toast("Sending did not work here. Copy the link instead.", "error");
  };

  return (
    <div className="rounded-theme border border-main p-5">
      <h3 ref={heading} tabIndex={-1} className="scroll-mt-24 font-semibold text-text">
        Your link is ready
      </h3>
      <p className="mt-1 max-w-2xl text-sm text-sub">
        Send it to your class the way you send any link. The whole assignment is inside it, so it is long: copy all of it.
      </p>
      <label htmlFor={id} className="mb-1.5 mt-4 block text-sm text-sub">
        Link to the assignment
      </label>
      <input ref={box} id={id} type="text" readOnly value={link} onFocus={(e) => e.target.select()} className={`${FIELD} font-mono text-sm`} />
      <div className="mt-4 flex flex-wrap gap-3">
        <Button variant="primary" onClick={() => void copy()}>
          <Copy aria-hidden size={16} />
          Copy the link
        </Button>
        {typeof navigator.share === "function" && (
          <Button onClick={() => void send()}>
            <Send aria-hidden size={16} />
            Send
          </Button>
        )}
        {/* A new tab: this page may hold a table of results, and that is not stored. */}
        <ButtonLink href={page} target="_blank" prefetch={false}>
          <Eye aria-hidden size={16} />
          See it as a pupil<span className="sr-only"> (opens a new tab)</span>
        </ButtonLink>
      </div>
    </div>
  );
}

/** The last assignments made in this browser. */
function LastAssignments({ saved, onOpen }: { saved: readonly SavedAssignment[]; onOpen(one: SavedAssignment): void }) {
  return (
    <div>
      <h3 className="font-semibold text-text">Your last assignments</h3>
      <p className="mt-1 max-w-2xl text-sm text-sub">
        Open one to copy its link again or to change it. A changed assignment gets a new link, so send that one to your class too.
      </p>
      <ul className="mt-3 divide-y divide-line rounded-theme border border-line">
        {saved.map((one) => (
          <li key={one.assignment.id} className="flex items-center gap-4 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="break-words font-medium text-text">{one.assignment.title}</p>
              <p className="text-sm text-sub">
                {plural(one.assignment.units.length, "lesson")}, made on {formatDate(one.at)}
              </p>
            </div>
            <Button size="sm" aria-label={`Open ${one.assignment.title}`} onClick={() => onOpen(one)}>
              Open
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The form that turns a title and some lessons into a link. `saved` holds the
 * last assignments made here; `onSaved` gives the list with a new one in it.
 */
export function MakeAssignment({ saved, onSaved }: { saved: readonly SavedAssignment[]; onSaved(list: SavedAssignment[]): void }) {
  const id = useId();
  const [form, setForm] = useState<Form>(EMPTY);
  const [problem, setProblem] = useState<DraftProblem | null>(null);
  /** The assignment in the form, while it is just as its link has it. */
  const [made, setMade] = useState<SavedAssignment | null>(null);
  /** Counts the assignments that were opened again, so that the day and the list of lessons start afresh for each. */
  const [opened, setOpened] = useState(0);
  const titleBox = useRef<HTMLInputElement>(null);
  const dueBox = useRef<HTMLInputElement>(null);

  /** A day that is half typed or in no calendar. The field shows it, but gives an empty value and reports no change. */
  const dayUnreadable = () => dueBox.current?.validity.badInput === true;

  const change = (patch: Partial<Form>) => {
    setForm({ ...form, ...patch });
    setProblem(null);
    setMade(null);
  };

  const show = (one: SavedAssignment) => {
    const { title, note, due, stars, units } = one.assignment;
    setForm({ title, note, due: due ?? "", stars, units: new Set(units) });
    setProblem(null);
    setMade(one);
  };

  /** Leaving the field is the first chance to see a day that cannot be read, or that one was emptied. */
  const leaveDay = () => {
    if (dayUnreadable()) {
      setProblem("due");
      setMade(null);
    } else if (problem === "due" && form.due === "") {
      setProblem(null);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const due = form.due === "" && !dayUnreadable() ? null : form.due;
    const result = makeAssignment({ ...form, due, units: [...form.units] });
    if (!result.ok) {
      setProblem(result.problem);
      if (result.problem === "title") titleBox.current?.focus();
      if (result.problem === "due") dueBox.current?.focus();
      return;
    }
    const at = Date.now();
    show({ code: result.code, at, assignment: result.assignment });
    try {
      const list = addSaved(await getValue(TEACHER_KEY), result.code, at);
      onSaved(readSavedList(list));
      await setValue(TEACHER_KEY, list, at);
    } catch {
      // The browser would not store it. The link works all the same.
    }
  };

  const count = form.units.size;
  return (
    <div className="flex flex-col gap-8">
      <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-6">
        <div className="grid max-w-3xl gap-6 sm:grid-cols-[1fr_auto]">
          <div>
            <label htmlFor={`${id}-title`} className="mb-1.5 block text-sm text-sub">
              Title
            </label>
            <input
              ref={titleBox}
              id={`${id}-title`}
              type="text"
              value={form.title}
              maxLength={TITLE_MAX}
              autoComplete="off"
              placeholder="Week 3: home row"
              aria-invalid={problem === "title"}
              onChange={(e) => change({ title: e.target.value })}
              className={FIELD}
            />
          </div>
          <div>
            <label htmlFor={`${id}-due`} className="mb-1.5 block text-sm text-sub">
              Finish by (you can leave this out)
            </label>
            <input
              key={opened}
              ref={dueBox}
              id={`${id}-due`}
              type="date"
              value={form.due}
              aria-invalid={problem === "due"}
              onChange={(e) => change({ due: e.target.value })}
              onBlur={leaveDay}
              className={FIELD}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor={`${id}-note`} className="mb-1.5 block text-sm text-sub">
              Note for your pupils (you can leave this out)
            </label>
            <textarea
              id={`${id}-note`}
              rows={2}
              value={form.note}
              maxLength={NOTE_MAX}
              placeholder="Ten minutes a day is enough. Keep your eyes on the screen."
              onChange={(e) => change({ note: e.target.value })}
              className={`${FIELD} block resize-y`}
            />
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-sm text-sub">When is a lesson done?</p>
          <Segmented<StarsAsked> label="When is a lesson done?" value={form.stars} options={STARS} onChange={(stars) => change({ stars })} />
          <p className="mt-2 max-w-2xl text-sm text-sub">{STARS_MEAN[form.stars]}</p>
        </div>

        <fieldset className="min-w-0">
          <legend className="mb-1.5 text-sm text-sub">Lessons: pick a whole stage, or open it and pick from it</legend>
          <UnitPicker key={opened} picked={form.units} onChange={(units) => change({ units })} />
        </fieldset>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Button type="submit" variant="primary" size="lg">
            Make the link
          </Button>
          <p role="status" className="text-text">
            {count === 0 ? "No lessons picked yet" : `${plural(count, "lesson")}, about ${plural(minutesOf([...form.units]), "minute")}`}
          </p>
          {problem && <Problem>{problemText(problem, count)}</Problem>}
        </div>
      </form>

      {made && <LinkPanel made={made} />}
      {saved.length > 0 && (
        <LastAssignments
          saved={saved}
          onOpen={(one) => {
            show(one);
            setOpened(opened + 1);
          }}
        />
      )}
    </div>
  );
}
