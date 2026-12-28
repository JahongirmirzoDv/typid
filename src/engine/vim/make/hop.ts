/** Target hop: places to be in one text, one after another. */
import { SCENES } from "@/content/vim/scenes";
import type { Rng } from "@/engine/rng";
import type { HopRound } from "../generate.types";
import { createVim, type Pos } from "../index";
import { shortestMove, weigh } from "../solver";
import { mark, wordStarts, type Met } from "./common";

/** Moves that are worth more than steps. Without one of them there is nothing to train here. */
const JUMPS = [
  "word-forward", "word-back", "word-end", "line-start", "line-text", "line-end", "big-words", "file-ends", "go-to-line", "paragraph-move", "search", "half-page", "find", "till", "find-back", "match-pair", "star", "screen-lines",
];
/** Fewer keys of steps than this is no way at all. */
const FAR = 3;

/** Kinds of places that a person aims at. */
const KINDS: readonly { weight: number; places(lines: readonly string[]): Pos[] }[] = [
  { weight: 5, places: wordStarts },
  { weight: 2, places: (lines) => all(lines, /[A-Za-z]{3,}/g, (m) => m.index + m[0].length - 1) },
  { weight: 2, places: (lines) => all(lines, /[()[\]{}]/g, (m) => m.index) },
  { weight: 1, places: (lines) => all(lines, /[,;:.="](?=.)/g, (m) => m.index) },
  { weight: 2, places: (lines) => lines.flatMap((row, line) => (row.length > 1 ? [{ line, col: row.length - 1 }] : [])) },
  { weight: 1, places: (lines) => lines.flatMap((row, line) => (row === "" ? [] : [{ line, col: row.search(/\S/) }])) },
  // A letter in the middle of a word.
  { weight: 2, places: (lines) => all(lines, /[A-Za-z]{5,}/g, (m) => m.index + Math.floor(m[0].length / 2)) },
];

function all(lines: readonly string[], what: RegExp, col: (m: RegExpMatchArray & { index: number }) => number): Pos[] {
  return lines.flatMap((row, line) => Array.from(row.matchAll(what), (m) => ({ line, col: col(m as RegExpMatchArray & { index: number }) })));
}

/** One text and `hops` places in it, each a few steps from the one before, where the moves of `met` save keys. */
export function makeHop(rng: Rng, met: Met, hops: number): HopRound | null {
  if (!met.has("hjkl") || !JUMPS.some((id) => met.has(id))) return null;
  for (const { lines } of rng.shuffle(SCENES)) {
    const round = tryScene(rng, met, hops, lines);
    if (round) return round;
  }
  return null;
}

function tryScene(rng: Rng, met: Met, hops: number, lines: readonly string[]): HopRound | null {
  const kinds = KINDS.map((k) => ({ weight: k.weight, places: k.places(lines) })).filter((k) => k.places.length > 0);
  const start = rng.pick(wordStarts(lines));
  const visits = lines.map(() => 0);
  const used = new Set([`${start.line},${start.col}`]);
  visits[start.line]++;
  const targets: Pos[] = [];
  let from = start;
  for (let tries = 0; targets.length < hops && tries < 40 * hops; tries++) {
    const { places } = rng.weighted(kinds, kinds.map((k) => k.weight));
    // Lines where nobody was yet come first, so the round goes all over the text.
    const to = rng.weighted(places, places.map((p) => 1 / (1 + 4 * visits[p.line])));
    if (used.has(`${to.line},${to.col}`)) continue;
    const saves = keysSaved(lines, from, to, met);
    // Later it takes what it gets: somebody who has met only w cannot always save two keys.
    if (saves < (tries < 25 * hops ? 2 : 1)) continue;
    used.add(`${to.line},${to.col}`);
    visits[to.line]++;
    targets.push(to);
    from = to;
  }
  return targets.length === hops ? { start: mark({ lines, cursor: start }), targets } : null;
}

/** How many keys the best way is shorter than steps, or -1 where the place is too near or nothing leads there. */
function keysSaved(lines: readonly string[], from: Pos, to: Pos, met: Met): number {
  // Over short lines h j k l can take a step or two more than this, never less.
  const steps = Math.abs(to.line - from.line) + Math.abs(to.col - from.col);
  if (steps < FAR) return -1;
  const best = shortestMove(lines, from, to, met);
  return best ? steps - weigh(createVim({ lines, cursor: from }), best) : -1;
}
