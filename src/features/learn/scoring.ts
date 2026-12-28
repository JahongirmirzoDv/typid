/**
 * The sums behind the lesson player: stars, a unit's overall score, the key
 * check's verdict, the order of quiz questions, and the learner's saved place
 * in a unit. Pure functions only, so every rule here is tested without a browser.
 */
import { STAR_ACCURACY, type StageId, type Step } from "@/content/curriculum/types";
import { readLog } from "@/engine/align";
import { DEFAULT_OPTIONS, type LogEvent, type SessionRecord, type Stats } from "@/engine/types";

export type Stars = 0 | 1 | 2 | 3;
export type StepKind = Step["kind"];

// ------------------------------------------------------------------- stars

export interface StarInput {
  /** The key check was passed; for a unit with no check, see `unitPassed`. */
  checkPassed: boolean;
  /** Accuracy of the unit's scored typing, 0 to 100; null when nothing was measured. */
  quizAccuracy: number | null;
  /** Best speed in the scored typing. */
  wpm: number;
  /** Speed needed for the third star; null before the Fluency stage. */
  speedGoal: number | null;
}

/**
 * Stars for one run through a unit: none until it is passed, one for passing,
 * two from 95% accuracy, three from 98% (and at the speed goal, where the unit
 * has one). A passed unit with nothing to measure, such as the keyboard tour,
 * earns all three.
 */
export function starsFor({ checkPassed, quizAccuracy, wpm, speedGoal }: StarInput): Stars {
  if (!checkPassed) return 0;
  if (quizAccuracy === null) return 3;
  if (quizAccuracy < STAR_ACCURACY.two) return 1;
  if (quizAccuracy < STAR_ACCURACY.three) return 2;
  return speedGoal !== null && wpm < speedGoal ? 2 : 3;
}

/**
 * What the next star takes, as one sentence for the result screen. Null when
 * there is none to add: the unit is not passed yet, or all three are earned.
 */
export function nextStarHint({
  stars,
  quizAccuracy,
  wpm,
  speedGoal,
}: Omit<StarInput, "checkPassed"> & { stars: Stars }): string | null {
  if (stars === 0 || stars === 3) return null;
  if (stars === 1) return `Two stars need ${STAR_ACCURACY.two}% accuracy in the scored typing.`;
  const needsAccuracy = quizAccuracy === null || quizAccuracy < STAR_ACCURACY.three;
  const needsSpeed = speedGoal !== null && wpm < speedGoal;
  if (needsAccuracy && needsSpeed) return `Three stars need ${STAR_ACCURACY.three}% accuracy at ${speedGoal} WPM.`;
  if (needsSpeed) return `Three stars need ${speedGoal} WPM. Your accuracy is already there.`;
  return `Three stars need ${STAR_ACCURACY.three}% accuracy.`;
}

/** One sentence for the result screen, by stars earned. */
export function encouragementFor(stars: Stars): string {
  switch (stars) {
    case 0:
      return "Not there yet, and that is fine. Have another go and it will stick.";
    case 1:
      return "You know these keys now. Go a little slower next time and it will be cleaner.";
    case 2:
      return "Good, careful typing. One more clean run earns the third star.";
    case 3:
      return "Clean and steady. That is exactly how it should feel.";
  }
}

const BEFORE_SPEED: ReadonlySet<StageId> = new Set(["keyboard", "home", "top", "bottom", "capitals", "editing"]);

/** Speed is shown from the Fluency stage on; before it, only accuracy matters. */
export function showsSpeed(stage: StageId): boolean {
  return !BEFORE_SPEED.has(stage);
}

// ------------------------------------------------------------ step results

/** What one finished step contributed. */
export interface StepResult {
  /** The step's id. */
  id: string;
  kind: StepKind;
  /** True when the step counts towards the unit's stars. */
  scored: boolean;
  /** Right keystrokes (typing) or right first answers (quizzes, editor tasks done). */
  correct: number;
  /** All keystrokes or questions; 0 when the step measures nothing. */
  total: number;
  /** Net speed of a typed step; null for everything else. */
  wpm: number | null;
  /** False only for a key check that was not passed. */
  passed: boolean;
  /** Time spent on the step, in milliseconds. The lesson player adds it when the learner moves on. */
  ms?: number;
}

/**
 * The keystrokes of a typed step as its score counts them: the right ones, and
 * one more for every slip (see `Stats.slips`), so that keys refused because one
 * letter was left out do not each count against the learner. A capital made
 * with the wrong Shift key printed the right character, but which hand holds
 * Shift is what is being taught, so each one counts as a slip.
 *
 * A run saved by an older version of the site has no count of slips. It goes by
 * its key presses, as it did when it was typed.
 */
export function typedScore(
  { keystrokes, slips, rightPresses }: Pick<Stats, "keystrokes" | "slips" | "rightPresses">,
  wrongShift = 0,
): { correct: number; total: number } {
  const [right, wrong] =
    slips === undefined || rightPresses === undefined ? [keystrokes.correct, keystrokes.incorrect] : [rightPresses, slips];
  const wrongHand = Math.min(right, Math.max(0, wrongShift));
  return { correct: right - wrongHand, total: right + wrong };
}

