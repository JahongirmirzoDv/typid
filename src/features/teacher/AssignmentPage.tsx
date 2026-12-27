"use client";

import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { unitMeta } from "@/content/curriculum";
import { unitFromAssignmentHref } from "@/features/learn/UnitResult";
import { formatDayLong, percent, plural } from "@/features/stats/format";
import { getValue, setValue } from "@/store/db";
import { useProgress } from "@/store/progress";
import { Button, ButtonLink, Card, EmptyState, PageHeader, ProgressBar } from "@/ui";
import { readAssignment, type Assignment, type StarsAsked } from "./assignment";
import { HandIn } from "./HandIn";
import { StarRow, notHere } from "./parts";
import { isDone, lessonState, type LessonState } from "./results";
import { PUPIL_KEY, readSaved } from "./saved";

type Broken = "newer" | "damaged" | "no-units";

type View =
  /** The address and the storage have not been read yet. */
  | { kind: "loading" }
  | { kind: "none" }
  /** `last` is the assignment that was opened before, if there is one. */
  | { kind: "broken"; reason: Broken; last: Assignment | null }
  /** `pressed` is true when a button on this page opened it, and not an address. */
  | { kind: "open"; assignment: Assignment; pressed: boolean };

const BROKEN: Readonly<Record<Broken, { title: string; text: string }>> = {
  damaged: {
    title: "This link is not complete",
    text: "A part of it is missing or was changed. Copy the whole link again, or ask your teacher to send it again.",
  },
  newer: {
    title: "This link was made by a newer version of Typid",
    text: "Load this page again to get the newest version, then open the link once more.",
  },
  "no-units": {
    title: "The lessons of this assignment are not here",
    text: "Load this page again to get the newest version of Typid. If that does not help, tell your teacher.",
  },
};

/** The code in the address; empty when there is none, or when it only names a place on this page ("#main"). */
function codeInAddress(): string {
  const code = window.location.hash.slice(1);
  return code !== "" && document.getElementById(code) ? "" : code;
}

/** Reads what to show: the assignment in the address, or else the one opened last. */
async function findView(): Promise<View> {
  const code = codeInAddress();
  const read = readAssignment(code);
  if (read.ok) {
    const at = Date.now();
    // Without storage the page still works; it just cannot be found again without the link.
    await setValue(PUPIL_KEY, { code, at }, at).catch(() => undefined);
    return { kind: "open", assignment: read.assignment, pressed: false };
  }
  const last = readSaved(await getValue(PUPIL_KEY).catch(() => undefined))?.assignment ?? null;
  if (read.reason !== "empty") return { kind: "broken", reason: read.reason, last };
  return last ? { kind: "open", assignment: last, pressed: false } : { kind: "none" };
}

/** What a lesson's row says after its stars. */
function stateText(lesson: LessonState, tried: boolean, asked: StarsAsked): string {
  if (!tried) return "Not started";
  if (!lesson.learned) return "Not learned yet";
  const more = asked - lesson.stars;
  return more > 0 ? `Learned, ${more} more ${more === 1 ? "star" : "stars"} to go` : "Learned";
}

function LessonRow({ lesson, tried, asked }: { lesson: LessonState; tried: boolean; asked: StarsAsked }) {
  const unit = unitMeta(lesson.id);
  const done = isDone(lesson, asked);
  return (
    <li>
      <Link
        href={unitFromAssignmentHref(lesson.id)}
        prefetch={false}
        className="flex items-center gap-4 rounded-theme bg-surface px-4 py-3 transition-colors hover:bg-surface-2"
      >
        <span
          aria-hidden
          className={`grid size-8 shrink-0 place-items-center rounded-full font-mono text-sm ${done ? "bg-main text-on-main" : "border border-line text-sub"}`}
        >
          {done ? <Check className="size-4" /> : unit?.number}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-text">
            {unit?.title}
            {done && <span className="sr-only"> (done)</span>}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-sub">
            <StarRow stars={lesson.stars} />
            <span className="sr-only">{lesson.stars} of 3 stars</span>
            <span>{stateText(lesson, tried, asked)}</span>
            {tried && lesson.accuracy !== null && <span>best accuracy {percent(lesson.accuracy)}</span>}
          </span>
        </span>
        <span className="shrink-0 font-mono text-xs tabular-nums text-sub">{unit?.minutes} min</span>
      </Link>
    </li>
  );
}

