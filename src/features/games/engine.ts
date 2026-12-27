/**
 * Runs a game model: owns its state, steps it once per animation frame,
 * feeds it key presses, and tells views when to draw. It knows nothing about
 * any particular game or about React; `useEngine` is the React side.
 */
import { createRng, type Rng } from "@/engine/rng";
import type { GameTally } from "./run";

/** Every game state says what happened in the latest call. */
export interface BaseState {
  events: readonly { type: string }[];
}

/** A game model with its randomness and settings already bound, as the engine runs it. */
export interface GameDef<S extends BaseState> {
  create(rng: Rng): S;
  step(state: S, dtMs: number, rng: Rng): S;
  key(state: S, ch: string): S;
  isOver(state: S): boolean;
  score(state: S): number;
  /** Keys and time, for the saved round. */
  tally(state: S): GameTally;
  /** Which board the score goes on, for games with more than one. */
  board?: string;
  /** Details saved with the score. */
  info?(state: S): Record<string, string | number>;
  /** A few numbers for the result screen. */
  facts?(state: S): { label: string; value: string }[];
  /** The line above the score on the result screen. */
  headline?(state: S): string;
}

export type Phase = "start" | "playing" | "paused" | "over";

export interface Frame {
  /** `performance.now()` at the frame. */
  now: number;
  /** Game time that passed since the last frame; 0 for a redraw. */
  dtMs: number;
  playing: boolean;
}

export type Draw<S> = (state: S, frame: Frame) => void;
export type EventListener<S extends BaseState> = (events: S["events"], state: S, now: number) => void;

/** Told when a round is over, with the game it was played with: that one knows its score. */
export type OnOver<S extends BaseState> = (state: S, def: GameDef<S>) => void;

export interface EngineOptions {
  now?(): number;
  requestFrame?(fn: () => void): number;
  cancelFrame?(id: number): void;
  /** A seed for a new game. */
  seed?(): number;
}

/** A longer gap than this between two frames (a stalled tab) counts as this much game time. */
export const MAX_STEP_MS = 100;

export class GameEngine<S extends BaseState> {
  /** The game of the round that was started last. */
  private def: GameDef<S> | null = null;
  /** The game of the next round. */
  private next: GameDef<S> | null = null;
  private state: S | null = null;
  private rng: Rng = createRng(0);
  private phase: Phase = "start";
  private last = 0;
  private raf: number | null = null;
  private onOver: OnOver<S> | null = null;
  private readonly draws = new Set<Draw<S>>();
  private readonly eventSubs = new Set<EventListener<S>>();
  private readonly phaseSubs = new Set<() => void>();

  private readonly now: () => number;
  private readonly requestFrame: (fn: () => void) => number;
  private readonly cancelFrame: (id: number) => void;
  private readonly seed: () => number;

  constructor(options: EngineOptions = {}) {
    this.now = options.now ?? (() => performance.now());
    this.requestFrame = options.requestFrame ?? ((fn) => requestAnimationFrame(fn));
    this.cancelFrame = options.cancelFrame ?? ((id) => cancelAnimationFrame(id));
    this.seed = options.seed ?? (() => (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0);
  }

  /**
   * The game to run, from the next round on. It can change at any time, when a
   * letter that was learned on another device arrives: a round in progress is
   * played to its end with the game it began with.
   */
  setDef(def: GameDef<S> | null): void {
    this.next = def;
  }

  /** The game of the round in progress; `null` when there is none. */
  inPlay(): GameDef<S> | null {
    return this.phase === "playing" || this.phase === "paused" ? this.def : null;
  }

  setOnOver(fn: OnOver<S> | null): void {
    this.onOver = fn;
  }

  getPhase = (): Phase => this.phase;

  /** For `useSyncExternalStore`: called whenever the phase changes. */
  subscribe = (fn: () => void): (() => void) => {
    this.phaseSubs.add(fn);
    return () => this.phaseSubs.delete(fn);
  };

  /** The state being played, or `null` on the start screen. */
  current(): S | null {
    return this.state;
  }

  /** Starts a new round, from the start screen or from the result. */
  start(): void {
    if (!this.next) return;
    this.def = this.next;
    this.stopFrames();
    this.rng = createRng(this.seed());
    this.state = this.def.create(this.rng);
    this.last = this.now();
    this.setPhase("playing");
    this.paint(0);
    this.schedule();
  }

  pause(): void {
    if (this.phase !== "playing") return;
    this.stopFrames();
    this.setPhase("paused");
    this.paint(0);
  }

  resume(): void {
    if (this.phase !== "paused") return;
    this.last = this.now();
    this.setPhase("playing");
    this.paint(0);
    this.schedule();
  }

  /** Drops the round and goes back to the start screen. */
  quit(): void {
    this.stopFrames();
    this.state = null;
    this.setPhase("start");
  }

  /** One key press. Ignored unless a round is being played. */
  key(ch: string): void {
    if (this.phase !== "playing" || !this.def) return;
    // Time first, so the key lands at the moment it was pressed, not at the last frame.
    this.advance();
    if (this.phase !== "playing" || !this.state) return;
    this.apply(this.def.key(this.state, ch));
  }

  /** Registers a draw function. It runs at once if there is something to draw, then on every frame. */
  onDraw(fn: Draw<S>): () => void {
    this.draws.add(fn);
    if (this.state) fn(this.state, { now: this.now(), dtMs: 0, playing: this.phase === "playing" });
    return () => this.draws.delete(fn);
  }

  /** Registers a listener for what a step or key press reported. */
  onEvents(fn: EventListener<S>): () => void {
    this.eventSubs.add(fn);
    return () => this.eventSubs.delete(fn);
  }

  /** Draws the current state again, after a resize or a theme change. */
  redraw(): void {
    this.paint(0);
  }

  destroy(): void {
    this.stopFrames();
    this.draws.clear();
    this.eventSubs.clear();
    this.phaseSubs.clear();
    this.onOver = null;
  }

  private setPhase(phase: Phase): void {
    if (phase === this.phase) return;
    this.phase = phase;
    for (const fn of [...this.phaseSubs]) fn();
  }

  private schedule(): void {
    if (this.raf !== null || this.phase !== "playing") return;
    this.raf = this.requestFrame(this.frame);
  }

  private stopFrames(): void {
    if (this.raf !== null) this.cancelFrame(this.raf);
    this.raf = null;
  }

  private frame = (): void => {
    this.raf = null;
    if (this.phase !== "playing") return;
    const dt = this.advance();
    if (this.phase !== "playing") return;
    this.paint(dt);
    this.schedule();
  };

  /** Steps the game by the time since the last step and returns that time. */
  private advance(): number {
    if (!this.def || !this.state) return 0;
    const now = this.now();
    const dt = Math.min(MAX_STEP_MS, Math.max(0, now - this.last));
    this.last = Math.max(this.last, now);
    this.apply(this.def.step(this.state, dt, this.rng));
    return dt;
  }

  private apply(next: S): void {
    this.state = next;
    if (next.events.length > 0) {
      const now = this.now();
      for (const fn of [...this.eventSubs]) fn(next.events, next, now);
    }
    if (this.def?.isOver(next)) this.finish(next, this.def);
  }

  private finish(state: S, def: GameDef<S>): void {
    this.stopFrames();
    this.setPhase("over");
    this.paint(0);
    this.onOver?.(state, def);
  }

  private paint(dtMs: number): void {
    if (!this.state) return;
    const frame: Frame = { now: this.now(), dtMs, playing: this.phase === "playing" };
    for (const fn of [...this.draws]) fn(this.state, frame);
  }
}
