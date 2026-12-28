/**
 * What the makers of practice give (`generate.ts`). Everything comes from an `Rng` and the commands the learner has
 * met, so a round never runs out and the same seed gives the same round.
 */
import type { MarkedText, VimTask } from "@/content/vim/types";
import type { Pos } from "./types";

/** Target hop: one text and the places to be, one after another. */
export interface HopRound {
  start: MarkedText;
  targets: readonly Pos[];
}

/** Say it: a command said in words. The learner presses only the command, on a text that stands beside it. */
export interface SayItem {
  /** "Change the text inside the quotes." */
  say: string;
  start: MarkedText;
  /** Keys pressed before the learner gets the box, as in `VimTask`: `startTask(item)` gives the state to show. */
  before?: string;
  /** The command alone: "ci\"". Right is everything that leaves the same text, cursor, mode and slots. */
  best: string;
  skills: readonly string[];
}

/** What does it do?: keys and a text, and what is there afterwards. */
export interface PredictItem {
  start: MarkedText;
  keys: string;
  /** Three or four texts with the cursor marked, all different. The wrong ones are what near commands would do. */
  choices: readonly MarkedText[];
  answer: number;
  /** One sentence that names the parts: "d: delete. aw: a word and its space." */
  why: string;
  skills: readonly string[];
}

/** Drop the slow way: a long answer is played, and the learner finds the short one. */
export interface SlowItem {
  /** Id in `VIM_HABITS`. */
  habit: string;
  /** Its `best` is the short way. */
  task: VimTask;
  /** The slow keys that reach the same goal. */
  slow: string;
}
