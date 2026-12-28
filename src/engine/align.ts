/**
 * Lines up what was typed with the text, so that one slip counts as one
 * mistake and the key that was really missed gets the blame.
 *
 * Compared place by place, a letter left out makes every later letter of the
 * word wrong: "mrning" for "morning" has five wrong letters. What happened is
 * one missing o. `align` finds the smallest number of slips that explains what
 * was typed in one go; `readLog` does that for a whole run, and also reads the
 * keys that are refused one after the other when a lesson stops on a letter.
 *
 * This is worked out from the finished log, never while keys are being pressed.
 */
import { locate, neighbour } from "@/content/keyboard";
import { qwerty } from "@/content/layouts/qwerty";
import type { KeyMeta, LogEvent, WordState } from "./types";

// ------------------------------------------------------------ one go at a word

/**
 * What one key, or one letter of the text, turned out to be.
 * - `right`: the letter that was wanted.
 * - `wrong`: another letter in its place.
 * - `left`: a letter of the text that was left out.
 * - `extra`: a letter too many.
 * - `swap`: this letter and the next one, typed in the wrong order.
 * - `cut`: the word was sent with two or more letters still to come.
 *
 * All but `right` are one slip each.
 */
export type MoveKind = "right" | "wrong" | "left" | "extra" | "swap" | "cut";

export interface Move {
  kind: MoveKind;
  /** The key it is about, as a place in what was typed; for `left` and `cut` the key that came next. */
  key: number;
  /** The place in the text it is about; for `extra` the letter that was wanted there. */
  at: number;
}

/** Longer runs of letters are compared place by place: lining them up would take too long to be worth it. */
const MAX_LETTERS = 256;
/** What one slip costs. Moves that shift the letters after them cost a little more, which only settles ties. */
const SLIP = 4096;

/** Every key set against the letter at its own place. */
function placeByPlace(typed: string, text: string, sent: boolean): Move[] {
  const out: Move[] = [];
  for (let i = 0; i < typed.length; i++) {
    if (i >= text.length) out.push({ kind: "extra", key: i, at: text.length });
    else out.push({ kind: typed[i] === text[i] ? "right" : "wrong", key: i, at: i });
  }
  return sent ? withEnd(out, typed.length, Math.min(typed.length, text.length), text.length) : out;
}

/** What the letters that were never reached add when a word is sent: one is a letter left out, more are a word cut short. */
function withEnd(moves: Move[], key: number, at: number, length: number): Move[] {
  if (at < length) moves.push({ kind: length - at === 1 ? "left" : "cut", key, at });
  return moves;
}

/**
 * How `typed` reads against `text` with the fewest slips. When `sent` is false
 * the go stopped somewhere inside the word, so it is set against whatever
 * beginning of the text fits best and the rest is no slip.
 *
 * Between two readings with equally many slips the one with plain wrong letters
 * wins, and slips are placed as late as they can be: "worrd" has a second r.
 */
export function align(typed: string, text: string, sent = false): Move[] {
  // Most words are right, and most of a word is right before its first slip.
  let same = 0;
  while (same < typed.length && same < text.length && typed[same] === text[same]) same++;
  if (typed.length - same > MAX_LETTERS) return placeByPlace(typed, text, sent);

  const moves: Move[] = [];
  for (let i = 0; i < same; i++) moves.push({ kind: "right", key: i, at: i });
  if (same === typed.length) return sent ? withEnd(moves, same, same, text.length) : moves;

  const a = typed.slice(same);
  const n = a.length;
  // Letters further on than this cost more to reach than calling every key wrong.
  const m = Math.min(text.length - same, 2 * n + 2);
  const b = text.slice(same, same + m);
  const more = text.length - same;

  // cost[i][j]: the cheapest way to read the keys from i on against the letters from j on.
  const width = m + 1;
  const cost = new Int32Array((n + 1) * width);
  for (let j = 0; j <= m; j++) cost[n * width + j] = sent && j < more ? SLIP : 0;
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m; j >= 0; j--) {
      let best = cost[(i + 1) * width + j] + SLIP + 1;
      if (j < m) {
        best = Math.min(best, cost[(i + 1) * width + j + 1] + (a[i] === b[j] ? 0 : SLIP), cost[i * width + j + 1] + SLIP + 1);
        if (swapped(a, b, i, j)) best = Math.min(best, cost[(i + 2) * width + j + 2] + SLIP + 1);
      }
      cost[i * width + j] = best;
    }
  }

  let i = 0;
  let j = 0;
  while (i < n) {
    const here = cost[i * width + j];
    const move = (kind: MoveKind) => moves.push({ kind, key: same + i, at: same + j });
    if (j < m && here === cost[(i + 1) * width + j + 1] + (a[i] === b[j] ? 0 : SLIP)) {
      move(a[i] === b[j] ? "right" : "wrong");
      i++;
      j++;
    } else if (j < m && swapped(a, b, i, j) && here === cost[(i + 2) * width + j + 2] + SLIP + 1) {
      move("swap");
      i += 2;
      j += 2;
    } else if (j < m && here === cost[i * width + j + 1] + SLIP + 1) {
      move("left");
      j++;
    } else {
      move("extra");
      i++;
    }
  }
  return sent ? withEnd(moves, typed.length, same + j, text.length) : moves;
}

