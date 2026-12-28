/** What the practice box takes and gives, for the lesson player, the practice player and the pages that show a box. */
import type { DemoBeat, MarkedText, VimHint, VimSkill, VimTask } from "@/content/vim/types";
import type { Advice } from "@/engine/vim/coach.types";
import type { Mode, Pressed, VimEvent, VimKey, VimState } from "@/engine/vim/types";

/** One try at a task, from the moment it is on screen or started again until it is reached or skipped. */
export interface VimTry {
  task: VimTask;
  hint: VimHint;
  /** False when the learner skipped it. */
  reached: boolean;
  /** False when the task has a `proof` and these keys did not reach its goal. */
  proved: boolean;
  /** Every key since the start of the task or the last "Start again". `task.before` is not in it. */
  keys: readonly VimKey[];
  events: readonly VimEvent[];
  /** The keys were on screen: guided, or asked for before the goal was reached. */
  helped: boolean;
  restarts: number;
  /** The command that the learner was asked to use this time (`VimBoxProps.aim`). Not there in a try of their own. */
  asked?: string;
  /** From the task on screen to the first key, and from the first key to the end, in ms. */
  waitMs: number;
  ms: number;
}

/** Reached at once, by oneself. */
export function isFirstTry(t: VimTry): boolean {
  return t.reached && t.proved && !t.helped && t.restarts === 0;
}

export interface VimBoxProps {
  task: VimTask;
  hint: VimHint;
  /** Part of a check: only the first try counts. */
  check?: boolean;
  /** Take the focus when the task appears. */
  autoFocus?: boolean;
  /** Ids of the commands the learner has met: modes outside them are explained as "you learn this later". */
  met?: ReadonlySet<string>;
  /** What the coach says about this try, shown under the box once the goal is reached. */
  advice?: Advice | null;
  /** The command the task is about, when this try was done without it: the box asks for one more with it, once. */
  aim?: Pick<VimSkill, "id" | "keys" | "name"> | null;
  /** Shown when the goal is reached: "Next", "See your result". */
  nextLabel?: string;
  /** Once for each try, in the same turn as the key that ended it. Doing it again gives another one. */
  onTry(result: VimTry): void;
  onNext(): void;
}

/** A box with no goal, for trying commands out and for the Free box. */
export interface VimFreeBoxProps {
  start: MarkedText;
  autoFocus?: boolean;
  met?: ReadonlySet<string>;
  /** After every key, with the state before it. */
  onKey?(key: VimKey, pressed: Pressed, before: VimState): void;
  /** The text is as it was at the start again, because the learner asked for it. */
  onRestart?(): void;
}

/** A text that nothing can change: beside a question, for its choices, and for a goal. */
export interface VimStillProps {
  text: MarkedText;
  /** Another text to compare it with: the places that differ are marked. */
  against?: MarkedText;
  label?: string;
  size?: "sm" | "md";
  /** The mode it is in: a selection of lines or a box is drawn so, and in Insert mode the cursor is a line. */
  mode?: VimTask["mode"];
}

/** Keys as caps, in the order they are pressed: "ci\"new<Esc>". */
export interface VimKeysProps {
  keys: string | readonly VimKey[];
  /** The one to press next; those before it are done. Left out: all alike. */
  next?: number;
  size?: "sm" | "md";
  /** The mode in which the first is pressed. Default normal: in "insert" the first letters are typed text. */
  from?: Mode;
}

/** Plays keys and takes none: the watch steps, and the short way after a task. */
export interface VimPlayerProps {
  start: MarkedText;
  /** Keys pressed before it begins, as `VimTask.before`. */
  before?: string;
  beats: readonly DemoBeat[];
  /** Start without being asked. Never does when the system asks for less motion. */
  autoPlay?: boolean;
  onEnd?(): void;
}
