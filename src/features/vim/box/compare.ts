/** Where a text still differs from the one to reach, line by line and word by word. */
import { sameLines } from "@/engine/vim/task";

export interface GoalLine {
  text: string;
  /** Nothing in the text now stands for it. */
  isNew: boolean;
  /** Places that differ, in characters. An empty one is where something must go away. */
  ranges: readonly (readonly [from: number, to: number])[];
  /** Lines of the text now that must go away, just before this one. */
  gone: number;
}

export interface Comparison {
  lines: GoalLine[];
  goneAtEnd: number;
  same: boolean;
}

/** Past this many pairs of lines they are only paired in order. */
const MAX_PAIRS = 2_500;

/**
 * For each item of `a`, its partner in `b` or -1, so that the sum of `worth` is the highest. Partners never cross. Of two
 * that changed places only one can have its partner: `mover` is the item of `a` that goes without.
 */
function align<T>(a: readonly T[], b: readonly T[], worth: (x: T, y: T) => number, mover = -1): number[] {
  const best = Array.from({ length: a.length + 1 }, () => new Float64Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      const pair = worth(a[i], b[j]);
      best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], pair > 0 ? pair + best[i + 1][j + 1] : 0);
    }
  }
  const partner = a.map(() => -1);
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    const pair = worth(a[i], b[j]);
    if (pair > 0 && best[i][j] === pair + best[i + 1][j + 1]) partner[i++] = j++;
    else if (best[i][j] === best[i + 1][j] && !(mover > i && mover < a.length && best[i][j] === best[i][j + 1])) i++;
    else j++;
  }
  return partner;
}

/** Words, runs of spaces, and every other character by itself. */
const wordsOf = (line: string) => line.match(/[\p{L}\p{N}_]+|\s+|[^\p{L}\p{N}_\s]/gu) ?? [];
const size = (text: string) => [...text].length;

/** From 0 to 1: how much of the two lines is the same at both ends. Two lines with nothing in common can still be a pair. */
function likeness(a: string, b: string): number {
  if (a === b) return 2;
  const most = Math.max(a.length, b.length);
  const least = Math.min(a.length, b.length);
  let start = 0;
  while (start < least && a[start] === b[start]) start++;
  let end = 0;
  while (end < least - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  return 0.1 + (0.8 * (start + end)) / most;
}

function rangesOf(goal: string, now: string): [number, number][] {
  const a = wordsOf(goal);
  const b = wordsOf(now);
  const partner = align(a, b, (x, y) => (x === y ? x.length : 0));
  const ranges: [number, number][] = [];
  let col = 0;
  /** The next word of `now` that has no place yet. */
  let next = 0;
  let open: number | null = null;
  const close = (skipped: boolean) => {
    if (open !== null) ranges.push([open, col]);
    else if (skipped) ranges.push([col, col]);
    open = null;
  };
  a.forEach((word, i) => {
    if (partner[i] < 0) open ??= col;
    else {
      close(partner[i] > next);
      next = partner[i] + 1;
    }
    col += size(word);
  });
  close(next < b.length);
  return ranges;
}

/** Where the line under the cursor stands in the goal, when lines only change places there. */
export function lineMoved(goal: readonly string[], { lines, cursor }: { lines: readonly string[]; cursor: { line: number } }): number | undefined {
  return !sameLines(goal, lines) && sameLines(goal.toSorted(), lines.toSorted()) ? goal.indexOf(lines[cursor.line]) : undefined;
}

/** `at`: the line of the goal with the cursor, or else the one that is moved. When two lines changed places, it is the one that was moved. */
export function compareTexts(goal: readonly string[], now: readonly string[], at = -1): Comparison {
  let start = 0;
  while (start < goal.length && start < now.length && goal[start] === now[start]) start++;
  let end = 0;
  while (end < goal.length - start && end < now.length - start && goal[goal.length - 1 - end] === now[now.length - 1 - end]) end++;

  const a = goal.slice(start, goal.length - end);
  const b = now.slice(start, now.length - end);
  const partner = a.length * b.length > MAX_PAIRS ? a.map((_, i) => (i < b.length ? i : -1)) : align(a, b, likeness, at - start);

  let next = 0;
  const middle = a.map((text, i): GoalLine => {
    const j = partner[i];
    if (j < 0) return { text, isNew: true, ranges: [], gone: 0 };
    const gone = j - next;
    next = j + 1;
    return { text, isNew: false, ranges: rangesOf(text, b[j]), gone };
  });
  const left = b.length - next;
  const calm = (text: string): GoalLine => ({ text, isNew: false, ranges: [], gone: 0 });
  const after = goal.slice(goal.length - end).map(calm);
  if (after.length > 0) after[0].gone = left;
  return {
    lines: [...goal.slice(0, start).map(calm), ...middle, ...after],
    goneAtEnd: after.length > 0 ? 0 : left,
    same: a.length === 0 && b.length === 0,
  };
}

/** A place with spaces too many or too few. */
export interface SpaceGap {
  line: number;
  /** Of the first space that is too many, or of the character that needs one before it. */
  col: number;
  /** How many are too many. Below 0, how many are missing. */
  n: number;
  at: "start" | "middle" | "end";
}

/** A line without its spaces, and how many stand before each of the other characters and at the end. */
function withoutSpaces(line: string) {
  let rest = "";
  const spaces = [0];
  /** Where each run of spaces ends. */
  const ends: number[] = [];
  const chars = [...line];
  chars.forEach((ch, col) => {
    if (ch === " ") return void spaces[spaces.length - 1]++;
    rest += ch;
    ends.push(col);
    spaces.push(0);
  });
  return { rest, spaces, ends: [...ends, chars.length] };
}

/** The places where spaces are wrong, when nothing but spaces is. Null when more differs. */
export function spacesApart(goal: readonly string[], now: readonly string[]): SpaceGap[] | null {
  if (goal.length !== now.length) return null;
  const gaps: SpaceGap[] = [];
  for (const [line, text] of now.entries()) {
    if (text === goal[line]) continue;
    const wanted = withoutSpaces(goal[line]);
    const { rest, spaces, ends } = withoutSpaces(text);
    if (rest !== wanted.rest) return null;
    spaces.forEach((had, i) => {
      const n = had - wanted.spaces[i];
      if (n !== 0) gaps.push({ line, col: ends[i] - Math.max(0, n), n, at: i === spaces.length - 1 ? "end" : i === 0 ? "start" : "middle" });
    });
  }
  return gaps;
}
