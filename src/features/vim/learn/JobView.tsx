"use client";

import { Check, Lightbulb, RotateCcw } from "lucide-react";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { vimHabit } from "@/content/vim/habits";
import { skillsUsed } from "@/content/vim/match";
import type { VimJob } from "@/content/vim/types";
import { advise, findHabits } from "@/engine/vim/coach";
import { parseKeys } from "@/engine/vim/keys";
import type { VimKey } from "@/engine/vim/types";
import { Button, Kbd } from "@/ui";
import { VimKeys, VimStill } from "../box";
import { Ticked } from "../Ticked";
import { BackToText } from "../box/BackToText";
import { Screen, type ScreenHandle } from "../box/Screen";
import { TouchKeys } from "../box/TouchKeys";
import { CAME_BACK, isTyping, metModes, restOfKeys, unmetNote, vimNote, Voice, type Note } from "../box/words";
import { forgetJobPlace, keepJobPlace, readJobPlace, type JobPlace } from "../place";
import { useDoneKeys } from "../practice/useDoneKeys";
import type { VimDone } from "../scoring";
import { noteBest, noteHabit, noteTry } from "../store";
import type { VimTry } from "../types";
import { useInSight } from "./inSight";
import { JobRun, costOf, dearest, taskOfNote, wayTo, type Dear, type JobPart } from "./jobRun";

/** Lines on the screen of the engine: the window shows no more than that. */
const MOST_ROWS = 20;
const NOT_YET = "Do the notes above this one first. Then our keys fit here.";

interface End {
  list: readonly Dear[];
  keys: number;
  par: number;
  /** Notes whose keys were looked at. */
  helped: number;
  /** One slow way that showed in the dearest notes, and what to do instead. */
  habit: { id: string; say: string } | null;
  /** The text at the end, where it is not quite the one that was meant. */
  other: string | null;
}

export interface JobViewProps {
  job: VimJob;
  met: ReadonlySet<string>;
  nextLabel: string;
  /**
   * How many of its notes are done for the page it stands on. The job goes on where it was left when it remembers as
   * many, and else begins with the first. Left out: it always goes on.
   */
  from?: number;
  /** Note `n` in the order they were done, from 0. After the last one, all of the job is done. */
  onNote(n: number, entry: VimDone): void;
  onNext(): void;
}

