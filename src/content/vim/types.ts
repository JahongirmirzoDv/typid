/**
 * Contracts of the Vim course: the commands it teaches (`skills.ts`), its stages
 * and units (`units.ts`), and the steps of a lesson (`lessons/*.ts`). The course
 * stands beside the typing course and never counts in its numbers. docs/VIM.md
 * says why each part is there.
 */
import type { Block } from "@/content/curriculum/types";

export type VimStageId =
  | "start"
  | "move"
  | "type"
  | "grammar"
  | "aim"
  | "objects"
  | "search"
  | "visual"
  | "registers"
  | "travel"
  | "shape"
  | "ex"
  | "macros"
  | "master";

export interface VimStage {
  id: VimStageId;
  /** 0-based position in the course. */
  number: number;
  title: string;
  /** One sentence shown on the course map. */
  summary: string;
  /** What a learner can do after it, as a sentence that starts with "You can". */
  after: string;
}

/** How much everyday editing a command is worth. */
export type SkillLevel = "essential" | "common" | "expert";

/** What kind of word a command is in the language of Vim. */
export type SkillKind = "mode" | "move" | "edit" | "operator" | "object" | "search" | "register" | "visual" | "ex" | "macro" | "app";

export interface VimSkill {
  /** Stable for ever: a learner's knowledge is stored under it. */
  id: string;
  /** How it is shown: "ci\"", "f{char}", ":s/old/new/". */
  keys: string;
  /** Keys to press for the finger drill, in key notation (`VimKey`s joined), with a real character for {char}. */
  sample: string;
  /** Two or three words: "Change inside quotes". */
  name: string;
  /** What it does, in one plain sentence. */
  does: string;
  kind: SkillKind;
  level: SkillLevel;
  /** How the engine names it (see `CommandEvent`). Left out for skills that are taught with cards only. */
  match?: readonly SkillMatch[];
  /** Taught with cards and questions only: the practice box does not do it. */
  cards?: true;
  /** A key that some browsers keep for themselves (Ctrl-W closes the tab). Never asked for in a task. */
  browserKey?: true;
  /** For `cards`: the names of commands that the box refuses and explains with this skill's unit. */
  refused?: readonly string[];
  /** The lights it can earn, where it is not all three (see `lightsOf`). */
  lights?: readonly VimLight[];
}

/** Know: can say what it does. Do: reached a goal with it. Choose: used it unasked where it was a good way. */
export type VimLight = "know" | "do" | "choose";

/**
 * All that is given must fit. A command that fits one of a skill's matches is a use of that skill. A `failed` or a
 * `replayed` command is never a use, and an `arg` of null never fits a `line`.
 */
export interface SkillMatch {
  /** One of these operators; `null` for a command without one. Left out: any. */
  operator?: string | null | readonly string[];
  /** One of these names. */
  name?: string | readonly string[];
  /** A special key pressed while typing (`InsertKeyEvent`). */
  insert?: string;
  /** true: only with a count typed. false: only without. */
  counted?: boolean;
  /** true: only when started in one of the Visual modes. false: only when not. */
  visual?: boolean;
  /** Only in a task with a `proof` that the learner's keys also passed. `skillsUsed` leaves these out. */
  proof?: true;
  /** Only when a register was named: a kind of register, or one of them. */
  register?: "named" | "append" | "0" | "_" | "+";
  /** The event's `arg` (the text of a ":" "/" "?" line, the letter after m ` ' q @) must match this. */
  line?: RegExp;
}

/**
 * Text for the practice box. "▮" stands before the character under the cursor, as in
 * "one ▮two". Lines are separated by "\n". Without a ▮ the cursor starts on the first character. In the goal of a
 * task that ends with a selection, "▯" stands before the character at its other end: "one ▯two thre▮e".
 */
export type MarkedText = string;

/** One thing to do in the practice box. The result is judged, never the keys. */
export interface VimTask {
  /**
   * Stable for ever: best scores are stored under it. Every task of a `pool/` file has one: "<stage>-<two or three
   * words>", small letters, numbers and hyphens, at most 60 characters. Tasks in lessons have none.
   */
  id?: string;
  /** What to do, said as a goal and not as keys: "Change the text inside the quotes to bye." */
  say: string;
  start: MarkedText;
  /** The text to reach. With a ▮ the cursor must be there as well. */
  goal: MarkedText;
  /** The mode to end in. Default "normal": an edit is finished when you are back in Normal mode. */
  mode?: "normal" | "insert" | "visual" | "visual-line" | "visual-block";
  /** Registers that must hold a text in the end, for copying tasks. */
  registers?: Readonly<Record<string, string>>;
  /** For tasks that end by leaving Vim. */
  quit?: "saved" | "unsaved";
  /** The changed text must be saved with :w, and Vim still open. */
  saved?: true;
  /** The line that must be the first one in the window, counted from 1 (zz zt zb). */
  top?: number;
  /** Only for commands that leave no trace (no-highlight, show-registers): this skill must also have been used. */
  uses?: string;
  /** A good everyday answer, in key notation: "ci\"bye<Esc>". Real Vim and the engine must both reach the goal with it. */
  best: string;
  /** Other good answers that count as par, when they are as natural and longer by a key or two. */
  also?: readonly string[];
  /** The skills it practises: the ids in `skills.ts`. The first is what the task is about, the others support it. */
  skills: readonly string[];
  /** Said after it is solved with more keys than `best`, or on "Show me": why the short way works. */
  why?: string;
  /** Keys pressed before the learner gets the box, to start in another mode or with a register filled. */
  before?: string;
  /**
   * A second text that the learner's own keys must also turn into its goal, played after the first is reached.
   * It proves that a recording or a pattern is not made for one text only.
   */
  proof?: { start: MarkedText; goal: MarkedText; say: string };
}

