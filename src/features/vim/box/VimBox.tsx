"use client";

import { Lightbulb, RotateCcw, SkipForward } from "lucide-react";
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import type { VimTask } from "@/content/vim/types";
import { parseKeys } from "@/engine/vim/keys";
import { parseMarked } from "@/engine/vim/marked";
import { isSlipLeftOut, keyCost, rate, parOf, startTask } from "@/engine/vim/task";
import { press } from "@/engine/vim/index";
import type { VimKey } from "@/engine/vim/types";
import { Button, Kbd } from "@/ui";
import { SkillKeys } from "../SkillKeys";
import { Ticked } from "../Ticked";
import type { VimBoxProps, VimTry } from "../types";
import { BackToText } from "./BackToText";
import { Goal, type GoalHandle } from "./Goal";
import { Guide, type Place } from "./guide";
import { KeyHelp } from "./KeyHelp";
import { isBusyElsewhere, nothingHasFocus, Screen, type ScreenHandle } from "./Screen";
import { smallFor } from "./small";
import { TouchKeys, useTouch } from "./TouchKeys";
import { Trial } from "./trial";
import { VimKeys } from "./VimKeys";
import { VimPlayer } from "./VimPlayer";
import { VimStill } from "./VimStill";
import { asideWords, cameBack, endOf, isTyping, metModes, restOfKeys, spacesLeft, successWords, unmetNote, vimNote, Voice, whatIsLeft, type Note } from "./words";

/** A key that is still going down when the goal is reached must not press a button. */
const GUARD_MS = 500;
const ONLY_HERE = "It works here, but not yet on the second text.";
/** The most lines the box keeps room for before the text needs them. */
const MOST_ROWS = 20;

/** How far these keys scroll once a task is done, in heights of the window. */
const SCROLLS: Readonly<Record<string, number>> = { ArrowDown: 0.1, ArrowUp: -0.1, PageDown: 0.85, PageUp: -0.85, " ": 0.85 };

/** Runs once the text is on the screen: help may come a moment later than the key. */
function afterPaint(run: () => void): () => void {
  let timer = 0;
  const frame = requestAnimationFrame(() => {
    timer = window.setTimeout(run);
  });
  return () => {
    cancelAnimationFrame(frame);
    window.clearTimeout(timer);
  };
}

function forget(waiting: RefObject<(() => void) | null>): void {
  waiting.current?.();
  waiting.current = null;
}

interface Done {
  at: number;
  result: VimTry;
  /** Not longer than a good answer. */
  atPar: boolean;
  /** Shorter than our own answer. */
  shorter: boolean;
  /** How often the short way was asked for. Above 0 it stands in the place of the box. */
  plays: number;
}

type Aim = NonNullable<VimBoxProps["aim"]>;

const ids = new WeakMap<VimTask, number>();
let lastId = 0;
function idOf(task: VimTask): number {
  let id = ids.get(task);
  if (id === undefined) ids.set(task, (id = ++lastId));
  return id;
}

/** One task in a working Vim: what to do, the text, how far it is, help on request, and what came of it. */
export function VimBox(props: VimBoxProps) {
  return <TaskBox key={`${idOf(props.task)} ${props.hint}`} {...props} />;
}

