/**
 * Contracts for the course. `units.ts` holds the hand-written definitions,
 * `build.ts` expands each into concrete steps (with generated text), and the
 * lesson player in `src/features/learn/` runs those steps.
 */
import type { Finger } from "@/content/types";
import type { OnError, Token } from "@/engine/types";

export type StageId =
  | "keyboard"
  | "home"
  | "top"
  | "bottom"
  | "capitals"
  | "editing"
  | "fluency"
  | "numbers"
  | "symbols"
  | "code"
  | "numpad"
  | "mastery";

export interface Stage {
  id: StageId;
  /** 0-based position in the course. */
  number: number;
  title: string;
  /** One sentence shown on the course map. */
  summary: string;
  /** True for the core path every learner takes (stages 0 to 4). */
  core: boolean;
}

/**
 * How much the on-screen keyboard gives away during a step.
 * - `full`: next key lit and its finger shown.
 * - `finger`: only the finger is shown.
 * - `blank`: keyboard drawn with no letters and nothing lit.
 * - `hidden`: no keyboard at all.
 * - `auto`: use each key's own hint level from the learner's mastery data.
 */
export type HintMode = "full" | "finger" | "blank" | "hidden" | "auto";

/** One block of an explanation card. */
export type Block =
  | { type: "p"; text: string }
  | { type: "tip"; text: string }
  | { type: "list"; items: string[] }
  /** A keyboard picture. `highlight` holds KeyboardEvent codes. */
  | { type: "keyboard"; highlight: string[]; caption?: string; fingerColors?: boolean; blank?: boolean }
  | { type: "hands"; highlight: Finger[]; caption?: string }
  /** A row of keycaps, e.g. ["Ctrl", "C"]. */
  | { type: "keys"; keys: string[] };

interface StepBase {
  /** Unique within the course, e.g. "home-fj.3". Lesson progress is stored under it. */
  id: string;
  title: string;
  /** One plain sentence telling the learner what to do. */
  instruction: string;
}

/** Explanation to read; nothing to type. */
export interface ReadStep extends StepBase {
  kind: "read";
  blocks: Block[];
}

/** Meet a new key: see where it is and which finger presses it, then press it a few times. Unscored. */
export interface MeetStep extends StepBase {
  kind: "meet";
  /** The character being introduced. */
  key: string;
  presses: number;
}

/** Press physical keys one at a time as they light up (home-row walk, Esc, arrows). Unscored. */
export interface PressStep extends StepBase {
  kind: "press";
  /** KeyboardEvent codes, in order. */
  codes: string[];
}

export type TypePurpose =
  | "warmup"
  | "reach"
  | "hintsOff"
  | "tellApart"
  | "mixed"
  | "words"
  | "phrases"
  | "sentences"
  | "drill"
  | "text"
  | "code"
  | "quiz"
  | "test";

/** Something to type on the typing surface. */
export interface TypeStep extends StepBase {
  kind: "type";
  purpose: TypePurpose;
  tokens: Token[];
  hint: HintMode;
  /** True when this step counts towards the unit's stars. */
  scored: boolean;
  onError: OnError;
  /** Visible lines of text. */
  lines: number;
  /** For timed checkpoints: stop after this many seconds instead of at the end of the text. */
  seconds?: number;
  /**
   * Check that capitals and symbols are typed with the Shift key of the opposite hand.
   * `build.ts` turns it on for every step with a character that needs Shift.
   */
  shiftCheck?: boolean;
  /** The characters this step is mainly about. */
  focus: string[];
}

/** On a keyboard with no letters, click where each key lives. */
export interface PlaceStep extends StepBase {
  kind: "place";
  keys: string[];
}

/** On a picture of two hands, pick the finger that presses each key. */
export interface FingerStep extends StepBase {
  kind: "finger";
  keys: string[];
}

/**
 * The key check that makes a unit count as learned: for each new key, place it
 * on a blank keyboard, pick its finger, then type it with no hints.
 */
export interface CheckStep extends StepBase {
  kind: "check";
  keys: string[];
  tokens: Token[];
}

/**
 * A task in the practice editor (editing-keys stage).
 * In `start` and `goal`, "|" marks the cursor and "[" … "]" a selection.
 */
export interface EditorTask {
  start: string;
  goal: string;
  /** Keycap labels for the keys being taught; "Mod" stands for Ctrl (PC) or Cmd (Mac). */
  keys: string[];
  /** When and why to use them, in beginner language. */
  explain: string;
}

export interface EditorStep extends StepBase {
  kind: "editor";
  tasks: EditorTask[];
}

export type Step = ReadStep | MeetStep | PressStep | TypeStep | PlaceStep | FingerStep | CheckStep | EditorStep;

export type UnitKind = "intro" | "keys" | "review" | "checkpoint" | "skill" | "editing";

/** A unit as the lesson player receives it: definition plus generated steps. */
export interface Unit {
  /** URL slug, e.g. "home-fj". */
  id: string;
  stage: StageId;
  /** 1-based position in the whole course. */
  number: number;
  title: string;
  summary: string;
  kind: UnitKind;
  /** Characters first taught in this unit. */
  newKeys: string[];
  /** Every character taught up to and including this unit. */
  knownKeys: string[];
  /** Speed goal in WPM for three stars; null before the Fluency stage. */
  speedGoal: number | null;
  /** Rough time to complete, in minutes. */
  minutes: number;
  /** For a US keyboard. `unitFor` gives them for another one. */
  steps: Step[];
  /** The steps that read differently on a UK keyboard, under the same ids. Left out when there are none. */
  uk?: Step[];
}

/** Accuracy needed for one, two and three stars. */
export const STAR_ACCURACY = { one: 90, two: 95, three: 98 } as const;
