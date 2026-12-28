"use client";

import { ArrowRight, Check, Keyboard, Lightbulb, RotateCcw, SkipForward } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import type { EditorTask } from "@/content/curriculum/types";
import { useHydrated } from "@/lib/useHydrated";
import { useSettings } from "@/store/settings";
import { Button, Kbd, ProgressBar } from "@/ui";
import { devicePlatform, isTouchOnly, keepUndoWhole, typeInto, watchPointers } from "./dom";
import { advance, rowsFor, startExercise } from "./exercise";
import { GoalPreview } from "./GoalPreview";
import { KeyRow } from "./Keycaps";
import {
  actionOfInput,
  describeActions,
  describeKeys,
  formatChords,
  resolveIsMac,
  tabIsTaught,
  taughtActions,
  type EditorAction,
} from "./keys";
import { matchesGoal, parseMarked, progressToGoal, type GoalProgress } from "./marked";

export interface EditorExerciseResult {
  /** Tasks the learner solved. Skipped tasks are not counted. */
  completed: number;
  total: number;
}

export interface EditorExerciseProps {
  tasks: EditorTask[];
  /** Called once, after the last task is solved or skipped. */
  onDone(result: EditorExerciseResult): void;
  /** Put the cursor in the box as soon as the exercise appears. Default true. */
  autoFocus?: boolean;
}

/**
 * The practice editor: one editing task at a time in a real text box, so every
 * editing key and shortcut behaves exactly as it does on the learner's system.
 * The result is judged (text and cursor or selection), never the keys.
 *
 * A task that teaches undo, redo, copy, cut, paste or deleting by word is solved
 * only when that was really done as well: typing the goal by hand gives the same
 * text, and an undo leaves no mark on it at all. The browser reports each of
 * these by name, so it still does not matter which keys, or which menu, did it.
 */
export function EditorExercise({ tasks, onDone, autoFocus = true }: EditorExerciseProps) {
  const [progress, setProgress] = useState(() => startExercise(tasks.length));
  const hydrated = useHydrated();
  const legends = useSettings((s) => s.legends);
  const touchOnly = useSyncExternalStore(watchPointers, isTouchOnly, () => false);
  // Before hydration the device is unknown, so the keys stay hidden rather than guess.
  const isMac = hydrated && resolveIsMac(legends, devicePlatform());

  const latest = useRef({ progress, onDone, reported: false });
  useEffect(() => {
    latest.current.onDone = onDone;
  });

  const report = useCallback((completed: number, total: number) => {
    if (latest.current.reported) return;
    latest.current.reported = true;
    latest.current.onDone({ completed, total });
  }, []);

  const empty = progress.total === 0;
  useEffect(() => {
    // Nothing to practise: let the lesson carry on.
    if (empty) report(0, 0);
  }, [empty, report]);

  /** Leaves task `index`; a second call for the same task does nothing. */
  const leave = useCallback(
    (index: number, solved: boolean) => {
      const now = latest.current.progress;
      if (now.done || now.index !== index) return;
      const next = advance(now, solved);
      latest.current.progress = next;
      setProgress(next);
      if (next.done) report(next.completed, next.total);
    },
    [report],
  );

  const task = tasks[progress.index];

  if (progress.done || !task) {
    return (
      <div role="status" className="flex items-center gap-3 py-6 text-text">
        {progress.total > 0 && <Check aria-hidden="true" className="size-5 shrink-0 text-success" />}
        <p>
          {progress.total === 0 ? (
            "There are no tasks here yet."
          ) : (
            <>
              You finished <span className="font-mono tabular-nums">{progress.completed}</span> of{" "}
              <span className="font-mono tabular-nums">{progress.total}</span> tasks.
            </>
          )}
        </p>
      </div>
    );
  }

  return (
    <section aria-label="Practice editor" className="flex flex-col gap-8">
      {touchOnly && (
        <p className="flex items-center gap-2 text-sm text-sub">
          <Keyboard aria-hidden="true" className="size-4 shrink-0" />
          Editing keys need a physical keyboard
        </p>
      )}
      <div>
        <p className="font-mono text-sm tabular-nums text-sub">
          Task {progress.index + 1} of {progress.total}
        </p>
        <ProgressBar value={progress.index / progress.total} label="Tasks finished" className="mt-2 h-1" />
      </div>
      <TaskView
        key={progress.index}
        task={task}
        index={progress.index}
        last={progress.index === progress.total - 1}
        isMac={isMac}
        keysReady={hydrated}
        autoFocus={autoFocus}
        onLeave={leave}
      />
    </section>
  );
}

