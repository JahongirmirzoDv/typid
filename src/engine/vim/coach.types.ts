/** What the coach says. The ids of habits are in `src/content/vim/habits.ts`. */
import type { VimKey } from "./types";

/** A slow way seen in a try. */
export interface Habit {
  /** Id in `VIM_HABITS`. */
  id: string;
  /** The keys that showed it. */
  keys: readonly VimKey[];
}

export interface Advice {
  kind: "habit" | "shorter";
  /** Id in `VIM_HABITS`, for a habit. */
  habit?: string;
  /** The shorter way for this task, in key notation. */
  keys: string;
  /** One or two plain sentences: what was seen and what to do. */
  say: string;
}