/** A bigger text with a list of things to change, in any order. */
export interface VimJob {
  id: string;
  title: string;
  /** "text", or the language of the code for its colours: "javascript", "python", "html", "css". */
  language: string;
  start: MarkedText;
  notes: readonly VimNote[];
  /** The text when every note is done. */
  goal: string;
}

export interface VimNote {
  /** "Rename total to sum everywhere." */
  say: string;
  /** The note is ticked when the text has all of these and none of those. */
  has?: readonly string[];
  gone?: readonly string[];
  /** A good answer that starts where the one of the note before it ended. */
  best: string;
  skills: readonly string[];
}

/** How much of the answer a task shows. */
export type VimHint =
  /** The keys, with the next one lit on the keyboard and its finger named. */
  | "guided"
  /** What to do; the keys on request. */
  | "prompted"
  /** What to do. Asking for the keys counts as a miss. */
  | "unaided";

export interface VimQuestion {
  /** "What does daw do here?", "Which command deletes up to the comma?" */
  ask: string;
  /** Shown in a still box above the choices. */
  text?: MarkedText;
  /** 2 to 4 of them. Commands go in backticks. */
  choices: readonly string[];
  /** Index into `choices`. */
  answer: number;
  /** One or two sentences said after the answer, right or wrong. */
  why: string;
  skills: readonly string[];
  /** Id of the only unit whose cards answer it: it is asked in that unit's checks, and never in a review or for another unit. */
  about?: string;
  /**
   * For a question about what keys do: the keys pressed on `text`, and what is there afterwards. It is checked
   * against real Vim, so the right choice must say the same.
   */
  runs?: { keys: string; gives: MarkedText };
}

/** One caption of a demonstration, shown while its keys are played. */
export interface DemoBeat {
  keys: string;
  say: string;
  /** This beat shows a command that fails on purpose. */
  fails?: true;
}

/** What a card shows: the blocks of the typing course, and those that only this one needs. */
export type VimBlock =
  | Block
  /** Lines to copy as they are, with a button for it. `label` says what they are. */
  | { type: "copy"; label: string; lines: readonly string[] }
  /** One quiet line that leads to another page of this site. */
  | { type: "link"; href: string; text: string }
  /** What is different in other editors with this command, from `elsewhere.ts`. */
  | { type: "elsewhere"; skill: string };

interface VimStepBase {
  /** "<unit>.<n>", from 1. Used for the place kept on this device, never for stored progress. */
  id: string;
  title: string;
  /** One plain sentence telling the learner what to do. */
  instruction: string;
}

export type VimStep =
  /** Something to read, kept to one screen. */
  | (VimStepBase & { kind: "read"; blocks: readonly VimBlock[] })
  /** The box plays a real edit, step by step, with captions. The learner can replay and step it. */
  | (VimStepBase & { kind: "watch"; start: MarkedText; beats: readonly DemoBeat[] })
  /** The command as one movement of the fingers: pressed `times` times, with the keyboard and the hands shown. */
  | (VimStepBase & { kind: "fingers"; skills: readonly string[]; times: number })
  /** Tasks one after another in the practice box. */
  | (VimStepBase & { kind: "do"; hint: VimHint; tasks: readonly VimTask[] })
  /** Questions to answer: read a command, predict a result, pick the right tool. */
  | (VimStepBase & { kind: "ask"; questions: readonly VimQuestion[] })
  /** A bigger text with a list of notes to work through. */
  | (VimStepBase & { kind: "job"; job: VimJob })
  /** The check that makes a unit count as learned: mixed tasks with no help. */
  | (VimStepBase & { kind: "check"; tasks: readonly VimTask[]; questions?: readonly VimQuestion[] });

export type VimUnitKind = "lesson" | "review" | "checkpoint" | "cards" | "exam";

/** A unit as lists show it. Its steps are in `lessons/`. */
export interface VimUnitMeta {
  /** URL slug and storage key: "vim-" and a name. Never changes. */
  id: string;
  stage: VimStageId;
  /** 1-based position in the Vim course. */
  number: number;
  title: string;
  /** One sentence: what the learner gets from it. */
  summary: string;
  kind: VimUnitKind;
  /** Rough time to complete. */
  minutes: number;
  /** The skills first taught here, in order. */
  teaches: readonly string[];
  /** Put in when people had finished the course already. It is not missing for somebody who is past it (`unitsFor`). */
  added?: true;
}

export interface VimUnit extends VimUnitMeta {
  steps: readonly VimStep[];
}

/** What a file in `lessons/` exports for each of its units: the steps without their ids. */
export type VimStepDraft = VimStep extends infer S ? (S extends VimStep ? Omit<S, "id"> : never) : never;
export type VimLessons = Readonly<Record<string, readonly VimStepDraft[]>>;

/** What a file in `pool/` exports: more for its stage, on texts the lessons do not use. */
export interface VimPool {
  tasks: readonly (VimTask & { id: string })[];
  questions: readonly VimQuestion[];
}

/** Percent of a check's tasks and questions right, for one, two and three stars. */
export const VIM_STARS = { one: 70, two: 85, three: 100 } as const;