function TaskBox({ task, hint, check = false, autoFocus, met, advice, aim, nextLabel = "Next", onTry, onNext }: VimBoxProps) {
  const root = useRef<HTMLElement>(null);
  const screen = useRef<ScreenHandle>(null);
  const goalView = useRef<GoalHandle>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const trial = useRef<Trial | null>(null);
  const guide = useRef<Guide | null>(null);
  const voice = useRef(new Voice());
  const seenKeys = useRef(false);
  const wantsFocus = useRef(false);
  /** Takes back the update of the help that is waiting for the text to be drawn. */
  const later = useRef<(() => void) | null>(null);

  const [focused, setFocused] = useState(false);
  const [ctrl, setCtrl] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  /** This try is the one more with the command the task is about. */
  const [asked, setAsked] = useState<Aim | null>(null);
  /** Up to which key of the answer the keys are shown. */
  const [shown, setShown] = useState(hint === "guided" ? Infinity : 0);
  const [place, setPlace] = useState<Place & { key: VimKey | null; told?: boolean }>({ at: 0, aside: null, key: null });

  const about = useMemo(() => {
    const start = startTask(task);
    const goal = parseMarked(task.goal);
    const sameText = goal.lines.join("\n") === start.lines.join("\n");
    const lines = Math.max(start.lines.length, goal.lines.length);
    const showsGoal = task.quit !== "unsaved" && (!sameText || goal.anchor !== null);
    const place = showsGoal ? "half" : "alone";
    return {
      goal,
      /** The start does not show the goal, so it stands beside the box. */
      showsGoal,
      small: smallFor(start.lines, place) ?? smallFor(goal.lines, place),
      title: sameText ? "Select this" : "Make it look like this",
      rows: Math.min(MOST_ROWS, Math.max(3, lines + 1)),
      end: endOf(task),
      keys: parseKeys(task.best),
      from: start.mode,
      shortWay: [{ keys: task.best, say: task.why ?? "This is the short way." }],
    };
  }, [task]);
  const known = useMemo(() => metModes(met, task), [met, task]);

  /** Draws the text as it is now, with the ring as soon as only the cursor is missing. */
  const draw = (note?: Note | null) => {
    const { state } = trial.current!;
    const { goal } = about;
    const right = state.lines.length === goal.lines.length && state.lines.every((line, i) => line === goal.lines[i]);
    const target = goal.marked && !goal.anchor && right ? goal.cursor : null;
    screen.current?.show(state, { target, spaces: spacesLeft(task, state.lines), note: note ?? null, done: note?.tone === "done" });
    goalView.current?.show(state);
    root.current!.dataset.typing = String(isTyping(state.mode));
  };

  /** Puts the text on the screen for a new try. */
  const lay = (restarts: number, now: number) => {
    trial.current = new Trial(task, now, restarts);
    voice.current.forget();
    const unmet = unmetNote(trial.current.state, known);
    draw(unmet ? { tone: "next", text: unmet } : null);
  };
  const onMount = useEffectEvent(lay);
  useEffect(() => {
    onMount(0, performance.now());
    return () => forget(later);
  }, []);

  const resultOf = (at: number, reached: boolean): VimTry => {
    const result = trial.current!.result(at, hint, hint === "guided" || seenKeys.current, reached);
    return asked ? { ...result, asked: asked.id } : result;
  };

  const finish = (at: number) => {
    const result = resultOf(at, true);
    const cost = keyCost(task, result.keys);
    const total = cost.command + cost.typed;
    const short = keyCost(task, about.keys);
    // Whoever was shown every key has nothing to count.
    const words = hint === "guided" ? "That is it." : successWords(total, short.command + short.typed, isSlipLeftOut(task, result.keys));
    forget(later);
    screen.current?.freeze(true);
    draw(result.proved ? { tone: "done", text: words } : { tone: "next", text: ONLY_HERE });
    screen.current?.say(result.proved ? `Done. ${words} Press Enter to go on.` : `${ONLY_HERE} ${task.proof?.say} Press Enter to try again.`);
    onTry(result);
    setDone({ at, result, atPar: rate(cost, parOf(task)) === "par", shorter: total < short.command + short.typed, plays: 0 });
  };

  const onKey = (key: VimKey, at: number) => {
    const t = trial.current!;
    if (done || t.missing === null) return;
    const { before, state, events, left, right } = t.press(key, at);
    screen.current?.pressed(key);
    if (t.missing === null) return finish(at);

    const vim = vimNote(state, events);
    const unmet = unmetNote(state, known);
    const rest = whatIsLeft(t.missing, task, state, t.changes);
    const note: Note | null = left
      ? cameBack(task, left, { right, nothingToSave: t.nothingToSave })
      : // One letter of a word that is typed in the wrong mode may be an error for Vim. What went wrong is the mode.
        vim?.tone === "error" && t.slip === null
        ? vim
        : unmet
          ? { tone: "next", text: unmet }
          : rest
            ? { tone: "next", text: rest }
            : vim;
    draw(note);
    screen.current?.say(voice.current.after(before, state, events, note));

    if (shown > 0) {
      guide.current!.press(key);
      later.current ??= afterPaint(() => {
        later.current = null;
        const { state, events, keys } = trial.current!;
        setPlace({ ...guide.current!.find(state, events), key: keys.at(-1) ?? null, told: isTold() });
      });
    }
  };

  /** The box says already what this wrong turn was, and how to go back. */
  const isTold = () => trial.current!.slip !== null || unmetNote(trial.current!.state, known) !== null;

  const showKeys = (all: boolean) => {
    const t = trial.current!;
    seenKeys.current = true;
    guide.current ??= new Guide(task);
    const now = guide.current.locate(t.state, t.events);
    const told = isTold();
    setPlace({ ...now, key: null, told });
    setShown(all ? Infinity : now.at + 1);
    screen.current?.focus();
    const { keys, from } = about;
    const spoken = all ? `The keys: ${restOfKeys(keys, now.at, from)}.` : `The next key: ${restOfKeys(keys.slice(0, now.at + 1), now.at, from)}.`;
    screen.current?.say(now.aside && !told ? `${asideWords(null, now.aside.n, now.aside.back)} ${spoken}` : spoken);
  };
  // With the keys shown from the start, the answer is followed from the start.
  useEffect(() => {
    if (hint === "guided") guide.current ??= new Guide(task);
  }, [hint, task]);

  const begin = (restarts: number) => {
    forget(later);
    guide.current?.reset();
    screen.current?.pressed(null);
    screen.current?.freeze(false);
    lay(restarts, performance.now());
    setPlace({ at: 0, aside: null, key: null });
    if (done) {
      setDone(null);
      wantsFocus.current = true;
    } else screen.current?.focus();
  };
  const again = () => {
    const { started, restarts } = trial.current!;
    if (done?.result.proved) {
      // A new go after the end is done alone.
      seenKeys.current = false;
      setShown(hint === "guided" ? Infinity : 0);
    }
    // With no key pressed yet, it is still the same try.
    begin(started ? restarts + 1 : restarts);
  };
  const useAim = () => {
    // The coach has just shown the keys: pressing them now is not knowing them.
    if (advice) seenKeys.current = true;
    setAsked(aim ?? null);
    begin(0);
  };
  const playShortWay = () => {
    seenKeys.current = true;
    setDone((d) => d && { ...d, plays: d.plays + 1 });
  };
  const skip = () => {
    screen.current?.freeze(true);
    onTry(resultOf(performance.now(), false));
    onNext();
  };

  const failedProof = done !== null && !done.result.proved;
  /** The command to do it once more with. Asked for once only. */
  const wanted = done !== null && !failedProof && !asked && aim ? aim : null;
  const forward = failedProof ? again : wanted ? useAim : onNext;
  const aimWords = wanted && `That works. This task is about ${wanted.keys}: ${wanted.name}. Do it once more, now that way.`;
  useEffect(() => {
    if (aimWords) screen.current?.say(`${aimWords} Press Enter to begin.`);
  }, [aimWords]);

  // Hiding the box takes the focus away from it, so it goes to the button that leads on.
  const plays = done?.plays ?? 0;
  const playing = plays > 0;
  const shorter = done?.shorter ?? false;
  useEffect(() => {
    if (playing) primary.current?.focus({ preventScroll: true });
  }, [playing]);

  const onDoneKey = useEffectEvent((e: KeyboardEvent) => {
    if (!done || isBusyElsewhere() || e.metaKey || /^F\d+$/.test(e.key) || (e.ctrlKey && e.shiftKey)) return;
    const target = e.target as HTMLElement;
    const here = root.current?.contains(target) ?? false;
    if (!here && !nothingHasFocus()) return;
    const inText = target instanceof HTMLTextAreaElement;
    const early = e.timeStamp - done.at < GUARD_MS;
    if (e.key === "Tab" && !early) return;

    const onControl = here && !inText;
    if (!early && inText && e.ctrlKey && !/^[a-z[\]\\]$/i.test(e.key)) return;
    const action = e.ctrlKey || e.altKey || e.shiftKey ? null : e.key === "Enter" && !onControl ? forward : e.key === "1" ? (wanted ? useAim : again) : e.key === "2" ? playShortWay : null;
    if (!early && !inText && !action && !e.repeat) return;
    e.preventDefault();
    e.stopPropagation();
    if (early) return;
    // The text takes no more keys, and the browser would still not scroll while it has the focus.
    const by = action || !inText ? 0 : (SCROLLS[e.key] ?? 0);
    if (by !== 0) window.scrollBy({ top: Math.round(by * window.innerHeight), behavior: "instant" });
    if (!e.repeat) action?.();
  });
  const isDone = done !== null;
  useEffect(() => {
    if (!isDone) {
      // While the short way was playing the text was hidden, and could not take the focus.
      if (wantsFocus.current) screen.current?.focus();
      wantsFocus.current = false;
      return;
    }
    const listen = (e: KeyboardEvent) => onDoneKey(e);
    window.addEventListener("keydown", listen, true);
    return () => window.removeEventListener("keydown", listen, true);
  }, [isDone]);

  const paired = about.showsGoal;
  /** On a phone its own keyboard covers what stands under the text. */
  const touch = useTouch();
  const guided = hint === "guided" && !touch;
  const keyHelp = (between?: ReactNode) =>
    !done && shown > 0 && (
      <KeyHelp keys={about.keys} from={about.from} place={place} shown={shown}>
        {between}
      </KeyHelp>
    );
  const buttons = (
    // Next comes up in the place of what stands right under the box.
    <div data-see={guided ? undefined : ""} className="flex min-h-10 w-full flex-wrap items-center gap-x-2 gap-y-3">
      <BackToText className="mr-2 basis-full @xl:basis-52" focused={focused} onBack={() => screen.current?.focus()} />
      {hint !== "guided" && (
        <>
          {shown < Infinity && (
            <Button onClick={() => showKeys(false)}>
              <Lightbulb aria-hidden className="size-4" />
              <WithCost cost={hint === "unaided" && shown === 0 ? "This counts as help" : null}>{shown === 0 ? "Show me the keys" : "Show the next key"}</WithCost>
            </Button>
          )}
          {shown > 0 && shown < Infinity && <Button onClick={() => showKeys(true)}>Show all the keys</Button>}
        </>
      )}
      <Button variant="ghost" onClick={again}>
        <RotateCcw aria-hidden className="size-4" />
        <WithCost cost={check ? "This counts as a miss" : null}>Start again</WithCost>
      </Button>
      <Button variant="ghost" className="@xl:ml-auto" onClick={skip}>
        <SkipForward aria-hidden className="size-4" />
        Skip this one
      </Button>
    </div>
  );
  return (
    <section ref={root} aria-label="Practice box" className={`group/box @container mx-auto flex w-full flex-col gap-5 ${paired ? "" : "max-w-3xl"}`}>
      <div>
        <p className="text-xl leading-relaxed text-text">{task.say}</p>
        {about.end && <p className="mt-1 text-sub">{about.end}</p>}
        {asked && !done && (
          <p className="mt-1 text-main">
            This time with <SkillKeys keys={asked.keys} />: {asked.name}.
          </p>
        )}
      </div>

      {touch && keyHelp()}

      <div hidden={playing} className={playing ? "" : `grid grid-cols-1 items-start gap-5 ${paired ? "@4xl:grid-cols-2" : ""}`}>
        <div className={paired ? "@4xl:mt-7" : ""}>
          <Screen
            ref={screen}
            label={`${task.say}${about.end ? ` ${about.end}` : ""}${hint === "guided" ? ` Press ${restOfKeys(about.keys, 0, about.from)}.` : ""} Practice box.`}
            rows={about.rows}
            small={about.small}
            autoFocus={autoFocus}
            onKey={onKey}
            onFocus={setFocused}
            onCtrlUsed={() => setCtrl(false)}
          />
          {!done && (
            <TouchKeys
              ctrl={ctrl}
              onCtrl={(on) => {
                setCtrl(on);
                screen.current?.holdCtrl(on);
              }}
              onKey={(key) => screen.current?.send(key)}
            />
          )}
        </div>
        {paired && (
          // Once the text is right, a narrow screen has better use for the place.
          <div className={done ? "hidden @4xl:block" : ""}>
            <Goal ref={goalView} task={task} title={about.title} rows={about.rows} small={about.small !== undefined} />
          </div>
        )}
      </div>
      {playing && (
        <div className="w-full max-w-3xl">
          <VimPlayer key={plays} start={task.start} before={task.before} beats={about.shortWay} autoPlay />
        </div>
      )}

      {done ? (
        <div className="flex flex-col gap-5">
          <div className="flex min-h-10 flex-wrap items-center gap-2">
            <Button ref={primary} variant="primary" onClick={forward}>
              {failedProof ? "Try again" : wanted ? "Do it once more" : nextLabel}
              <Kbd>Enter</Kbd>
            </Button>
            {!failedProof && !wanted && (
              <Button onClick={again}>
                Do it again
                <Kbd>1</Kbd>
              </Button>
            )}
            <Button onClick={playShortWay}>
              {shorter ? "Show our way" : "Show the short way"}
              <Kbd>2</Kbd>
            </Button>
            {(failedProof || wanted) && (
              <Button variant="ghost" onClick={onNext}>
                {nextLabel}
              </Button>
            )}
          </div>
          {failedProof ? <Proof task={task} keys={done.result.keys} /> : !playing && <Outcome task={task} done={done} advice={advice ?? null} wanted={wanted} leftOut={asked && aim ? asked : null} />}
        </div>
      ) : (
        // Shown from the start, the keys come first. Asked for, they come under the buttons, which stay where the hand is.
        <div className="flex flex-col gap-5">
          {!guided && buttons}
          {!touch && keyHelp(guided && buttons)}
        </div>
      )}
    </section>
  );
}

