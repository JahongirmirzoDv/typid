"use client";

import { ArrowRight, Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getLayout } from "@/content/layouts";
import { WORDS_200, loadWords } from "@/content/words";
import type { KeyKnowledge } from "@/engine/mastery";
import { useKnowledge } from "@/features/learn/knowledge";
import { CALM, useFocusSoon } from "@/features/learn/steps/shared";
import { courseCounts, knownKeys, nextUnit as nextCourseUnit, useCourse, type CourseUnit } from "@/features/learn/useCourse";
import { useSyncStatus } from "@/features/sync/status";
import type { FinishedRun } from "@/features/typing";
import { useHydrated } from "@/lib/useHydrated";
import { db, endOfDay, localDay, updateValue } from "@/store/db";
import { getProgress, useProgress, type Progress } from "@/store/progress";
import { useSettings } from "@/store/settings";
import { Button, ButtonLink, Card, PageHeader } from "@/ui";
import { NewKeysCard, ReviewResult, TypedResult } from "./Cards";
import { partDetail, partTitle, sessionLead } from "./labels";
import {
  allowedKeys,
  dayStateFrom,
  freshDay,
  markDone,
  markUnitLearned,
  pinUnit,
  planSession,
  stateKey,
  type DayState,
  type Part,
  type PartDone,
  type PartId,
  type Plan,
  type PlanUnit,
  type ReviewProgress,
} from "./plan";
import { Recap } from "./RecapPart";
import { reviewQueue, sessionDue } from "./review";
import { ReviewPart } from "./ReviewPart";
import { TextPart, WeakPart } from "./TypedParts";

/** Day records older than this many days are cleared away. */
const KEEP_DAYS = 14;
const DAY_MS = 86_400_000;
/** How often a page left open looks whether a new day has begun. */
const DAY_CHECK_MS = 60_000;
/** A new day does not take the page from someone who pressed a key or clicked this recently. */
const QUIET_MS = 120_000;

/** What is on screen: the list of parts, the part that is due now, or the result of the one just finished. */
type Screen =
  | { kind: "overview" }
  | { kind: "run" }
  | { kind: "result"; id: "review" }
  | { kind: "result"; id: "weak" | "text"; run: FinishedRun };

/** The session as it is planned, and what it was planned for. */
interface Planned {
  screen: Screen;
  state: DayState;
  layoutId: string;
  plan: Plan;
  /** Characters the drills may use. */
  allowed: readonly string[];
}

/** The parts done here from start to end, mostly by typing: nothing may change under the learner's hands. */
const DONE_HERE: ReadonlySet<PartId> = new Set(["review", "weak", "text"]);

function toPlanUnit(unit: CourseUnit | null): PlanUnit | null {
  return unit ? { id: unit.id, title: unit.title, newKeys: [...unit.newKeys], minutes: unit.minutes } : null;
}

/** True for someone who has neither begun the course nor said how they type: the start page comes first. */
function isNewcomer(plan: Plan, progress: Pick<Progress, "profile" | "onboardedAt">): boolean {
  return plan.start && progress.profile === null && progress.onboardedAt === null;
}

/** The session as saved progress alone describes it, before anything is due: enough to see which unit it offers. */
function planFromProgress(progress: Progress, state: DayState): Plan {
  return planSession({
    due: [],
    nextUnit: toPlanUnit(nextCourseUnit(progress.units, progress.profile)),
    knownKeys: knownKeys(progress.units),
    profile: progress.profile,
    minutesGoal: 0,
    doneToday: state,
    started: courseCounts(progress.units).tried > 0,
  });
}

type Change = (state: DayState) => DayState;

/**
 * Makes a change to a day's record as it is stored at that moment: another tab
 * or a round of syncing may have written it since it was last read. Gives the
 * record as it then is, and whether it could be read and stored.
 */
async function changeDay(day: string, change: Change): Promise<{ state: DayState; saved: boolean }> {
  let state = change(freshDay(day));
  try {
    await updateValue<unknown>(
      stateKey(day),
      (value) => {
        const stored = dayStateFrom(value, day);
        state = change(stored);
        return state === stored ? undefined : state;
      },
      Date.now(),
    );
    return { state, saved: true };
  } catch {
    // The browser would not open its storage, or it is full: the session still runs, it just will not survive a reload.
    return { state, saved: false };
  }
}

/** The review marked as done once every key of its round has been gone through, wherever that was. */
function closeReview(state: DayState, at: number): DayState {
  if (!state.review || state.done.review || reviewQueue(state.review).length > 0) return state;
  return markDone(state, "review", { at, skipped: false });
}