function swapped(a: string, b: string, i: number, j: number): boolean {
  return i + 1 < a.length && j + 1 < b.length && a[i] === b[j + 1] && a[i + 1] === b[j] && a[i] !== a[i + 1];
}

// ----------------------------------------------------------------- a whole run

/** The first try at one place of the text. */
export interface Try {
  /** The character that was wanted. */
  key: string;
  correct: boolean;
  /** What was pressed instead; left out when nothing was. */
  typed?: string;
  /** Time since the key before it; `null` when that time says nothing about this key. */
  ms: number | null;
  meta?: KeyMeta;
  word: number;
  /** The place in the word; the word's length for what is typed after it. */
  at: number;
  /** Where the press stands in the log, or -1 for a key that was never pressed. */
  press: number;
}

export interface Reading {
  /** First tries only, at most one for each place, in the order they were made. */
  tries: Try[];
  /** When each slip was made. */
  slips: number[];
  /** Presses that were right. */
  right: number;
}

type Words = readonly Pick<WordState, "target" | "sep">[];
type CharEvent = Extract<LogEvent, { type: "char" }>;
type Press = Extract<LogEvent, { type: "char" | "sep" | "blocked" }>;

/**
 * How unlikely it must be that keys pressed at random spell the text before they are taken for
 * typing on: one time in this many. A text of three keys needs six of them, a text that uses the
 * whole alphabet two.
 */
const CHANCE = 300;
/** After this many right keys in a row the typist is back in step, and the next refused key is a slip of its own. */
const BACK_IN_STEP = 8;
/** From this many letters on, a go typed entirely one key off is a hand in the wrong place. */
const OFF_LETTERS = 3;

const isSep = (ch: string | null) => ch === " " || ch === "\n";
const isPress = (e: LogEvent | undefined): e is Press => e?.type === "char" || e?.type === "sep" || e?.type === "blocked";
/** The press did not fit the place the caret was at. */
const isOff = (e: Press) => e.type === "blocked" || (e.type === "char" && !e.correct);

/** One word of the text, and what is known of it so far. */
interface WordRead {
  /** The letters, or `null` when nothing in the log tells them. */
  target: string | null;
  /** What is typed after it; `null` for the last word, or when it is not known. */
  sep: string | null;
  /** The log named the whole word; only then can a go be lined up with it. */
  whole: boolean;
  /** The place reached after each of the letters that stand in it. */
  places: number[];
  /** Places that have had their first try. */
  tried: boolean[];
  /** How many letters it had when it was sent, or -1. */
  sentWith: number;
}

/** The words of a run. Without `words` they are put together from what the log says. */
function wordsOf(log: readonly LogEvent[], words?: Words): WordRead[] {
  const fresh = (target: string | null, sep: string | null, whole: boolean): WordRead => ({ target, sep, whole, places: [], tried: [], sentWith: -1 });
  if (words) return words.map((w) => fresh(w.target, w.sep || null, true));

  const out: WordRead[] = [];
  for (const e of log) {
    if (!isPress(e)) continue;
    const w = (out[e.word] ??= fresh(null, null, false));
    if (e.type === "sep") w.sep = e.typed;
    else {
      if (e.type === "blocked" && isSep(e.expected)) w.sep = e.expected;
      if (e.target !== undefined) {
        w.target = e.target;
        w.whole = true;
      } else if (!w.whole && e.expected !== null && !isSep(e.expected) && e.pos === (w.target ?? "").length) {
        // A log of last week's version: only the letters that were reached are known.
        w.target = (w.target ?? "") + e.expected;
      }
    }
  }
  return out;
}

