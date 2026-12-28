/** Say it: one command in plain words, and whether some keys are what was meant. */
import { SCENES } from "@/content/vim/scenes";
import type { Rng } from "@/engine/rng";
import type { SayItem } from "../generate.types";
import { createVim, type Pos, type VimKey, type VimState } from "../index";
import { TRIES, begin, crop, firstOf, mark, places, play, sameLines, spotAt, type Met, type Played, type Spot } from "./common";
import { sentenceKeys, sentenceSay, sentencesFor, type Room } from "./grammar";
import { loneFor } from "./lone";
import { movesFor } from "./moves";

const SIZE: Readonly<Record<Room, number>> = { line: 2, lines: 5, whole: 12 };

const samePos = (a: Pos | null | undefined, b: Pos | null | undefined): boolean => (!a && !b) || (!!a && !!b && a.line === b.line && a.col === b.col);

function sameSlots(a: VimState, b: VimState): boolean {
  const names = new Set([...Object.keys(a.registers), ...Object.keys(b.registers)].filter((name) => /^["0-9a-z+-]$/.test(name)));
  return [...names].every((name) => (a.registers[name]?.text ?? "") === (b.registers[name]?.text ?? "") && (a.registers[name]?.kind ?? "char") === (b.registers[name]?.kind ?? "char"));
}
function sameMarks(a: VimState, b: VimState): boolean {
  const names = new Set([...Object.keys(a.marks), ...Object.keys(b.marks)].filter((name) => /^[a-z]$/.test(name)));
  return [...names].every((name) => samePos(a.marks[name], b.marks[name]));
}

/** Text, cursor, mode and slots, and what else a command can leave behind. */
function sameEnd(a: VimState, b: VimState): boolean {
  return (
    sameLines(a.lines, b.lines) && samePos(a.cursor, b.cursor) && a.mode === b.mode && samePos(a.anchor, b.anchor) && a.blockToEnd === b.blockToEnd && a.recording === b.recording &&
    a.quit === b.quit && a.modified === b.modified && a.pending === b.pending && a.prompt === b.prompt && sameSlots(a, b) && sameMarks(a, b)
  );
}
/** What only shows on the screen. It counts for commands that do nothing else (zz, :noh, :reg). */
const sameView = (a: VimState, b: VimState): boolean => a.top === b.top && a.searchShown === b.searchShown && a.output.length > 0 === b.output.length > 0;

function sameResult(from: VimState, meant: VimState, got: VimState): boolean {
  return sameEnd(meant, got) && (!sameEnd(from, meant) || sameView(meant, got));
}

/** Whether these keys leave the box as the command that was asked for does. */
export function isSaid(item: SayItem, keys: readonly VimKey[]): boolean {
  const from = begin(item);
  const got = play(from, keys);
  return got.state.pending === "" && got.state.prompt === "" && sameResult(from, play(from, item.best).state, got.state);
}

/** Whether a command does something here, and something else than those it could be taken for. */
function tellsApart(from: VimState, keys: string, apart: readonly string[]): Played | null {
  const meant = play(from, keys);
  if (!meant.fine || (sameEnd(from, meant.state) && sameView(from, meant.state))) return null;
  return apart.some((other) => sameResult(from, meant.state, play(from, other).state)) ? null : meant;
}

/** A place in one of the texts where `find` has something to say. */
export function findSpot<T>(rng: Rng, room: Room, find: (spot: Spot) => T | null, size = SIZE[room]): { spot: Spot; found: T } | null {
  return firstOf(TRIES, () => {
    const lines = crop(rng, rng.pick(SCENES), size);
    for (const pos of places(rng, lines).slice(0, 30)) {
      const spot = spotAt(lines, pos);
      const found = find(spot);
      if (found !== null) return { spot, found };
    }
    return null;
  });
}

const atSpot = (s: Spot): VimState => createVim({ lines: s.lines, cursor: { line: s.line, col: s.col } });

function sentence(rng: Rng, met: Met): SayItem | null {
  const all = sentencesFor(met);
  if (all.length === 0) return null;
  // First the action and then the thing, or the many things that go with d would fill the round.
  const actions = [...new Set(all.map((s) => s.action))];
  const action = rng.weighted(actions, actions.map((a) => a.weight));
  const { target, skills } = rng.pick(all.filter((s) => s.action === action));
  const made = findSpot(rng, target.room, (spot) => {
    const aim = target.find(spot, rng);
    // A blank has no capital, so with and without the space is the same there. Lines move as a whole, wherever a move ends.
    const same = action.keys.startsWith("g") ? /^\d*[ia]/ : "<>".includes(action.keys) ? /^(?!\d*line|[jk]$|[ia][p{])/ : /^$/;
    const apart = aim?.apart.filter((keys) => !same.test(keys)) ?? [];
    const done = aim && tellsApart(atSpot(spot), sentenceKeys(action.keys, aim.keys), apart.map((keys) => sentenceKeys(action.keys, keys)));
    return done && (action.keys === "y" || !sameLines(done.state.lines, spot.lines)) ? aim : null;
  });
  return made && { say: sentenceSay(action, made.found), start: mark(atSpot(made.spot)), best: sentenceKeys(action.keys, made.found.keys), skills };
}

function move(rng: Rng, met: Met): SayItem | null {
  const all = movesFor(met);
  if (all.length === 0) return null;
  const { move, skills } = rng.pick(all);
  const made = findSpot(rng, move.room, (spot) => {
    const go = move.find(spot, rng);
    return go && tellsApart(atSpot(spot), go.keys, go.apart) ? go : null;
  });
  return made && { say: made.found.say, start: mark(atSpot(made.spot)), best: made.found.keys, skills };
}

function alone(rng: Rng, met: Met): SayItem | null {
  const all = loneFor(met);
  if (all.length === 0) return null;
  const { make, skills } = rng.pick(all);
  return firstOf(TRIES, () => {
    const a = make(rng);
    if (!a) return null;
    const item: SayItem = { say: a.say, start: mark({ lines: a.lines, cursor: a.cursor }), best: a.keys, skills, ...(a.before ? { before: a.before } : {}) };
    return tellsApart(begin(item), a.keys, a.apart ?? []) ? item : null;
  });
}

/** One command to say in keys: a sentence of an action and a thing, a move, or a command that stands alone. */
export function makeSay(rng: Rng, met: Met): SayItem | null {
  // Somebody who has met one sentence should not get it every other time.
  const weights = [Math.min(5, sentencesFor(met).length), Math.min(2, movesFor(met).length), Math.min(4, loneFor(met).length)];
  if (weights.every((w) => w === 0)) return null;
  return firstOf(12, () => rng.weighted([sentence, move, alone], weights)(rng, met));
}