/** Right answers as a percentage with two decimals; null when nothing was measured. */
export function accuracyOf(correct: number, total: number): number | null {
  if (total <= 0) return null;
  return Math.round((correct / total) * 10000 + Number.EPSILON) / 100;
}

/**
 * The accuracy of typing that is still going on, counted as its score will be,
 * so that the number beside the text and the one at the end agree. It reads the
 * whole log: ask a few times a second, not at every key.
 */
export function accuracySoFar(session: Pick<SessionRecord, "log" | "words">, wrongShift = 0): number {
  const { right, slips } = readLog(session.log, session.words);
  const score = typedScore({ keystrokes: { correct: right, incorrect: slips.length } }, wrongShift);
  return accuracyOf(score.correct, score.total) ?? 100;
}

export interface UnitSummary {
  /** Accuracy across the scored typing, weighted by keystrokes; null when there was none. */
  accuracy: number | null;
  /** Best speed in the scored typing; 0 when there was none. */
  wpm: number;
}

/**
 * A unit's overall score from its step results. Scored steps count; a unit
 * with none (some key units) is judged on the typing of its key check instead.
 */
export function summarizeUnit(results: readonly StepResult[]): UnitSummary {
  const measured = (r: StepResult) => r.total > 0;
  let counted = results.filter((r) => r.scored && measured(r));
  if (counted.length === 0) counted = results.filter((r) => r.kind === "check" && measured(r));

  let correct = 0;
  let total = 0;
  let wpm = 0;
  for (const r of counted) {
    correct += r.correct;
    total += r.total;
    if (r.wpm !== null && r.wpm > wpm) wpm = r.wpm;
  }
  return { accuracy: accuracyOf(correct, total), wpm };
}

/**
 * Whether this run through a unit makes it count as learned. With a key check,
 * the check decides. Without one, every step must be finished, and any scored
 * typing must reach the one-star accuracy.
 */
export function unitPassed(
  steps: readonly { id: string; kind: StepKind }[],
  results: Readonly<Record<string, StepResult>>,
): boolean {
  if (steps.length === 0) return false;
  const checks = steps.filter((s) => s.kind === "check");
  if (checks.length > 0) return checks.every((s) => results[s.id]?.passed === true);

  const done: StepResult[] = [];
  for (const s of steps) {
    const r = results[s.id];
    if (!r) return false;
    done.push(r);
  }
  const scored = done.filter((r) => r.scored && r.total > 0);
  if (scored.length === 0) return true;
  let correct = 0;
  let total = 0;
  for (const r of scored) {
    correct += r.correct;
    total += r.total;
  }
  return typingPassed(correct, total);
}

// ------------------------------------------------------------ the key check

/** True when typing reached the accuracy a key check asks for (90%). */
export function typingPassed(correct: number, total: number): boolean {
  // Whole numbers, so 27 of 30 is exactly 90% and never 89.99…%.
  return total > 0 && correct * 100 >= STAR_ACCURACY.one * total;
}

export interface CheckParts {
  /** Keys placed or fingered wrongly on the first try. */
  missed: readonly string[];
  /** Keystrokes of the typing part; null when the check has no typing. */
  typing: { correct: number; total: number } | null;
}

/** The key check passes with every key placed and fingered first time and the typing at 90%. */
export function checkPassed({ missed, typing }: CheckParts): boolean {
  if (missed.length > 0) return false;
  return typing === null || typingPassed(typing.correct, typing.total);
}

/**
 * The timed-review answers a finished key check gives, in order. A key that
 * was missed and then got right on a second go counts as a miss followed by a
 * pass, so it comes back tomorrow instead of moving far ahead.
 */
export function reviewAnswers(
  keys: readonly string[],
  missedBefore: ReadonlySet<string>,
  missedNow: ReadonlySet<string>,
  typingOk: boolean,
): { key: string; correct: boolean }[] {
  const out: { key: string; correct: boolean }[] = [];
  for (const key of keys) {
    const correct = typingOk && !missedNow.has(key);
    if (correct && missedBefore.has(key)) out.push({ key, correct: false });
    out.push({ key, correct });
  }
  return out;
}

/**
 * The keys a round of place or finger questions got wrong on the first try,
 * each once, in the order they were asked. A forgotten key goes back to the
 * start of its timed reviews.
 */
export function missedFirstTime(first: readonly { key: string; correct: boolean }[]): string[] {
  return [...new Set(first.filter((f) => !f.correct).map((f) => f.key))];
}

// ------------------------------------------------------------ quiz order

/**
 * The questions left after the first one in `queue` was answered. A right
 * answer leaves the queue; a wrong one comes back `gap` questions later (or
 * last, when fewer are left).
 */
export function afterAnswer<T>(queue: readonly T[], correct: boolean, gap = 2): T[] {
  const [asked, ...rest] = queue;
  if (correct || queue.length === 0) return rest;
  const at = Math.min(gap, rest.length);
  return [...rest.slice(0, at), asked, ...rest.slice(at)];
}