/**
 * The review as it stands on this page, with the answers another device gave
 * meanwhile. The first go at a key is what counts, so an answer that is stored
 * already stays.
 */
function joinReview(stored: ReviewProgress | null, mine: ReviewProgress): ReviewProgress {
  if (!stored) return mine;
  return {
    keys: [...new Set([...mine.keys, ...Object.keys(stored.first)])],
    first: { ...mine.first, ...stored.first },
    again: [...new Set([...stored.again, ...mine.again])],
  };
}

/**
 * Brings today's record up to date with the course: the unit the session
 * offers is fixed the first time the day's session is opened, and a unit
 * learned on its own page since then is marked as done.
 */
function upToDate(record: DayState): DayState {
  let state = record;
  const progress = getProgress();

  const plan = planFromProgress(progress, state);
  const offered = plan.parts.find((p) => p.id === "new");
  if (offered?.id === "new" && !isNewcomer(plan, progress)) state = pinUnit(state, offered.unit);

  const learnedAt = state.unit ? (progress.units[state.unit.id]?.completedAt ?? null) : null;
  state = markUnitLearned(state, learnedAt === null ? null : { at: learnedAt, day: localDay(learnedAt) });
  return closeReview(state, Date.now());
}

/** Clears day records that are too old to matter, so the saved data does not grow for ever. */
async function clearOldDays(now: number): Promise<void> {
  try {
    const oldest = stateKey(localDay(now - KEEP_DAYS * DAY_MS));
    const keys = await db().kv.where("key").startsWith(stateKey("")).primaryKeys();
    await db().kv.bulkDelete(keys.filter((key) => key < oldest));
  } catch {
    // Tidying up is optional.
  }
}

