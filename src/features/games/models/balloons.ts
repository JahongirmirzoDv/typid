/**
 * Balloon Pop: single characters float up, and typing one pops it. Pure model;
 * the view only draws it.
 *
 * Positions are fractions: `x` is how far across the free width a balloon sits
 * (0 left, 1 right) and `y` how far it has risen (0 bottom, 1 the top edge).
 */
import type { Rng } from "@/engine/rng";
import { isBlank } from "./shared";

export const BALLOONS = {
  lives: 5,
  /** A pop scores this times the streak. */
  points: 10,
  /** Time for a balloon of average speed to rise from bottom to top. */
  riseMs: 9000,
  /** Balloons per second at the start and in the end. */
  startRate: 1,
  endRate: 3,
  /** How long the spawn rate takes to climb from the first to the second. */
  rampMs: 120_000,
  digitsFromMs: 30_000,
  symbolsFromMs: 60_000,
  /** Pause before the first balloon. */
  firstSpawnMs: 500,
} as const;

/** Balloons rise at 85% to 115% of the average speed, so they do not move as one row. */
const SPEED_SPREAD = 0.3;
/** How often each kind of character is chosen, when it is in play. */
const SHARE = { letters: 0.6, digits: 0.2, symbols: 0.2 } as const;

export interface BalloonsConfig {
  /** The lower-case letters the learner may be asked to type. */
  letters: readonly string[];
  /** Digits that were taught; empty leaves digits out. */
  digits: readonly string[];
  /** Symbols and punctuation that were taught; empty leaves them out. */
  symbols: readonly string[];
}

export interface Balloon {
  id: number;
  ch: string;
  x: number;
  y: number;
  /** Rise per millisecond, as a fraction of the height. */
  speed: number;
}

export type BalloonsEvent =
  | { type: "spawn"; id: number; ch: string }
  | { type: "pop"; id: number; ch: string; x: number; y: number; points: number }
  | { type: "wrong" }
  | { type: "escape"; id: number; ch: string; x: number }
  | { type: "over" };

export interface BalloonsState {
  status: "playing" | "over";
  config: BalloonsConfig;
  balloons: readonly Balloon[];
  score: number;
  /** Pops in a row without a wrong key or an escaped balloon. */
  streak: number;
  bestStreak: number;
  lives: number;
  popped: number;
  mistakes: number;
  escaped: number;
  spawnInMs: number;
  elapsedMs: number;
  nextId: number;
  /** What happened in the latest call, for sounds and effects. */
  events: readonly BalloonsEvent[];
}

/** Balloons per second after `elapsedMs` of play: 1 at the start, 3 from two minutes on. */
export function spawnRate(elapsedMs: number): number {
  const t = Math.max(0, Math.min(1, elapsedMs / BALLOONS.rampMs));
  return BALLOONS.startRate + (BALLOONS.endRate - BALLOONS.startRate) * t;
}

interface Group {
  chars: readonly string[];
  share: number;
}

/** The kinds of character in play after `elapsedMs`: letters first, then digits, then symbols. */
function groupsAt(config: BalloonsConfig, elapsedMs: number): Group[] {
  const groups: Group[] = [{ chars: config.letters, share: SHARE.letters }];
  if (elapsedMs >= BALLOONS.digitsFromMs) groups.push({ chars: config.digits, share: SHARE.digits });
  if (elapsedMs >= BALLOONS.symbolsFromMs) groups.push({ chars: config.symbols, share: SHARE.symbols });
  return groups.filter((g) => g.chars.length > 0);
}

/** Every character a balloon can carry after `elapsedMs` of play. */
export function charsAt(config: BalloonsConfig, elapsedMs: number): string[] {
  return groupsAt(config, elapsedMs).flatMap((g) => g.chars);
}

export function createBalloons(config: BalloonsConfig, _rng?: Rng): BalloonsState {
  return {
    status: "playing",
    config: {
      letters: config.letters.filter((c) => c.length === 1 && !isBlank(c)),
      digits: config.digits.filter((c) => c.length === 1 && !isBlank(c)),
      symbols: config.symbols.filter((c) => c.length === 1 && !isBlank(c)),
    },
    balloons: [],
    score: 0,
    streak: 0,
    bestStreak: 0,
    lives: BALLOONS.lives,
    popped: 0,
    mistakes: 0,
    escaped: 0,
    spawnInMs: BALLOONS.firstSpawnMs,
    elapsedMs: 0,
    nextId: 1,
    events: [],
  };
}

/** A character for a new balloon, one that is not in the air already where that is possible. */
function pickChar(config: BalloonsConfig, elapsedMs: number, inAir: ReadonlySet<string>, rng: Rng): string | null {
  const groups = groupsAt(config, elapsedMs);
  if (groups.length === 0) return null;
  const group = rng.weighted(groups, groups.map((g) => g.share));
  const fresh = group.chars.filter((c) => !inAir.has(c));
  return rng.pick(fresh.length > 0 ? fresh : group.chars);
}

/** Moves time on: balloons rise, one may escape, and new ones appear. */
export function stepBalloons(state: BalloonsState, dtMs: number, rng: Rng): BalloonsState {
  if (state.status === "over") return state.events.length === 0 ? state : { ...state, events: [] };
  const dt = Math.max(0, dtMs);
  const elapsedMs = state.elapsedMs + dt;
  const events: BalloonsEvent[] = [];

  let { lives, streak, escaped, nextId } = state;
  const balloons: Balloon[] = [];
  for (const b of state.balloons) {
    const y = b.y + b.speed * dt;
    if (y < 1 || lives <= 0) {
      balloons.push(y === b.y ? b : { ...b, y });
      continue;
    }
    lives--;
    escaped++;
    streak = 0;
    events.push({ type: "escape", id: b.id, ch: b.ch, x: b.x });
  }

  const base = { ...state, elapsedMs, balloons, lives, streak, escaped };
  if (lives <= 0) {
    events.push({ type: "over" });
    return { ...base, status: "over", events };
  }

  let spawnInMs = state.spawnInMs - dt;
  while (spawnInMs <= 0) {
    const ch = pickChar(state.config, elapsedMs, new Set(balloons.map((b) => b.ch)), rng);
    spawnInMs += 1000 / spawnRate(elapsedMs);
    if (ch === null) continue;
    const speed = (1 - SPEED_SPREAD / 2 + SPEED_SPREAD * rng.next()) / BALLOONS.riseMs;
    const balloon: Balloon = { id: nextId++, ch, x: rng.next(), y: 0, speed };
    balloons.push(balloon);
    events.push({ type: "spawn", id: balloon.id, ch });
  }

  return { ...base, nextId, spawnInMs, events };
}

/** One key press: pops the highest balloon carrying that character. */
export function keyBalloons(state: BalloonsState, ch: string): BalloonsState {
  if (state.status === "over" || isBlank(ch)) return state.events.length === 0 ? state : { ...state, events: [] };

  let hit: Balloon | undefined;
  for (const b of state.balloons) if (b.ch === ch && (!hit || b.y > hit.y)) hit = b;
  if (!hit) return { ...state, streak: 0, mistakes: state.mistakes + 1, events: [{ type: "wrong" }] };

  const popped = hit;
  const streak = state.streak + 1;
  const points = BALLOONS.points * streak;
  return {
    ...state,
    balloons: state.balloons.filter((b) => b.id !== popped.id),
    score: state.score + points,
    streak,
    bestStreak: Math.max(state.bestStreak, streak),
    popped: state.popped + 1,
    events: [{ type: "pop", id: popped.id, ch: popped.ch, x: popped.x, y: popped.y, points }],
  };
}
