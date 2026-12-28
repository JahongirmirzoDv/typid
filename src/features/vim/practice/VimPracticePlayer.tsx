"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createRng } from "@/engine/rng";
import type { HopRound } from "@/engine/vim/generate.types";
import { makeHop } from "@/engine/vim/generate";
import type { VimTask } from "@/content/vim/types";
import { useRestartEvent } from "@/features/practice/useEnter";
import { useUi } from "@/store/ui";
import { Button, ButtonLink, EmptyState } from "@/ui";
import { QuestionView } from "../learn/QuestionView";
import { useToday, useVimKnowledge, type VimKnowledgeView } from "../useVim";
import { HOP_TASKS, vimMode, type VimModeId, type VimModeInfo } from "./catalog";
import { DailyView } from "./DailyView";
import { Frame, Stars } from "./Frame";
import { FreeView } from "./FreeView";
import { GolfView } from "./GolfView";
import { bestHopBefore, hopTimeWords } from "./hopTimes";
import { HopView } from "./HopView";
import { JobPage } from "./JobPage";
import { dailyStage, dailyTask } from "./pick";
import { PredictView } from "./PredictView";
import { buildRound, itemKey, type RoundItem } from "./round";
import { RoundEnd } from "./RoundEnd";
import { SayView } from "./SayView";
import { loadPools, markSeen, seenSoFar } from "./session";
import { SlowView } from "./SlowView";
import { starsOf, type Outcome } from "./summary";
import { TaskView } from "./TaskView";
import { useRecorder, type Finished } from "./useRecorder";
import { isOpen, stagesFor, stagesMet, unitThatOpens, usableSkills, wantedTasks } from "./wants";

type Known = Pick<VimKnowledgeView, "notes" | "met" | "reviews">;

/** One practice mode: it puts a round together, plays it and says what came of it. `seed` is for tests. */
export function VimPracticePlayer({ mode, seed }: { mode: VimModeId; seed?: string }) {
  const info = vimMode(mode)!;
  const known = useVimKnowledge();
  const today = useToday();
  if (!known.ready) return <Waiting info={info} />;
  switch (mode) {
    case "free":
      return (
        <Frame info={info} note={info.summary}>
          <FreeView met={known.met} />
        </Frame>
      );
    case "job":
      return (
        <Frame info={info}>
          <JobPage notes={known.notes} met={known.met} />
        </Frame>
      );
    case "golf":
      return <Golf info={info} known={known} />;
    case "daily":
      return <Daily today={today} info={info} known={known} />;
    default:
      return <Rounds info={info} known={known} seed={seed} />;
  }
}

const Waiting = ({ info }: { info: VimModeInfo }) => (
  <Frame info={info}>
    <p role="status" className="py-16 text-center text-sub">
      One moment…
    </p>
  </Frame>
);

function Failed({ info, onAgain }: { info: VimModeInfo; onAgain(): void }) {
  return (
    <Frame info={info}>
      <EmptyState title="The tasks could not be loaded.">
        <p>Check your connection, then try again.</p>
        <Button variant="primary" className="mt-4" onClick={onAgain}>
          Try again
        </Button>
      </EmptyState>
    </Frame>
  );
}

/** Loads something once for each `turn`. */
function useLoad<T>(load: () => Promise<T>, turn: number): { turn: number; value: T } | "failed" | null {
  const [state, setState] = useState<{ turn: number; value: T } | { turn: number; failed: true } | null>(null);
  const latest = useRef(load);
  useEffect(() => {
    latest.current = load;
  });
  useEffect(() => {
    let live = true;
    latest.current().then(
      (value) => live && setState({ turn, value }),
      () => live && setState({ turn, failed: true }),
    );
    return () => {
      live = false;
    };
  }, [turn]);
  if (!state || state.turn !== turn) return null;
  return "failed" in state ? "failed" : state;
}

// ---------------------------------------------------------------- one task of its own

function Golf({ info, known }: { info: VimModeInfo; known: Known }) {
  const [turn, setTurn] = useState(0);
  const holes = useLoad(async () => wantedTasks("golf", (await loadPools(stagesFor("golf", known.met))).tasks), turn);
  if (holes === "failed") return <Failed info={info} onAgain={() => setTurn(turn + 1)} />;
  if (!holes) return <Waiting info={info} />;
  return (
    <Frame info={info}>
      <GolfView holes={holes.value} notes={known.notes} met={known.met} />
    </Frame>
  );
}

function Daily({ today, info, known }: { today: string; info: VimModeInfo; known: Known }) {
  const [day, setDay] = useState(today);
  /** A key was pressed for the edit on the screen, and the learner has not left it yet. */
  const [begun, setBegun] = useState(false);
  const handsOn = useUi((s) => s.handsOn);
  if (handsOn && !begun) setBegun(true);
  // Nobody's work is taken away: the edit of the new day waits for the end of the old one.
  if (day !== today && !begun) setDay(today);
  const onLeave = useCallback(() => setBegun(false), []);
  return <DayEdit key={day} day={day} late={day !== today} info={info} known={known} onLeave={onLeave} />;
}