/** The parts of the session as a list: what each holds, how long it takes, and which are done. */
function PartList({ plan, state }: { plan: Plan; state: DayState }) {
  return (
    <ol aria-label="Parts of today's session" className="flex flex-col gap-1">
      {plan.parts.map((part, i) => {
        const current = part.id === plan.current;
        const marker = part.done
          ? "bg-main text-on-main"
          : current
            ? "border-2 border-main text-main"
            : "border border-line text-sub";
        return (
          <li
            key={part.id}
            aria-current={current ? "step" : undefined}
            className={`flex items-center gap-4 rounded-theme px-4 py-3 ${current ? "bg-surface" : ""}`}
          >
            <span aria-hidden className={`grid size-8 shrink-0 place-items-center rounded-full font-mono text-sm ${marker}`}>
              {part.done ? <Check className="size-4" /> : i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className={`font-medium ${part.done ? "text-sub" : "text-text"}`}>
                {partTitle(part)}
                <span className="sr-only">{part.done ? " (done)" : current ? " (next)" : ""}</span>
              </p>
              <p className="truncate text-sm text-sub">{partDetail(part, state)}</p>
            </div>
            {!part.done && part.minutes > 0 && (
              <span className="shrink-0 font-mono text-sm tabular-nums text-sub">{part.minutes} min</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** The slim bar shown while a part is running: one piece per part. */
function PartBar({ plan, part }: { plan: Plan; part: Part | undefined }) {
  const total = plan.parts.length;
  const index = part ? plan.parts.indexOf(part) : total;
  return (
    <div
      role="progressbar"
      aria-label="Parts of today's session"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={Math.min(index, total)}
      aria-valuetext={part ? `Part ${index + 1} of ${total}: ${partTitle(part)}` : "All parts done"}
      className="flex gap-1"
    >
      {plan.parts.map((p) => (
        <span
          key={p.id}
          className={`h-1.5 flex-1 rounded-full transition-colors ${
            p.done ? "bg-main" : p === part ? "bg-main/50" : "bg-surface-2"
          } ${CALM}`}
        />
      ))}
    </div>
  );
}

function StartButton({ begun, onStart }: { begun: boolean; onStart(): void }) {
  const ref = useFocusSoon<HTMLButtonElement>();
  return (
    <Button ref={ref} variant="primary" size="lg" onClick={onStart}>
      {begun ? "Continue" : "Start"}
      <ArrowRight aria-hidden className="size-4" />
    </Button>
  );
}

/**
 * The daily session: reviews, new keys, a weak-key drill, real text and a
 * recap, in that order, with one button to follow. What is done is saved under
 * the day, so a reload carries on and a new day starts fresh.
 */
export function TodayPage() {
  const hydrated = useHydrated();
  const stored = useProgress((s) => s.hydrated);
  const live = hydrated && stored;

  const layoutId = useSettings((s) => s.layout);
  const goalMinutes = useSettings((s) => s.dailyGoalMinutes);
  const profile = useProgress((s) => s.profile);
  const onboardedAt = useProgress((s) => s.onboardedAt);
  const course = useCourse();
  const knowledge = useKnowledge(layoutId);
  const router = useRouter();

  const [clock, setClock] = useState<{ now: number; day: string } | null>(null);
  const [state, setState] = useState<DayState | null>(null);
  const stateRef = useRef<DayState | null>(null);
  const [pool, setPool] = useState<readonly string[]>(WORDS_200);
  const [screen, setScreen] = useState<Screen>({ kind: "overview" });
  /** Counts the new days that began with the page open: each one reads the day's record afresh. */
  const [dayTurn, setDayTurn] = useState(0);
  /** Changes made here that are not known to be stored. They are made again on whatever is read next. */
  const unsaved = useRef<Change | null>(null);
  /** Counts the changes to the record: only the outcome of the latest one is shown. */
  const changes = useRef(0);
  /** Counts the times something done on another device was found. A review under way then begins its key again. */
  const [arrivals, setArrivals] = useState(0);
  const reloadKnowledge = knowledge.reload;
  /** The session as planned when the part under way began. */
  const [held, setHeld] = useState<Planned | null>(null);
  /** True while a part is being done, for the event handlers. */
  const busy = useRef(false);

  /** Shows a record. True when it says something else than the one on screen. */
  const show = useCallback((record: DayState): boolean => {
    const next = dayStateFrom(record, record.day);
    if (JSON.stringify(next) === JSON.stringify(stateRef.current)) return false;
    stateRef.current = next;
    setState(next);
    return true;
  }, []);

  /**
   * Changes today's record: at once on screen, and in what is stored, which may
   * hold parts done on another device by now. The page then shows those too.
   */
  const update = useCallback(
    (change: Change) => {
      const current = stateRef.current;
      if (!current) return;
      const earlier = unsaved.current;
      const all: Change = earlier ? (state) => change(earlier(state)) : change;
      unsaved.current = all;
      show(change(current));
      const turn = ++changes.current;
      void changeDay(current.day, all).then(({ state: stored, saved }) => {
        if (!saved || turn !== changes.current) return;
        unsaved.current = null;
        if (!show(stored)) return;
        setArrivals((n) => n + 1);
        // What was learned there came along with it.
        reloadKnowledge();
      });
    },
    [show, reloadKnowledge],
  );

  // Today's record, read once saved progress is in, and again when a new day begins.
  useEffect(() => {
    if (!live) return;
    let alive = true;
    const now = Date.now();
    void changeDay(localDay(now), upToDate)
      // Whatever went wrong, a session with nothing done yet is still a session.
      .catch(() => ({ state: freshDay(localDay(now)), saved: true }))
      .then(({ state: loaded, saved }) => {
        if (!alive) return;
        // A change to the day before that is still being saved has no say in this one.
        changes.current++;
        unsaved.current = saved ? null : upToDate;
        show(loaded);
        setClock({ now, day: loaded.day });
        // A new day opens on its list of parts, not on whatever yesterday left on screen.
        setScreen({ kind: "overview" });
        void clearOldDays(now);
      });
    return () => {
      alive = false;
    };
  }, [live, dayTurn, show]);

  // A page left open past midnight moves on to the new day's session, as the header does
  // (`useTodaySync`): looked at once a minute, and when the tab comes back into view. Then the
  // record is read again too: parts of it may have been done on another device. A part under way
  // is left alone: it is put together with the record when it ends.
  const shownDay = clock?.day ?? null;
  useEffect(() => {
    if (shownDay === null) return;
    let lastInput = 0;
    const onInput = () => {
      lastInput = Date.now();
    };
    const check = () => {
      const now = Date.now();
      // Someone in the middle of a part is not interrupted: the next look comes within a minute.
      if (now - lastInput < QUIET_MS || localDay(now) === shownDay) return;
      reloadKnowledge();
      setDayTurn((n) => n + 1);
    };
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      check();
      if (!busy.current) update(upToDate);
    };
    window.addEventListener("keydown", onInput, true);
    window.addEventListener("pointerdown", onInput, true);
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(check, DAY_CHECK_MS);
    return () => {
      window.removeEventListener("keydown", onInput, true);
      window.removeEventListener("pointerdown", onInput, true);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
    };
  }, [shownDay, reloadKnowledge, update]);

  // More real words for the drills, so a rare letter has more than one word to offer; the 200 that
  // ship with the page do until they arrive.
  useEffect(() => {
    let alive = true;
    loadWords("5k")
      .then((words) => {
        if (alive) setPool(words);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const layout = getLayout(layoutId);
  const ready = live && clock !== null && state !== null && knowledge.ready && course.ready;

  const byKey = useMemo(() => {
    const map: Record<string, KeyKnowledge> = {};
    for (const k of knowledge.list) map[k.key] = k;
    return map;
  }, [knowledge.list]);

  // What the course has taught: the new keys of the units learned so far. Only these come up for review.
  const taught = useMemo(() => new Set(knownKeys(course.progress)), [course.progress]);
  const due = useMemo(
    () => (clock ? sessionDue(knowledge.list, endOfDay(clock.now), layout, taught) : []),
    [knowledge.list, clock, layout, taught],
  );
  const nextUnit = useMemo(() => toPlanUnit(course.nextUnit), [course.nextUnit]);

  const latest = useMemo<Planned | null>(
    () =>
      ready && state
        ? {
            screen,
            state,
            layoutId,
            plan: planSession({
              due,
              nextUnit,
              knownKeys: course.knownKeys,
              profile,
              minutesGoal: goalMinutes,
              doneToday: state,
              started: course.started,
            }),
            allowed: allowedKeys(course.knownKeys, profile),
          }
        : null,
    [ready, screen, state, layoutId, due, nextUnit, course.knownKeys, course.started, profile, goalMinutes],
  );
  // A part under way stays what it was when it began. Keys and units learned on another device may arrive
  // meanwhile: they count once this part, or this key of the review, is done.
  const same = held !== null && held.screen === screen && held.state === state && held.layoutId === layoutId;
  const planned = latest && same ? held : latest;
  const plan = planned?.plan ?? null;
  const underWay = screen.kind === "run" && plan?.current != null && DONE_HERE.has(plan.current);
  if (underWay && planned !== held) setHeld(planned);

  // Syncing brought something in: the list of parts shows it at once. During a part it waits until the part is done.
  const arrived = useSyncStatus((s) => s.arrived);
  const shownArrival = useRef(arrived);
  useEffect(() => {
    busy.current = underWay;
    if (underWay || shownDay === null || shownArrival.current === arrived) return;
    shownArrival.current = arrived;
    reloadKnowledge();
    update(upToDate);
  }, [underWay, shownDay, arrived, reloadKnowledge, update]);

  const newcomer = plan !== null && isNewcomer(plan, { profile, onboardedAt });
  useEffect(() => {
    if (newcomer) router.replace("/start/");
  }, [newcomer, router]);

  const reviewPart = plan?.parts.find((p) => p.id === "review");
  const round: ReviewProgress | null = useMemo(() => {
    if (state?.review) return state.review;
    return reviewPart?.id === "review" ? { keys: reviewPart.keys, first: {}, again: [] } : null;
  }, [state, reviewPart]);

  if (!ready || !planned || !plan || !state || !clock) {
    return (
      <div className="flex flex-1 flex-col pb-16">
        <PageHeader
          title="Today's session"
          lead="Reviews of the keys that are due, your next keys, a weak-key drill and some real text. About 10 to 15 minutes, and nothing to choose."
        />
        <p role="status" className="py-10 text-sub">
          Getting your session ready…
        </p>
      </div>
    );
  }

  if (newcomer) {
    return (
      <div className="flex flex-1 flex-col pb-16">
        <PageHeader title="Today's session" lead="Your daily session starts once you have begun the course." />
        <Card className="flex max-w-2xl flex-col gap-4 p-6">
          <h2 className="text-xl font-semibold tracking-tight text-text">Start the course</h2>
          <p className="text-sub">Tell Typid how you type now and it will set up your first steps. It takes a minute.</p>
          <div>
            <ButtonLink href="/start/" variant="primary" size="lg">
              Start the course
              <ArrowRight aria-hidden className="size-4" />
            </ButtonLink>
          </div>
        </Card>
      </div>
    );
  }

  const finishPart = (id: PartId, done: Omit<PartDone, "at">) => {
    const part: PartDone = { at: Date.now(), ...done };
    // Skipping a part here does not undo that it was done on another device.
    update((s) => (part.skipped && s.done[id]?.skipped === false ? s : markDone(s, id, part)));
  };
  const skip = (id: PartId) => {
    finishPart(id, { skipped: true });
    setScreen({ kind: "run" });
    window.scrollTo(0, 0);
  };
  const carryOn = () => {
    // One more look at the record: the part that is next here may be done by now.
    update(upToDate);
    setScreen({ kind: "run" });
    window.scrollTo(0, 0);
  };

  const current = plan.parts.find((p) => p.id === plan.current);
  const finished = current === undefined;
  const lastTimed = plan.current === "recap";
  const begun = plan.parts.some((p) => p.done) || state.review !== null;

  /** The part that is due now, ready to do. */
  const body = (part: Part) => {
    switch (part.id) {
      case "review":
        return round ? (
          <ReviewPart
            key={arrivals}
            progress={round}
            allowed={planned.allowed}
            pool={pool}
            day={clock.day}
            knowledge={byKey}
            onProgress={(next) => {
              const at = Date.now();
              update((s) => closeReview({ ...s, review: joinReview(s.review, next) }, at));
            }}
            onSaved={knowledge.reload}
            onDone={() => {
              finishPart("review", { skipped: false });
              setScreen({ kind: "result", id: "review" });
              window.scrollTo(0, 0);
            }}
          />
        ) : null;
      case "new":
        return <NewKeysCard unit={part.unit} first={part.first} onSkip={() => skip("new")} />;
      case "weak":
        return (
          <WeakPart
            keys={part.keys}
            pool={pool}
            day={clock.day}
            onDone={(run) => {
              finishPart("weak", { skipped: false, wpm: run.stats.wpm, accuracy: run.stats.accuracy });
              setScreen({ kind: "result", id: "weak", run });
              window.scrollTo(0, 0);
            }}
          />
        );
      case "text":
        return (
          <TextPart
            source={part.source}
            keys={part.keys}
            day={clock.day}
            onEmpty={() => skip("text")}
            onDone={(run) => {
              finishPart("text", { skipped: false, wpm: run.stats.wpm, accuracy: run.stats.accuracy });
              setScreen({ kind: "result", id: "text", run });
              window.scrollTo(0, 0);
            }}
          />
        );
      case "recap":
        return (
          <Recap
            day={clock.day}
            review={state.review}
            reviewSkipped={state.done.review?.skipped === true}
            list={knowledge.list}
            layout={layout}
            taught={taught}
            nextUnit={nextUnit}
            finished={false}
            onDone={() => finishPart("recap", { skipped: false })}
          />
        );
    }
  };

  // The list of parts comes first on a visit; the recap needs no introduction.
  if (screen.kind === "overview" && current && current.id !== "recap") {
    return (
      <div className="flex flex-1 flex-col gap-8 pb-16">
        <div>
          <PageHeader title="Today's session" lead={sessionLead(plan, begun)} />
          <div className="max-w-2xl">
            <PartList plan={plan} state={state} />
          </div>
        </div>
        {current.id === "new" ? (
          body(current)
        ) : (
          <div>
            <StartButton begun={begun} onStart={carryOn} />
          </div>
        )}
      </div>
    );
  }

  const shown = screen.kind === "result" ? plan.parts.find((p) => p.id === screen.id) : current;
  return (
    <div className="flex flex-1 flex-col gap-8 py-6">
      <header className="dim-while-typing flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <h1 className="text-base font-medium text-text">
            Today&apos;s session
            {shown && (
              <>
                <span aria-hidden className="px-2 text-sub">
                  ·
                </span>
                <span className="text-sub">{partTitle(shown)}</span>
              </>
            )}
          </h1>
          {shown && (
            <p className="font-mono text-sm tabular-nums text-sub">
              Part {plan.parts.indexOf(shown) + 1} of {plan.parts.length}
            </p>
          )}
        </div>
        <PartBar plan={plan} part={screen.kind === "result" ? shown : current} />
      </header>

      <div className="flex-1">
        {screen.kind === "result" && screen.id === "review" ? (
          <ReviewResult progress={state.review} layout={layout} last={lastTimed} onContinue={carryOn} />
        ) : screen.kind === "result" ? (
          <TypedResult
            title={screen.id === "weak" ? "Weak keys" : "Real text"}
            run={screen.run}
            last={lastTimed}
            onContinue={carryOn}
          />
        ) : finished ? (
          <Recap
            day={clock.day}
            review={state.review}
            reviewSkipped={state.done.review?.skipped === true}
            list={knowledge.list}
            layout={layout}
            taught={taught}
            nextUnit={nextUnit}
            finished
            onDone={() => {}}
          />
        ) : (
          body(current)
        )}
      </div>

      {screen.kind !== "result" && current && current.id !== "recap" && current.id !== "new" && (
        <footer className="dim-while-typing flex justify-end">
          <Button variant="ghost" onClick={() => skip(current.id)}>
            Skip this part
          </Button>
        </footer>
      )}
    </div>
  );
}
