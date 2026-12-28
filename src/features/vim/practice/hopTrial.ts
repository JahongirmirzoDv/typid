/** A round of Target hop: one text that stays as it is, and the letters to go to. Pure: the times are passed in. */
import { skillsUsed } from "@/content/vim/match";
import type { HopRound } from "@/engine/vim/generate.types";
import { createVim, press, run } from "@/engine/vim/index";
import { formatKeys } from "@/engine/vim/keys";
import { formatMarked } from "@/engine/vim/marked";
import { settled, shortestMove } from "@/engine/vim/solver";
import { keyCost, rate, type Rating } from "@/engine/vim/task";
import type { Pos, VimEvent, VimKey, VimState } from "@/engine/vim/types";
import type { VimTry } from "../types";

/** A place on the way, and the keys that lead to it from the one before. */
export interface Stop {
  keys: string;
  at: Pos;
}

export interface Hop {
  /** Which letter it was, from 0. */
  at: number;
  from: Pos;
  keys: readonly VimKey[];
  /** The short way from the same place; null when none was found. */
  best: readonly VimKey[] | null;
  /** The commands of the short way that were met and are worth another look: those that were not used, or had to be shown. */
  train: readonly string[];
  rating: Rating;
  /** From the letter on the screen to the first key, and from there to the letter. */
  waitMs: number;
  ms: number;
  /** For the notes: the hop as a task. */
  result: VimTry;
}

const same = (a: Pos, b: Pos) => a.line === b.line && a.col === b.col;
const isStill = (s: VimState) => s.mode === "normal" && s.pending === "" && s.prompt === "";

export class HopTrial {
  state: VimState;
  /** The last key would have changed the text, and was taken back. */
  tookBack = false;
  private index = 0;
  private keys: VimKey[] = [];
  private events: VimEvent[] = [];
  private from: Pos;
  /** The last state in which the text was as it should be and nothing was open. */
  private calm: VimState;
  private firstAt: number | null = null;
  private helped = false;
  private best: { to: number; keys: readonly VimKey[] | null } | null = null;

  constructor(
    readonly round: HopRound,
    private readonly met: ReadonlySet<string>,
    private shownAt: number,
  ) {
    this.state = this.calm = createVim(round.start);
    this.from = this.state.cursor;
  }

  get over(): boolean {
    return this.index >= this.round.targets.length;
  }

  get at(): number {
    return this.index;
  }

  get target(): Pos | null {
    return this.round.targets[this.index] ?? null;
  }

  /** Looks for the short way to the letter on the screen. May be called ahead, while the learner is still reading. */
  prepare(): readonly VimKey[] | null {
    if (!this.target) return null;
    if (this.best?.to !== this.index) this.best = { to: this.index, keys: shortestMove(this.state.lines, this.from, this.target, this.met) };
    return this.best.keys;
  }

  /** The short way from where the cursor is now. The hop counts as helped. */
  showWay(): readonly VimKey[] | null {
    if (!this.target) return null;
    this.helped = true;
    this.state = this.calm = settled(this.calm);
    return shortestMove(this.state.lines, this.state.cursor, this.target, this.met);
  }

  /** Returns the hop that this key has ended. */
  press(key: VimKey, now: number): Hop | null {
    const { target } = this;
    if (!target) return null;
    this.firstAt ??= now;
    this.tookBack = false;
    this.keys.push(key);
    const { state, events } = press(this.state, key);
    const typing = state.mode === "insert" || state.mode === "replace" || state.mode === "insert-normal";
    if (typing || state.quit !== null || state.lines.some((line, i) => line !== this.calm.lines[i]) || state.lines.length !== this.calm.lines.length) {
      this.state = this.calm;
      this.tookBack = true;
      return null;
    }
    this.state = state;
    this.events.push(...events);
    if (!isStill(state)) return null;
    this.calm = state;
    return same(state.cursor, target) ? this.end(target, now) : null;
  }

  private end(target: Pos, now: number): Hop {
    const best = this.prepare();
    const start = formatMarked(this.state.lines, this.from);
    const used = skillsUsed(this.events);
    const cost = keyCost({ start }, this.keys);
    const rating = best ? rate(cost, keyCost({ start }, best)) : "par";
    const waitMs = Math.round(this.firstAt! - this.shownAt);
    const ms = Math.round(now - this.firstAt!);
    const keys = this.keys;
    const hop: Hop = {
      at: this.index,
      from: this.from,
      keys,
      best,
      train: best ? this.missed(best, used) : [],
      rating,
      waitMs,
      ms,
      result: {
        task: { say: "", start, goal: formatMarked(this.state.lines, target), best: formatKeys(best ?? keys), skills: [...used] },
        // The short way is one of many, so a longer one is no miss.
        hint: rating === "long" || this.helped ? "prompted" : "unaided",
        reached: true,
        proved: true,
        keys,
        events: this.events,
        helped: this.helped,
        restarts: 0,
        waitMs,
        ms,
      },
    };
    this.index++;
    // The colours of a search belong to the hop that used it. The next short way is looked for from this place alone.
    this.state = this.calm = { ...settled(this.state), searchShown: null };
    this.from = this.state.cursor;
    this.keys = [];
    this.events = [];
    this.firstAt = null;
    this.helped = false;
    this.shownAt = now;
    return hop;
  }

  /** Never the steps: they are what the other moves take the place of. */
  private missed(best: readonly VimKey[], used: ReadonlySet<string>): string[] {
    const { events } = run(createVim({ lines: this.state.lines, cursor: this.from }), formatKeys(best));
    return [...skillsUsed(events)].filter((id) => id !== "hjkl" && this.met.has(id) && (this.helped || !used.has(id)));
  }
}

/** The places the cursor comes to on a way. */
export function stopsOf(lines: readonly string[], from: Pos, keys: readonly VimKey[]): Stop[] {
  const stops: Stop[] = [];
  let state = createVim({ lines, cursor: from });
  let since: VimKey[] = [];
  for (const key of keys) {
    state = press(state, key).state;
    since.push(key);
    if (!isStill(state)) continue;
    stops.push({ keys: formatKeys(since), at: state.cursor });
    since = [];
  }
  return stops;
}