/** A longer text and a list of things to change in it, in any order. The notes tick themselves. */
export function JobView({ job, met, nextLabel, from, onNote, onNext }: JobViewProps) {
  const [left] = useState(() => {
    const place = readJobPlace(job.id, job.notes.length);
    return place && (from === undefined || new JobRun(job, place).count === from) ? place : null;
  });
  const root = useRef<HTMLElement>(null);
  const side = useRef<HTMLDivElement>(null);
  const screen = useRef<ScreenHandle>(null);
  const run = useRef<JobRun | null>(null);
  /** When the text appeared, and when the last note was ticked. */
  const since = useRef({ start: 0, tick: 0 });
  const voice = useRef(new Voice());
  /** Notes whose keys were shown, and how many notes were told to the player. */
  const helped = useRef(new Set<number>());
  const told = useRef(0);
  const habitsNoted = useRef(new Set<string>());
  /** What the notes say about commands is stored for the first round through the job only. */
  const rounds = useRef(0);

  const [ticked, setTicked] = useState<readonly boolean[]>(() => new JobRun(job, left).ticked);
  /** The keys that were asked for, by note. Null: ours do not fit here. */
  const [ways, setWays] = useState<Readonly<Record<number, string | null>>>({});
  const [end, setEnd] = useState<End | null>(null);
  const [focused, setFocused] = useState(false);
  const [ctrl, setCtrl] = useState(false);
  const [sure, setSure] = useState(false);

  const known = useMemo(() => metModes(met, { start: job.start, best: job.notes.map((n) => n.best).join(""), skills: job.notes.flatMap((n) => n.skills) }), [met, job]);

  const show = (note: Note | null, done = false) => {
    const { state } = run.current!;
    screen.current?.show(state, { note, done });
    root.current!.dataset.typing = String(isTyping(state.mode));
  };
  const begin = (place: JobPlace | null) => {
    run.current = new JobRun(job, place);
    helped.current = new Set(place?.helped);
    told.current = run.current.count;
    const at = performance.now();
    since.current = { start: at - (place?.ms ?? 0), tick: at };
    voice.current.forget();
    screen.current?.pressed(null);
    show(place && { tone: "info", text: "Here is your text, up to your last finished change." });
  };
  /** Keeps how far the job is, for a reload and for another day. */
  const keep = () => {
    const r = run.current!;
    const soFar = r.soFar;
    if (r.done || (soFar.keys === 0 && r.count === 0)) return;
    keepJobPlace(job.id, { ...soFar, helped: [...helped.current], ms: Math.round(performance.now() - since.current.start), at: Date.now() });
  };
  const onMount = useEffectEvent(begin);
  const onLeave = useEffectEvent(keep);
  useEffect(() => {
    onMount(left);
    const leave = () => onLeave();
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, [left]);
  useInSight(root);

  /** Stores what the way to these notes says about commands and habits. */
  const noteDown = (part: JobPart, ms: number) => {
    if (rounds.current > 0) return;
    const now = Date.now();
    const { rating } = costOf(job, part);
    const used = skillsUsed(part.events);
    for (const i of part.notes) {
      const result: VimTry = {
        task: taskOfNote(job, i, part.start),
        hint: "unaided",
        reached: true,
        proved: true,
        keys: part.keys,
        events: part.events,
        helped: helped.current.has(i),
        restarts: 0,
        waitMs: 0,
        ms,
      };
      void noteTry(result, { used, rating }, now);
    }
    const usual = new Set(part.notes.flatMap((i) => findHabits(part.start, parseKeys(job.notes[i].best), met).map((h) => h.id)));
    for (const { id } of findHabits(part.start, part.keys, met)) {
      if (usual.has(id) || habitsNoted.current.has(id)) continue;
      habitsNoted.current.add(id);
      void noteHabit(id, "seen", now);
    }
  };

  const finish = () => {
    const r = run.current!;
    screen.current?.freeze(true);
    // The text can be right although a note is not ticked: then its work is done all the same.
    while (told.current < job.notes.length) onNote(told.current++, { kind: "task", finished: true, right: helped.current.size === 0, ms: 0 });
    const sums = dearest(r);
    const text = r.state.lines.join("\n");
    const spoken = sums.list.map(({ note, part }) => part && advise(taskOfNote(job, note, part.start), part.keys, met)).find((a) => a?.kind === "habit");
    setEnd({ ...sums, helped: helped.current.size, habit: spoken?.habit ? { id: spoken.habit, say: spoken.say } : null, other: text === job.goal ? null : text });
    forgetJobPlace(job.id);
    const ms = Math.round(performance.now() - since.current.start);
    void noteBest(job.id, { keys: sums.keys, ms, ...(helped.current.size > 0 && { helped: true }) }, Date.now());
  };

  const take = (key: VimKey) => {
    const r = run.current!;
    if (r.done) return;
    const partsBefore = r.parts.length;
    const wasTicked = r.ticked;
    const { before, state, events, news, left } = r.press(key);
    screen.current?.pressed(key);
    const open = r.ticked.filter((is) => !is).length;

    if (r.parts.length > partsBefore) {
      const part = r.parts.at(-1)!;
      const at = performance.now();
      const ms = Math.round(at - since.current.tick);
      since.current.tick = at;
      noteDown(part, ms);
      for (const i of part.notes) onNote(told.current++, { kind: "task", finished: true, right: !helped.current.has(i), ms: Math.round(ms / part.notes.length) });
      keep();
    }
    if (r.ticked.some((is, i) => is !== wasTicked[i])) setTicked(r.ticked);
    if (news.length > 0) {
      setWays((w) => Object.fromEntries(Object.entries(w).filter(([i]) => !r.ticked[Number(i)])));
    }
    if (r.done) {
      show({ tone: "done", text: "Every note is done." }, true);
      screen.current?.say("Every note is done. Press Enter to go on.");
      return finish();
    }

    const vim = vimNote(state, events);
    const later = unmetNote(state, known);
    const note: Note | null = left
      ? CAME_BACK
      : news.length > 0
        ? { tone: "done", text: `${news.length === 1 ? "One note is" : `${news.length} notes are`} done. ${open} to go.` }
        : vim?.tone === "error" || !later
          ? vim
          : { tone: "next", text: later };
    show(note);
    screen.current?.say(voice.current.after(before, state, events, note));
  };

  const showKeys = (i: number) => {
    const way = wayTo(run.current!, i);
    if (way !== null) helped.current.add(i);
    setWays((w) => ({ ...w, [i]: way }));
    screen.current?.focus();
    screen.current?.say(way === null ? NOT_YET : `The keys: ${restOfKeys(way)}.`);
  };
  const again = () => {
    rounds.current++;
    screen.current?.freeze(false);
    forgetJobPlace(job.id);
    begin(null);
    setTicked(job.notes.map(() => false));
    setWays({});
    setEnd(null);
    setSure(false);
    screen.current?.focus();
  };
  useDoneKeys(end ? { Enter: onNext, "1": again } : null);

  // On a narrow page the end stands under the text.
  useEffect(() => {
    const box = side.current;
    if (end && box && box.getBoundingClientRect().top > window.innerHeight * 0.8) box.scrollIntoView({ block: "center" });
  }, [end]);

  const open = ticked.filter((is) => !is).length;
  return (
    <section ref={root} aria-label={job.title} className="group/box grid w-full grid-cols-1 content-start items-start gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_23rem]">
      {/* The text stays where it is while the learner goes down a long list. In a low window it is written smaller. */}
      <div className="@container flex min-w-0 flex-col gap-3 lg:[@media(min-height:46rem)]:sticky lg:[@media(min-height:46rem)]:top-4 [@media(max-height:46rem)]:[&_.vb]:[--vb-size:0.875rem]!">
        <Screen
          ref={screen}
          label={`${job.title}. Work through the notes in the list. Practice box.`}
          rows={Math.min(MOST_ROWS, job.start.split("\n").length)}
          autoFocus
          onKey={take}
          onFocus={setFocused}
          onCtrlUsed={() => setCtrl(false)}
        />
        {!end && (
          <>
            <TouchKeys
              ctrl={ctrl}
              onCtrl={(on) => {
                setCtrl(on);
                screen.current?.holdCtrl(on);
              }}
              onKey={(key) => screen.current?.send(key)}
            />
            <div className="flex min-h-10 flex-wrap items-center justify-between gap-2">
              <BackToText focused={focused} onBack={() => screen.current?.focus()} />
              <Button variant="ghost" onClick={() => (sure ? again() : setSure(true))} onBlur={() => setSure(false)}>
                <RotateCcw aria-hidden className="size-4" />
                {sure ? "Yes, all notes from the start" : "Start again"}
              </Button>
            </div>
          </>
        )}
      </div>

      <div ref={side} className="flex flex-col gap-4">
        {end ? (
          <JobEnd job={job} end={end} nextLabel={nextLabel} onAgain={again} onNext={onNext} />
        ) : (
          <>
            <h3 className="flex items-baseline justify-between gap-3 text-lg font-medium text-text">
              {job.title}
              <span className="shrink-0 font-mono text-sm font-normal tabular-nums text-sub">
                {open} of {ticked.length} to go
              </span>
            </h3>
            <ol className="flex flex-col divide-y divide-line">
              {job.notes.map((note, i) => (
                <li key={i} className="flex gap-3 py-3 first:pt-0">
                  <span
                    role="img"
                    aria-label={ticked[i] ? "Done" : "To do"}
                    className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${ticked[i] ? "border-main bg-main text-on-main" : "border-line"}`}
                  >
                    {ticked[i] && <Check aria-hidden strokeWidth={3} className="size-3" />}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
                    <p className={ticked[i] ? "text-sub line-through decoration-line" : "text-text"}>{note.say}</p>
                    {!ticked[i] && (ways[i] ? <VimKeys keys={ways[i]} size="sm" /> : ways[i] === null && <p className="text-sm text-main">{NOT_YET}</p>)}
                    {!ticked[i] && !ways[i] && (
                      <button type="button" onClick={() => showKeys(i)} className="-ml-1 inline-flex items-center gap-1.5 rounded-md px-1 py-0.5 text-sm text-sub hover:text-text">
                        <Lightbulb aria-hidden className="size-3.5 shrink-0" />
                        <span className="flex flex-col items-start leading-tight">
                          Show me the keys
                          <span className="text-xs">This counts as help</span>
                        </span>
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </section>
  );
}

const keyCount = (n: number) => `${n} ${n === 1 ? "key" : "keys"}`;

/** What the job took, and the notes with a much shorter way. */
function JobEnd({ job, end, nextLabel, onAgain, onNext }: { job: VimJob; end: End; nextLabel: string; onAgain(): void; onNext(): void }) {
  const habit = end.habit && { name: vimHabit(end.habit.id)!.name, say: end.habit.say };
  return (
    <>
      <div>
        <h3 className="text-xl font-medium text-text">Every note is done</h3>
        <p className="mt-1 text-sub">
          You took {keyCount(end.keys)}. Our way takes {end.par}.
        </p>
        {end.helped > 0 && (
          <p className="mt-1 text-sub">
            You looked at the keys of {end.helped} {end.helped === 1 ? "note" : "notes"}, so this is done with help.
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" onClick={onNext}>
          {nextLabel}
          <Kbd>Enter</Kbd>
        </Button>
        <Button onClick={onAgain}>
          Do it again
          <Kbd>1</Kbd>
        </Button>
      </div>
      {end.list.length > 0 && (
        <div className="flex flex-col gap-3">
          <h4 className="text-sm text-sub">{end.list.length === 1 ? "This one took the most keys" : "These took the most keys"}</h4>
          <ul className="flex flex-col gap-3">
            {end.list.map((d) => (
              <li key={d.note} className="flex flex-col items-start gap-2 rounded-theme bg-surface p-4">
                <p className="text-text">{job.notes[d.note].say}</p>
                <VimKeys keys={job.notes[d.note].best} size="sm" />
                <p className="text-sm text-sub">
                  You: {keyCount(d.keys)}. The short way: {d.par}.
                </p>
              </li>
            ))}
          </ul>
          {habit && (
            <p className="text-text">
              {habit.name}. <Ticked text={habit.say} />
            </p>
          )}
        </div>
      )}
      {end.other !== null && (
        <details className="text-sm text-sub">
          <summary className="cursor-pointer hover:text-text">Your text is not quite the same as ours</summary>
          <div className="mt-3">
            <VimStill text={end.other} against={job.goal} size="sm" label="Yours. The marked places are different." />
          </div>
        </details>
      )}
    </>
  );
}