/** What a button says, and under it what pressing it costs. */
function WithCost({ cost, children }: { cost: string | null; children: ReactNode }) {
  return (
    <span className="flex flex-col items-start leading-tight">
      {children}
      {cost && <span className="text-xs font-normal text-sub">{cost}</span>}
    </span>
  );
}

/** What can be learned from a try that reached the goal. */
function Outcome({ task, done, advice, wanted, leftOut }: { task: VimTask; done: Done; advice: NonNullable<VimBoxProps["advice"]> | null; wanted: Aim | null; leftOut: Aim | null }) {
  return (
    <div className="flex min-h-24 flex-col gap-3 text-text">
      {wanted && (
        <p className="max-w-2xl">
          That works. This task is about <SkillKeys keys={wanted.keys} />: {wanted.name}. Do it once more, now that way.
        </p>
      )}
      {leftOut && (
        <p className="max-w-2xl">
          <Ticked text="That works too. Press `2` to see it with " />
          <SkillKeys keys={leftOut.keys} />.
        </p>
      )}
      {advice && (
        <div className="flex max-w-2xl flex-col items-start gap-3 rounded-theme bg-surface p-4">
          <p>
            <Ticked text={advice.say} />
          </p>
          <VimKeys keys={advice.keys} from={startTask(task).mode} />
        </div>
      )}
      {!done.atPar && task.why && task.why !== advice?.say && (
        <p className="max-w-2xl">
          <Ticked text={task.why} />
        </p>
      )}
    </div>
  );
}

/** Why keys that worked once are not enough: what they make of the second text. */
function Proof({ task, keys }: { task: VimTask; keys: readonly VimKey[] }) {
  const proof = task.proof!;
  const made = useMemo(() => {
    let state = startTask({ start: proof.start, before: task.before });
    for (const key of keys) state = press(state, key).state;
    return state.lines.join("\n");
  }, [proof, task, keys]);
  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-2xl text-text">{proof.say} Your keys were pressed on it too.</p>
      <div className="grid grid-cols-1 gap-5 @4xl:grid-cols-2">
        <VimStill text={made} label="Your keys made this" />
        <VimStill text={parseMarked(proof.goal).lines.join("\n")} against={made} label="It has to look like this" />
      </div>
    </div>
  );
}