/** True when the browser says what kind of change an edit was (`InputEvent.inputType`). Every current browser does. */
function namesChanges(): boolean {
  return typeof InputEvent !== "undefined" && "inputType" in InputEvent.prototype;
}

/** Copy, cut and paste are events of their own, in every browser. */
const CLIPBOARD: readonly EditorAction[] = ["copy", "cut", "paste"];

interface TaskViewProps {
  task: EditorTask;
  index: number;
  last: boolean;
  isMac: boolean;
  /** False until the device is known; the keycaps stay hidden until then. */
  keysReady: boolean;
  autoFocus: boolean;
  onLeave(index: number, solved: boolean): void;
}

function TaskView({ task, index, last, isMac, keysReady, autoFocus, onLeave }: TaskViewProps) {
  const start = useMemo(() => parseMarked(task.start), [task.start]);
  const goal = useMemo(() => parseMarked(task.goal), [task.goal]);
  const tabTypes = tabIsTaught(task.keys);
  /** What the task's shortcuts do. Each must really happen before the task counts as solved. */
  const taught = useMemo(() => taughtActions(task.keys), [task.keys]);
  const chords = formatChords(task.keys, isMac);
  const steps = describeKeys(task.keys, isMac);

  /** Goes up on every Reset; the box is rebuilt so its undo history starts clean. */
  const [attempt, setAttempt] = useState(0);
  const [solved, setSolved] = useState(false);
  const [near, setNear] = useState<GoalProgress>("text");
  /** Set while the result is right but a taught shortcut is still unused: those shortcuts, in words. */
  const [unused, setUnused] = useState("");
  const [shown, setShown] = useState(false);

  const boxRef = useRef<HTMLTextAreaElement>(null);
  const stepsRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  /** Set the moment the goal is reached, before React has re-rendered. */
  const solvedRef = useRef(false);
  const live = useRef({ start, goal: task.goal, taught, tabTypes, autoFocus, index, onLeave });
  useEffect(() => {
    live.current = { start, goal: task.goal, taught, tabTypes, autoFocus, index, onLeave };
  });

  const boxId = useId();
  const goalId = useId();
  const hintId = useId();
  const stepsId = useId();

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const first = live.current;
    // The box holds its start text by now; from here on only the learner changes it.
    keepUndoWhole(el);
    el.setSelectionRange(first.start.selectionStart, first.start.selectionEnd);
    // The first box waits for a tap on a touch screen, where focus would pop up the on-screen keyboard.
    if (attempt > 0 || first.index > 0 || (first.autoFocus && !isTouchOnly())) el.focus({ preventScroll: true });

    // A goal equal to the start (an undo task) counts only after the box has changed.
    let armed = !matchesGoal(first.start, first.goal);
    // True between a key going down and coming up, so a held key is judged where it stops.
    let held = false;
    /** What the learner has really done in this box so far, as the browser reported it. */
    const used = new Set<EditorAction>();
    // Where the browser does not name the kind of change, an undo cannot be told from typing,
    // so only the result is judged there. Copy, cut and paste are still reported.
    const named = namesChanges();

    const check = () => {
      if (solvedRef.current) return;
      const state = { text: el.value, selectionStart: el.selectionStart, selectionEnd: el.selectionEnd };
      const progress = progressToGoal(state, live.current.goal);
      if (progress !== "done") armed = true;
      const reached = progress === "done" && armed;
      const missing = live.current.taught.filter((a) => !used.has(a) && (named || CLIPBOARD.includes(a)));
      const done = reached && missing.length === 0;
      if (done) {
        solvedRef.current = true;
        setSolved(true);
      }
      setNear(progress === "done" && !reached ? "text" : progress);
      setUnused(reached && !done ? describeActions(missing) : "");
    };

    const onKeyDown = (e: KeyboardEvent) => {
      held = true;
      if (e.isComposing) return;
      if (e.key === "Escape") {
        // Esc always leaves the box, and nothing else on the page reacts to it.
        e.stopPropagation();
        el.blur();
        return;
      }
      if (solvedRef.current) {
        if (e.key === "Enter") {
          e.preventDefault();
          // A key still held from solving the task must not skip past the tick.
          if (!e.repeat) live.current.onLeave(live.current.index, true);
        }
        return;
      }
      const plain = !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey;
      if (e.key === "Tab" && plain && live.current.tabTypes) {
        e.preventDefault();
        typeInto(el, "\t");
      }
    };
    const onKeyUp = () => {
      held = false;
      check();
    };
    const onSelect = () => {
      if (!held) check();
    };
    const onInput = (e: Event) => {
      const action = actionOfInput((e as InputEvent).inputType ?? "");
      if (action) used.add(action);
      check();
    };
    const onClipboard = (e: Event) => {
      used.add(e.type as "copy" | "cut" | "paste");
      // A cut or a paste changes the text, which is judged then. A copy changes nothing.
      if (e.type === "copy") check();
    };
    const onBeforeInput = (e: Event) => {
      // Once solved, the text stays as it is; the cursor can still move.
      if (solvedRef.current) e.preventDefault();
    };
    const onBlur = () => {
      held = false;
    };

    el.addEventListener("keydown", onKeyDown);
    el.addEventListener("keyup", onKeyUp);
    el.addEventListener("input", onInput);
    el.addEventListener("select", onSelect);
    el.addEventListener("click", check);
    el.addEventListener("copy", onClipboard);
    el.addEventListener("cut", onClipboard);
    el.addEventListener("paste", onClipboard);
    el.addEventListener("beforeinput", onBeforeInput);
    el.addEventListener("blur", onBlur);
    return () => {
      el.removeEventListener("keydown", onKeyDown);
      el.removeEventListener("keyup", onKeyUp);
      el.removeEventListener("input", onInput);
      el.removeEventListener("select", onSelect);
      el.removeEventListener("click", check);
      el.removeEventListener("copy", onClipboard);
      el.removeEventListener("cut", onClipboard);
      el.removeEventListener("paste", onClipboard);
      el.removeEventListener("beforeinput", onBeforeInput);
      el.removeEventListener("blur", onBlur);
    };
  }, [attempt]);

  useEffect(() => {
    // The steps open under the buttons, which may be below the edge of the screen.
    if (shown) stepsRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [shown]);

  useEffect(() => {
    // In a low window the lesson's own buttons, "Skip this step" among them, would stand over the way on.
    if (solved || unused !== "") actionsRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [solved, unused]);

  const focusBox = () => boxRef.current?.focus({ preventScroll: true });

  /**
   * Cmd or Alt with a sideways arrow goes back or forward a page when no text
   * box has focus. A learner who presses it with focus on one of the buttons
   * here meant the box, so the key is stopped and focus goes there.
   */
  const keepOnPage = (e: ReactKeyboardEvent) => {
    if (e.target === boxRef.current) return;
    if ((e.metaKey || e.altKey) && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault();
      focusBox();
    }
  };

  const reset = () => {
    solvedRef.current = false;
    setSolved(false);
    setNear("text");
    setUnused("");
    setAttempt((a) => a + 1);
  };

  const toggleSteps = () => {
    setShown((s) => !s);
    // Back to the box, so the keys can be tried straight away.
    focusBox();
  };

  // Worth saying only when the task changes the text: then a right text with a stray cursor is a near miss.
  const nearMiss = !solved && near === "cursor" && start.text !== goal.text;
  const wantsSelection = goal.selectionStart !== goal.selectionEnd;
  const enterKey = isMac ? "Return" : "Enter";

  return (
    <div className="flex flex-col gap-8" onKeyDown={keepOnPage}>
      <div className="flex flex-col gap-5">
        <p className="max-w-2xl text-lg leading-relaxed text-text">{task.explain}</p>
        {chords.length > 0 && <KeyRow chords={chords} label="Keys to use" className={keysReady ? "" : "invisible"} />}
      </div>

      <GoalPreview goal={task.goal} descriptionId={goalId} />

      <div>
        <label htmlFor={boxId} className="text-sm text-sub">
          Practice box
        </label>
        <textarea
          key={attempt}
          ref={boxRef}
          id={boxId}
          defaultValue={start.text}
          rows={rowsFor(start.text, goal.text)}
          wrap="off"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          aria-describedby={`${goalId} ${hintId}`}
          className={`mt-2 block w-full resize-none overflow-x-auto whitespace-pre rounded-theme border bg-surface px-4 py-3 font-mono text-base leading-relaxed text-text caret-caret [tab-size:4] sm:text-lg ${
            solved ? "border-success" : "border-line"
          }`}
        />
        <div className="mt-2 flex flex-wrap items-start justify-between gap-x-6 gap-y-1 text-sm">
          <p id={hintId} className="text-sub">
            {tabTypes && (
              <>
                <Kbd>Tab</Kbd> types a tab in this box.{" "}
              </>
            )}
            Press <Kbd>Esc</Kbd> to leave the box.
          </p>
          <p role="status" aria-live="polite" className="flex min-h-5 items-center">
            {solved && (
              <span className="inline-flex items-center gap-1.5 font-medium text-success">
                <Check aria-hidden="true" className="size-4 shrink-0" />
                Task complete
                <span className="sr-only">
                  . Press {enterKey} for {last ? "the end of the exercise" : "the next task"}.
                </span>
              </span>
            )}
            {nearMiss && (
              <span className="text-main">
                The text is right. Now {wantsSelection ? "select the same part" : "move the cursor to the same place"}.
              </span>
            )}
            {!solved && unused !== "" && (
              <span className="text-main">The text is right. Now use {unused}: press Reset and try again.</span>
            )}
          </p>
        </div>
      </div>

      <div ref={actionsRef} className="flex min-h-10 flex-wrap items-center gap-2">
        {solved ? (
          <>
            <Button key="next" variant="primary" onClick={() => onLeave(index, true)}>
              {last ? "Finish" : "Next task"}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Button>
            <span className="ml-2 text-sm text-sub">
              or press <Kbd>{enterKey}</Kbd>
            </span>
          </>
        ) : (
          <>
            <Button key="reset" variant="secondary" onClick={reset}>
              <RotateCcw aria-hidden="true" className="size-4" />
              Reset
            </Button>
            {steps.length > 0 && (
              <Button variant="secondary" onClick={toggleSteps} aria-expanded={shown} aria-controls={stepsId}>
                <Lightbulb aria-hidden="true" className="size-4" />
                Show me
              </Button>
            )}
            <Button variant="ghost" onClick={() => onLeave(index, false)}>
              <SkipForward aria-hidden="true" className="size-4" />
              Skip
            </Button>
          </>
        )}
      </div>

      <div id={stepsId} ref={stepsRef} aria-live="polite">
        {shown && !solved && steps.length > 0 && (
          <div className="max-w-2xl rounded-theme bg-surface p-5 text-text">
            {steps.length === 1 ? (
              <p>{steps[0]}</p>
            ) : (
              <>
                <p className="text-sm text-sub">Press these in order.</p>
                <ol className="mt-3 flex list-decimal flex-col gap-1.5 pl-5 marker:font-mono marker:text-sub">
                  {steps.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </>
            )}
            <p className="mt-3 text-sm text-sub">Press a key again if once is not enough.</p>
          </div>
        )}
      </div>
    </div>
  );
}