/** Which way the second key lies from the first: 1 for the next key to the right in its row, -1 to the left, 0 for anywhere else. */
function sideOf(from: string | undefined, to: string | undefined): number {
  if (from === undefined || to === undefined) return 0;
  if (neighbour(from, "right") === to) return 1;
  return neighbour(from, "left") === to ? -1 : 0;
}

/**
 * Reads a run: the first try at every place, and one entry for every slip.
 *
 * What was typed at a word until a deletion or a separator is one go and is
 * lined up with the word. A key that is refused leaves the caret where it is
 * while the learner may type on without noticing, so the presses after it are
 * followed for as long as they spell the text from the next place on. The same
 * goes for letters typed past the end of a word, when a Space was left out.
 */
export function readLog(log: readonly LogEvent[], words?: Words): Reading {
  const text = wordsOf(log, words);
  const tries: Try[] = [];
  const slips: number[] = [];
  let right = 0;
  /** Presses before this one only carry on after a slip that is counted already. */
  let followedTo = 0;

  const lengthOf = (word: number) => text[word]?.target?.length ?? 0;
  /** The character at a place; the separator comes after the last letter. */
  const wantedAt = (word: number, at: number): string | null => {
    const w = text[word];
    if (!w || w.target === null) return null;
    return at < w.target.length ? w.target[at] : w.sep;
  };
  const after = (word: number, at: number): [number, number] => (at < lengthOf(word) ? [word, at + 1] : [word + 1, 0]);
  const placeAfter = (word: number, letters: number) => (letters === 0 ? 0 : (text[word].places[letters - 1] ?? letters));

  // --- first tries

  const isFirst = (word: number, at: number): boolean => {
    const { tried } = text[word];
    if (tried[at]) return false;
    return (tried[at] = true);
  };
  /** The key at this place was missed. `press` is the key pressed instead, or -1 when there was none. */
  const miss = (word: number, at: number, press: number) => {
    const key = wantedAt(word, at);
    if (key === null || !isFirst(word, at)) return;
    const t: Try = { key, correct: false, ms: null, word, at, press };
    if (press >= 0) {
      const { typed, meta } = log[press] as Press;
      t.typed = typed;
      if (meta) t.meta = meta;
    }
    tries.push(t);
  };
  const hit = (word: number, at: number, press: number, timed = true) => {
    if (!isFirst(word, at)) return;
    const { typed, meta } = log[press] as Press;
    const t: Try = { key: typed, correct: true, ms: timed ? gapBefore(log, press) : null, word, at, press };
    if (meta) t.meta = meta;
    tries.push(t);
  };

  // --- where the keys are, to tell a hand that is one key off

  let codes: Map<string, string> | null = null;
  const codeOf = (ch: string): string | undefined => {
    if (!codes) {
      codes = new Map();
      for (const e of log) if (isPress(e) && e.meta?.code) codes.set(e.typed, e.meta.code);
    }
    return codes.get(ch) ?? locate(qwerty, ch)?.key.code;
  };
  /** Every key pressed lies right beside the one that was wanted, always on the same side. */
  const oneKeyOff = (wanted: string, pressed: string): boolean => {
    let side = 0;
    for (let i = 0; i < pressed.length; i++) {
      if (pressed[i] === wanted[i]) return false;
      const here = sideOf(codeOf(wanted[i]), codeOf(pressed[i]));
      if (here === 0 || (i > 0 && here !== side)) return false;
      side = here;
    }
    return true;
  };

  // --- typing on after a slip

  /** How many different characters the text has, counted when it is first needed. */
  let kinds = 0;
  const kindsOfKey = (): number => {
    if (kinds === 0) {
      const all = new Set<string>([" "]);
      for (const w of text) for (const ch of w?.target ?? "") all.add(ch);
      kinds = all.size;
    }
    return kinds;
  };
  /** Whether the keys that were off between two presses spell too much of the text for it to be chance. */
  const notByChance = (from: number, to: number): boolean => {
    let odds = 1;
    let different = false;
    let one: string | null = null;
    for (let k = from; k < to; k++) {
      const e = log[k] as Press;
      if (!isOff(e)) continue;
      odds *= kindsOfKey();
      if (one !== null && one !== e.typed) different = true;
      one = e.typed;
    }
    return different && odds >= CHANCE;
  };
  /** The end of the presses, from `i` on, that spell the text from this place on. */
  const spells = (i: number, [word, at]: [number, number]): number => {
    let k = i;
    for (let taken = 0; k < log.length && taken < BACK_IN_STEP; k++) {
      const e = log[k];
      if (!isPress(e)) break;
      // A Space at the start of a word is not in the log, so it may have been pressed or not.
      if (e.type !== "sep" && e.pos === 0 && isSep(wantedAt(word, at)) && !isSep(e.typed)) [word, at] = after(word, at);
      if (wantedAt(word, at) !== e.typed) break;
      [word, at] = after(word, at);
      taken = isOff(e) ? 0 : taken + 1;
    }
    return k;
  };
  /**
   * Whether the presses from `i` on are typing that went on after a slip at
   * this place. Then only the slip counts: the presses after it are marked, and
   * the answer says whether a wrong key was pressed at the place or its key was
   * left out.
   *
   * Keys pressed at random spell the text now and then, so there have to be
   * enough of them. One key pressed again and again is never typing on, and
   * neither is a hand that is one key off: its keys along a row are the next
   * letters too.
   */
  const typedOn = (i: number, word: number, at: number): "wrong" | "left" | null => {
    const next = after(word, at);
    const wanted = wantedAt(word, at);
    let how: "wrong" | "left" | null = null;
    let end = i + 1;
    const consider = (reading: "wrong" | "left", from: number, to: number) => {
      if (to <= end || !notByChance(from, to)) return;
      let hand = "";
      for (let k = from; k < to && isOff(log[k] as Press); k++) hand += (log[k] as Press).typed;
      if (hand.length > 1 && oneKeyOff((wanted ?? "") + hand, hand)) return;
      how = reading;
      end = to;
    };
    consider("wrong", i + 1, spells(i + 1, next));
    consider("left", i, spells(i, next));
    // The two were pressed in the wrong order, so this place got its key after all, one press late.
    const second = log[i + 1];
    if ((log[i] as Press).typed === wantedAt(...next) && isPress(second) && second.typed === wanted) {
      consider("left", i, spells(i + 2, after(...next)));
    }
    if (how) followedTo = end;
    return how;
  };

  // --- the goes

  /** Reads the letters log[from] to log[to - 1], typed in one go. Returns false when the word was sent before its end was in sight. */
  const readGo = (word: number, letters: number, from: number, to: number, sent: boolean): boolean => {
    const { target, whole, places } = text[word];
    const start = placeAfter(word, letters);
    places.length = letters;
    const rest = (target ?? "").slice(start);
    let typed = "";
    for (let i = from; i < to; i++) typed += (log[i] as Press).typed;

    const off = typed.length >= OFF_LETTERS && (!sent || typed.length >= rest.length) && oneKeyOff(rest, typed);
    const moves = off || !whole ? placeByPlace(typed, rest, sent) : align(typed, rest, sent);
    for (const move of moves) {
      const i = from + move.key;
      const at = start + move.at;
      if (move.kind === "right") {
        right++;
        places.push(at + 1);
        hit(word, at, i);
        continue;
      }
      if (move.kind === "extra") {
        places.push(at);
        if (i < followedTo) continue;
        slips.push(log[i].t);
        if (at === lengthOf(word)) {
          // Past the end of the word: was the separator left out, or another key pressed for it?
          const how = typedOn(i, word, at);
          if (how) miss(word, at, how === "wrong" ? i : -1);
        } else if (letterBefore(log, i) !== typed[move.key]) miss(word, at, i);
        continue;
      }
      // A letter left out shows at the key after it, which may be one that is not there yet.
      slips.push(log[Math.min(i, log.length - 1)].t);
      if (move.kind === "cut") return false;
      // The last key of a go that was taken out again, the same as the one before it: a finger that bounced. It
      // is a slip, but it says nothing about the key whose turn it was.
      const bounced = move.kind === "wrong" && !sent && i === to - 1 && letterBefore(log, i) === typed[move.key];
      if (!bounced) miss(word, at, move.kind === "wrong" ? i : -1);
      if (move.kind === "wrong") places.push(at + 1);
      if (move.kind === "swap") {
        right++;
        places.push(at + 1, at + 2);
        hit(word, at + 1, i, false);
      }
    }
    return true;
  };

  /** Where the go that is being typed began in the log, or -1 between two goes. */
  let from = -1;
  const endGo = (to: number) => {
    if (from < 0) return;
    const { word, pos } = log[from] as CharEvent;
    readGo(word, pos, from, to, false);
    from = -1;
  };

  for (let i = 0; i < log.length; i++) {
    const e = log[i];
    if (e.type === "char") {
      // Runs that were joined together can go on to another word with no separator between.
      if (from >= 0 && (log[from] as CharEvent).word !== e.word) endGo(i);
      if (i < followedTo && !e.correct) {
        endGo(i);
        text[e.word].places[e.pos] = Math.min(e.pos + 1, lengthOf(e.word));
      } else if (from < 0) from = i;
      continue;
    }

    if (e.type === "sep") {
      const w = text[e.word];
      const letters = from < 0 ? w.places.length : (log[from] as CharEvent).pos;
      // Going back to a word and leaving it as it was is no new slip.
      const again = from < 0 && w.sentWith === letters;
      const finished = readGo(e.word, letters, from < 0 ? i : from, i, !again && i >= followedTo);
      w.sentWith = w.places.length;
      from = -1;
      if (finished) {
        right++;
        hit(e.word, lengthOf(e.word), i);
      }
      continue;
    }

    if (e.type === "blocked" && from >= 0 && isSep(e.typed) && !isSep(e.expected) && log.slice(from, i).some((p) => isPress(p) && isOff(p))) {
      // Space after a word with a slip in it, where the word has to be right first. The learner took the word for
      // finished, so it is read as a whole; the refused Space is no slip of its own.
      const { word, pos } = log[from] as CharEvent;
      readGo(word, pos, from, i, true);
      from = -1;
      const to = spells(i + 1, [e.word + 1, 0]);
      if (notByChance(i + 1, to)) followedTo = to;
      continue;
    }

    endGo(i);
    if (e.type === "delete") text[e.word].places.length = e.pos;
    if (e.type !== "blocked" || i < followedTo) continue;

    const end = lengthOf(e.word);
    const at = isSep(e.typed) && isSep(e.expected) ? end : placeAfter(e.word, e.pos);
    if (e.typed === e.expected || (at === end && isSep(e.typed) && !isSep(e.expected))) {
      // The right key, refused because of a slip earlier in the word: that says nothing about it, now or when it is
      // pressed again. What is typed after it belongs to the next word.
      isFirst(e.word, at);
      const to = spells(i + 1, [e.word + 1, 0]);
      if (notByChance(i + 1, to)) followedTo = to;
      continue;
    }
    slips.push(e.t);
    const how = typedOn(i, e.word, at);
    if (how === "left") miss(e.word, at, -1);
    else if (how === "wrong" || !pressedTwice(log, i)) miss(e.word, at, i);
  }
  endGo(log.length);
  return { tries, slips, right };
}

/**
 * The time a press took, measured from the press before it. `null` when it is
 * the first key after a separator, the first of the run or the first after a
 * deletion: the wait there is reading or fixing, not a slow key.
 */
function gapBefore(log: readonly LogEvent[], i: number): number | null {
  const before = log[i - 1];
  if (before?.type !== "char" && before?.type !== "blocked") return null;
  return isSep(before.typed) ? null : log[i].t - before.t;
}

/** The letter typed in the same word just before the press at log[i], if there is one. */
function letterBefore(log: readonly LogEvent[], i: number): string | null {
  const before = log[i - 1];
  return before?.type === "char" && before.word === (log[i] as Press).word ? before.typed : null;
}

/** A refused key that only repeats the letter just typed, with the right key straight after it: a finger that bounced. */
function pressedTwice(log: readonly LogEvent[], i: number): boolean {
  const next = log[i + 1];
  return letterBefore(log, i) === (log[i] as Press).typed && isPress(next) && !isOff(next);
}