function DayEdit({ day, late, info, known, onLeave }: { day: string; late: boolean; info: VimModeInfo; known: Known; onLeave(): void }) {
  const [turn, setTurn] = useState(0);
  const task = useLoad(async (): Promise<VimTask> => {
    const { tasks } = await loadPools([dailyStage(day)]);
    return dailyTask(day, () => tasks);
  }, turn);
  if (task === "failed") return <Failed info={info} onAgain={() => setTurn(turn + 1)} />;
  if (!task) return <Waiting info={info} />;
  return (
    <Frame
      info={info}
      note={late ? "A new day has begun. Its edit comes after this one." : "One edit a day, the same for everybody. Your first finish counts. Until then, start again or skip as often as you like."}
    >
      <DailyView day={day} late={late} task={task.value} notes={known.notes} met={known.met} onLeave={onLeave} />
    </Frame>
  );
}

// ---------------------------------------------------------------- rounds

type Plan = { kind: "items"; items: readonly RoundItem[] } | { kind: "hop"; round: HopRound; usable: ReadonlySet<string> };

function Rounds({ info, known, seed }: { info: VimModeInfo; known: Known; seed?: string }) {
  const mode = info.id;
  // A round goes by what was known at its start: its own notes change that all the time.
  const [start, setStart] = useState({ turn: 0, known });
  const plan = useLoad(async (): Promise<Plan> => {
    const { notes, met, reviews } = start.known;
    const now = Date.now();
    const rng = createRng(`${seed ?? now} ${start.turn}`);
    if (mode === "hop") {
      // Somebody who has met only typing gets the moves of the first stages, and the ways that are shown use them too.
      for (const usable of [usableSkills(met), usableSkills(new Set())]) {
        const round = makeHop(rng, usable, HOP_TASKS);
        if (round) return { kind: "hop", round, usable };
      }
      return { kind: "items", items: [] };
    }
    if (mode === "review" && reviews.skills.length === 0) return { kind: "items", items: [] };
    // What the makers cannot give comes from the questions of the course.
    const pools = await loadPools(mode === "predict" ? stagesMet(met) : stagesFor(mode, met));
    const items = buildRound(mode, { pools, notes, due: reviews.skills, seen: seenSoFar(), now, rng });
    // The tasks of what is due may be the ones that are missing. That is not the same as nothing being due.
    if (items.length === 0 && pools.partial) throw new Error("Not every task could be loaded.");
    return { kind: "items", items };
  }, start.turn);
  // Left open overnight with nothing due: today there is something.
  if (mode === "review" && start.known.reviews.skills.length === 0 && known.reviews.skills.length > 0) setStart({ turn: start.turn + 1, known });
  const again = () => {
    setStart({ turn: start.turn + 1, known });
    window.scrollTo?.({ top: 0 });
  };
  useRestartEvent(again);

  if (plan === "failed") return <Failed info={info} onAgain={again} />;
  if (!plan) return <Waiting info={info} />;
  const { value } = plan;
  if (value.kind === "hop") return <HopRounds key={plan.turn} info={info} round={value.round} usable={value.usable} known={start.known} onAgain={again} />;
  if (value.items.length === 0) return <Nothing info={info} known={start.known} />;
  return <Round key={plan.turn} info={info} items={value.items} known={start.known} onAgain={again} />;
}

function Nothing({ info, known }: { info: VimModeInfo; known: Known }) {
  const isNew = known.met.size === 0;
  return (
    <Frame info={info}>
      <EmptyState title={info.id !== "review" ? "There is nothing for you here yet." : isNew ? "You have no commands to review yet." : "Nothing is due. Come back tomorrow, or do something else now."}>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          <ButtonLink href="/vim/" variant="primary">
            {isNew ? "Learn your first commands" : "Go on with the lessons"}
          </ButtonLink>
          <ButtonLink href="/vim/practice/edit/">Make the edit</ButtonLink>
        </div>
      </EmptyState>
    </Frame>
  );
}

function noteFor(info: VimModeInfo, { met, reviews }: Known): ReactNode {
  if (info.id === "review") return reviews.welcomeBack ? "Welcome back. Ten to warm up." : info.summary;
  const unit = isOpen(info.id, met) ? undefined : unitThatOpens(info.id);
  // "Say it" explains itself above every sentence.
  if (!unit) return info.id === "say" ? undefined : info.summary;
  return (
    <>
      {info.summary} It gets easier after the lesson “{unit.title}”. Until then, look at the keys as often as you like.
    </>
  );
}