// --------------------------------------------------------- typing attempts

export interface Attempt {
  /** The character that was wanted; null for a letter typed past the end of a word. */
  key: string | null;
  /** Whether the right key was pressed. */
  correct: boolean;
  /** True for the first try at this position: the one that says whether the key is known. */
  first: boolean;
}

/**
 * The key press at the end of a session log, or null when the last thing that
 * happened was not a key press (a deletion, or nothing yet).
 */
export function lastAttempt(log: readonly LogEvent[]): Attempt | null {
  let e = log.at(-1);
  // Finishing the text adds a marker after the last letter.
  if (e?.type === "complete") e = log.at(-2);
  if (!e) return null;
  switch (e.type) {
    case "char":
      return { key: e.expected, correct: e.correct, first: e.first };
    case "blocked":
      return { key: e.expected, correct: false, first: e.first };
    case "sep":
      // A separator is only accepted when it is the right one.
      return { key: e.typed, correct: true, first: e.first };
    default:
      return null;
  }
}

// ------------------------------------------------------------- saved place

/** A finished typing run, kept until the unit ends and it can be saved. */
export interface SavedRun {
  record: SessionRecord;
  stats: Stats;
  failed: boolean;
}

/** The most one step adds to the time of a unit with no typing: a page left open is not practice. */
export const STEP_MAX_MS = 180_000;

/**
 * A unit that had no typing to save (the keyboard tour, the editing keys),
 * written as a finished run so `completeRun` can count it towards the day's
 * practice, XP and the streak. It is not a speed test: WPM is 0, the accuracy
 * is the share of answers that were right first time (100 when nothing was
 * asked), and the time is the time spent on the steps, each one capped at
 * `STEP_MAX_MS`. There is no keystroke log for the per-key statistics.
 */
export function unitRun(results: readonly StepResult[]): SavedRun {
  let durationMs = 0;
  let correct = 0;
  let total = 0;
  for (const r of results) {
    const ms = typeof r.ms === "number" && Number.isFinite(r.ms) ? r.ms : 0;
    durationMs += Math.min(STEP_MAX_MS, Math.max(0, Math.round(ms)));
    correct += r.correct;
    total += r.total;
  }
  const wrong = Math.max(0, total - correct);
  const stats: Stats = {
    wpm: 0,
    raw: 0,
    accuracy: accuracyOf(correct, total) ?? 100,
    consistency: null,
    durationMs,
    chars: { correct, incorrect: wrong, extra: 0, missed: 0 },
    keystrokes: { correct, incorrect: wrong },
    perSecond: [],
    words: [],
  };
  const record: SessionRecord = {
    words: [],
    wordIndex: 0,
    log: [],
    options: DEFAULT_OPTIONS,
    status: "finished",
    startedAt: 0,
    endedAt: durationMs,
  };
  return { record, stats, failed: false };
}

/** Where the learner is in a unit, and what they have done in it so far. */
export interface Place {
  /** Index of the current step. */
  index: number;
  /** By step id. */
  results: Record<string, StepResult>;
  /** Finished typing, by step id. */
  runs: Record<string, SavedRun>;
}

export const PLACE_VERSION = 1;

/** The sessionStorage key for a unit's saved place. */
export function placeKey(unitId: string): string {
  return `typid.lesson.${unitId}`;
}

export function freshPlace(): Place {
  return { index: 0, results: {}, runs: {} };
}

/** A place as text for sessionStorage. */
export function storePlace(place: Place): string {
  return JSON.stringify({ v: PLACE_VERSION, ...place });
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isStepResult(v: unknown, id: string): v is StepResult {
  return (
    isRecord(v) &&
    v.id === id &&
    typeof v.kind === "string" &&
    typeof v.scored === "boolean" &&
    typeof v.correct === "number" &&
    typeof v.total === "number" &&
    (v.wpm === null || typeof v.wpm === "number") &&
    typeof v.passed === "boolean"
  );
}

/**
 * Reads a saved place back. Anything unusable (no data, another version, a
 * step index the unit does not have) gives a fresh start, and results for
 * steps the unit no longer has are dropped.
 */
export function restorePlace(raw: string | null, stepIds: readonly string[]): Place {
  if (!raw) return freshPlace();
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return freshPlace();
  }
  if (!isRecord(data) || data.v !== PLACE_VERSION) return freshPlace();
  const index = data.index;
  if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index >= stepIds.length) return freshPlace();

  const place: Place = { index, results: {}, runs: {} };
  const results = isRecord(data.results) ? data.results : {};
  const runs = isRecord(data.runs) ? data.runs : {};
  for (const id of stepIds) {
    const r = results[id];
    if (isStepResult(r, id)) place.results[id] = r;
    const run = runs[id];
    if (isRecord(run) && isRecord(run.record) && isRecord(run.stats)) place.runs[id] = run as unknown as SavedRun;
  }
  return place;
}