/** An assignment with the pupil's own progress in it. */
function OpenAssignment({ assignment, pressed }: { assignment: Assignment; pressed: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const units = useProgress((s) => s.units);
  const { title, note, due, stars, unknown } = assignment;
  const lessons = assignment.units.map((id) => lessonState(id, units[id]));
  const done = lessons.filter((l) => isDone(l, stars)).length;
  const next = lessons.find((l) => !isDone(l, stars));
  const started = assignment.units.some((id) => units[id] !== undefined);

  // The button that opened this is gone, so whoever pressed it goes on from the title.
  useEffect(() => {
    if (pressed) heading.current?.focus();
  }, [pressed]);

  return (
    <div className="flex flex-col gap-10 pb-16">
      <Card className="flex flex-col gap-6 p-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 flex-1">
          <h2 ref={heading} tabIndex={-1} className="scroll-mt-24 break-words text-xl font-semibold tracking-tight text-text">
            {title}
          </h2>
          {note !== "" && <p className="mt-2 max-w-2xl break-words text-text">{note}</p>}
          {due !== null && <p className="mt-2 text-sub">Finish by {formatDayLong(due)}</p>}
          {stars > 1 && (
            <p className="mt-2 text-sub">
              A lesson is done when you have {stars} stars in it.
            </p>
          )}
          <div className="mt-5 max-w-md">
            <ProgressBar value={done / lessons.length} label="Lessons done" />
            <p className="mt-2 text-sm text-sub">
              {done} of {plural(lessons.length, "lesson")} done
            </p>
          </div>
        </div>
        {next && (
          <ButtonLink href={unitFromAssignmentHref(next.id)} variant="primary" size="lg" className="shrink-0">
            {started ? "Go on with" : "Start with"} {unitMeta(next.id)?.title}
            <ArrowRight aria-hidden className="size-4" />
          </ButtonLink>
        )}
      </Card>
      {!next && <p className="text-lg text-text">You have done every lesson. Now hand in your results.</p>}

      <section aria-labelledby="assignment-lessons">
        <h3 id="assignment-lessons" className="mb-3 text-lg font-semibold text-text">
          Lessons
        </h3>
        <ol aria-label="Lessons" className="flex flex-col gap-2">
          {lessons.map((lesson) => (
            <LessonRow key={lesson.id} lesson={lesson} tried={units[lesson.id] !== undefined} asked={stars} />
          ))}
        </ol>
        {unknown > 0 && (
          <p className="mt-3 text-sm text-sub">
            {notHere(unknown)}. Load this page again to get the newest version.
          </p>
        )}
      </section>

      <section aria-labelledby="assignment-hand-in">
        <h3 id="assignment-hand-in" className="mb-3 text-lg font-semibold text-text">
          Hand in your results
        </h3>
        <HandIn assignment={assignment} />
      </section>
    </div>
  );
}

/**
 * The pupil's page. The assignment is in the part of the address after "#",
 * which a browser never sends to the site, so it is read here once the page
 * is running. Without one, the page shows the assignment that was opened last.
 */
export function AssignmentPage() {
  const stored = useProgress((s) => s.hydrated);
  const [view, setView] = useState<View>({ kind: "loading" });

  useEffect(() => {
    let live = true;
    const look = () =>
      void findView().then((found) => {
        if (live) setView(found);
      });
    look();
    // Another link was put in the address of this page.
    const onHashChange = () => {
      if (codeInAddress() !== "") look();
    };
    window.addEventListener("hashchange", onHashChange);
    return () => {
      live = false;
      window.removeEventListener("hashchange", onHashChange);
    };
  }, []);

  const openLast = (assignment: Assignment) => {
    // The damaged link goes from the address, so loading the page again does not bring it back.
    window.history.replaceState(window.history.state, "", window.location.pathname);
    setView({ kind: "open", assignment, pressed: true });
  };

  return (
    <>
      <PageHeader title="Your assignment" />
      {stored && view.kind === "open" && <OpenAssignment key={view.assignment.id} assignment={view.assignment} pressed={view.pressed} />}
      {view.kind === "none" && (
        <EmptyState title="No assignment yet">
          <p>Open the link your teacher gave you. This page then shows your lessons, and remembers them.</p>
          <p className="mt-4">
            <ButtonLink href="/learn/">Go to the course</ButtonLink>
          </p>
        </EmptyState>
      )}
      {view.kind === "broken" && (
        <EmptyState title={BROKEN[view.reason].title}>
          <p>{BROKEN[view.reason].text}</p>
          {view.last && (
            <p className="mt-4">
              <Button className="max-w-full" onClick={() => view.last && openLast(view.last)}>
                <span className="min-w-0 break-words">Open {view.last.title} again</span>
              </Button>
            </p>
          )}
        </EmptyState>
      )}
    </>
  );
}