function Round({ info, items, known, onAgain }: { info: VimModeInfo; items: readonly RoundItem[]; known: Known; onAgain(): void }) {
  const mode = info.id;
  const recorder = useRecorder(mode, known.notes.skills);
  const [at, setAt] = useState(0);
  const [finished, setFinished] = useState<Finished | null>(null);
  const ending = useRef(false);
  const item = items[at];
  useEffect(() => markSeen(itemKey(item)), [item]);

  // The next task may be longer or shorter than the one before: its beginning has to be in sight.
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (at > 0 && (top.current?.getBoundingClientRect().top ?? 0) < 0) window.scrollTo?.({ top: 0 });
  }, [at]);

  const last = at === items.length - 1;
  const next = () => {
    if (!last) return setAt(at + 1);
    if (ending.current) return;
    ending.current = true;
    void recorder.finish().then(setFinished);
  };
  const outcome = recorder.outcomes[at];
  const shared = {
    nextLabel: last ? "See how it went" : "Next",
    onDone: (o: Outcome) => recorder.put(at, o),
    onNote: recorder.keep,
    onNext: next,
  };

  return (
    <Frame
      info={info}
      progress={{ at: finished ? items.length : at, total: items.length }}
      note={finished ? undefined : noteFor(info, known)}
      aside={!finished && outcome && <Aside mode={mode} outcome={outcome} />}
    >
      {finished ? (
        <RoundEnd finished={finished} onAgain={onAgain}>
          <Extra mode={mode} outcomes={recorder.outcomes} />
        </RoundEnd>
      ) : (
        <div ref={top} key={at}>
          <ItemView mode={mode} item={item} met={known.met} {...shared} />
        </div>
      )}
    </Frame>
  );
}

function ItemView({ mode, item, met, ...shared }: { mode: VimModeId; item: RoundItem; met: ReadonlySet<string>; nextLabel: string; onDone(o: Outcome): void; onNote(note: Promise<unknown>): void; onNext(): void }) {
  switch (item.kind) {
    case "task":
      return <TaskView mode={mode} task={item.task} hint={item.hint} met={met} {...shared} />;
    case "slow":
      return <SlowView item={item.item} hint={item.hint} met={met} {...shared} />;
    case "say":
      return <SayView item={item.item} {...shared} />;
    case "predict":
      return <PredictView item={item.item} {...shared} />;
    case "question":
      return (
        <QuestionView
          question={item.question}
          seed={item.seed}
          nextLabel={shared.nextLabel}
          onDone={({ right, ms }) => shared.onDone({ kind: "question", finished: true, right, ms, skills: item.question.skills, keys: null, par: null, rating: null, helped: false })}
          onNext={shared.onNext}
        />
      );
  }
}

/** A word about the try that has just ended, where the place for it is always free. */
function Aside({ mode, outcome }: { mode: VimModeId; outcome: Outcome }) {
  // On a phone these would need a line of their own and move the page. The end says it for all ten.
  if (mode === "edit" && outcome.finished) return <div className="hidden sm:block"><Stars stars={starsOf(outcome)} /></div>;
  if (mode === "dot" && outcome.repeats && outcome.repeats.of > 0) {
    return (
      <p className="hidden text-sm text-text sm:block">
        {outcome.repeats.clean} of {outcome.repeats.of} with one move and one dot
      </p>
    );
  }
  return null;
}

function Extra({ mode, outcomes }: { mode: VimModeId; outcomes: readonly (Outcome | undefined)[] }) {
  const all = outcomes.flatMap((o) => o ?? []);
  if (mode === "dot") {
    const clean = all.reduce((n, o) => n + (o.repeats?.clean ?? 0), 0);
    const repeats = all.reduce((n, o) => n + (o.repeats?.of ?? 0), 0);
    if (repeats === 0) return null;
    return (
      <p className="text-text">
        You made <b className="font-medium text-main">{clean}</b> of {repeats} repeats with one move and one dot.
      </p>
    );
  }
  if (mode === "edit") {
    const stars = all.reduce((n, o) => n + starsOf(o), 0);
    return (
      <p className="text-text">
        <b className="font-medium text-main">{stars}</b> of {3 * all.length} stars. Three for the short way, two for one that is nearly as short.
      </p>
    );
  }
  return null;
}

function HopRounds({ info, round, usable, known, onAgain }: { info: VimModeInfo; round: HopRound; usable: ReadonlySet<string>; known: Known; onAgain(): void }) {
  const recorder = useRecorder("hop", known.notes.skills);
  const [at, setAt] = useState(0);
  const [finished, setFinished] = useState<Finished | null>(null);
  const [time, setTime] = useState("");
  const total = round.targets.length;

  const end = () => {
    void recorder.finish().then(async (f) => {
      const row = f.run?.row;
      const best = row ? await bestHopBefore(row).catch(() => null) : null;
      if (row) setTime(hopTimeWords(row.durationMs, best));
      setFinished(f);
    });
  };
  return (
    <Frame info={info} progress={{ at: finished ? total : Math.min(at, total - 1), total }} note={finished || isOpen("hop", known.met) ? undefined : noteFor(info, known)}>
      {finished ? (
        <RoundEnd finished={finished} onAgain={onAgain}>
          {time && <p className="text-text">{time}</p>}
        </RoundEnd>
      ) : (
        <HopView
          round={round}
          usable={usable}
          onHop={(n, outcome) => {
            // The end names a command to train only when it was met.
            recorder.put(n, { ...outcome, skills: outcome.skills.filter((id) => known.met.has(id)) });
            setAt(n + 1);
          }}
          onNote={recorder.keep}
          onEnd={end}
        />
      )}
    </Frame>
  );
}
