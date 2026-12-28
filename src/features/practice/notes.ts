/**
 * The line or two a practice mode adds above the shared result screen: what
 * this run meant for this mode. Pure, so the wording can be tested.
 */
import type { SessionRecord, Stats } from "@/engine/types";
import { shiftRule } from "@/features/learn/steps/shared";
import { leftOutNote } from "./books";
import type { DailyResult } from "./daily";
import { bestPart } from "./merge";
import type { Pace } from "./types";

/** Slow and steady praises accuracy from here up. */
export const STEADY_ACCURACY = 98;

export interface NoteInput {
  modeId: string;
  stats: Stats;
  record: SessionRecord;
  failed: boolean;
  /** Speed of each part, for runs typed in parts. */
  partWpms?: readonly number[];
  /** The pace bar that was shown, if any. */
  pace?: Pace;
  /** Keys typed with the wrong Shift key. */
  wrongShift?: number;
  /** How many of them were capital letters; the rest were symbols such as ? and :. Left out when that is not known. */
  wrongCapitals?: number;
  /** Number-pad keys typed on the number row instead. */
  offPad?: number;
  /** Missed words that were right every time in this run. */
  forgiven?: number;
  daily?: { counted: boolean; streak: number; today: DailyResult | null };
  /** `page` counts from 0. `leftOut` are the skipped pages right after it, also from 0. */
  book?: { page: number; pages: number; last: boolean; leftOut?: readonly number[] };
}

/** Number-pad speed the way data entry measures it: correct characters per hour. */
export function keystrokesPerHour(stats: Stats): number {
  if (stats.durationMs <= 0) return 0;
  return Math.round((stats.chars.correct * 3_600_000) / stats.durationMs);
}

/** The words that were submitted right every time they came up, in the order they first appeared. */
export function wordsToForgive(stats: Stats): string[] {
  const right = new Map<string, boolean>();
  for (const w of stats.words) right.set(w.target, (right.get(w.target) ?? true) && w.correct);
  return [...right].filter(([, ok]) => ok).map(([word]) => word);
}

/** Wrong keys pressed: wrong letters and keys that were stopped. A word sent with a mistake is not counted twice. */
function wrongKeys(record: SessionRecord): number {
  let n = 0;
  for (const e of record.log) if (e.type === "blocked" || (e.type === "char" && !e.correct)) n++;
  return n;
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** Up to two sentences about this run, for this mode. Empty when the shared result says it all. */
export function resultNotes(input: NoteInput): string[] {
  const { stats, record } = input;
  const total = record.words.length;
  const out: string[] = [];

  switch (input.modeId) {
    case "bursts": {
      const best = bestPart(input.partWpms ?? []);
      if (best) out.push(`Best burst: ${Math.round(best.wpm)} wpm, burst ${best.index + 1} of ${input.partWpms?.length}.`);
      break;
    }
    case "race": {
      if (!input.pace) {
        out.push("That is your first race at this length. Next time its bar runs beside you.");
      } else if (stats.wpm > input.pace.wpm) {
        out.push(`You beat your best of ${Math.round(input.pace.wpm)} wpm by ${Math.max(1, Math.round(stats.wpm - input.pace.wpm))}.`);
      } else {
        const behind = Math.round(input.pace.wpm - stats.wpm);
        out.push(
          `Your best of ${Math.round(input.pace.wpm)} wpm still stands. ${behind === 0 ? "You were right beside it." : `You were ${behind} wpm behind.`}`,
        );
      }
      break;
    }
    case "zero-mistake":
      out.push(
        input.failed
          ? `You typed ${record.wordIndex} of ${total} ${plural(total, "word", "words")} before the first mistake.`
          : `No mistakes in ${total} ${plural(total, "word", "words")}. A clean run.`,
      );
      break;
    case "must-correct": {
      const stopped = record.log.filter((e) => e.type === "blocked").length;
      out.push(
        stopped === 0
          ? "Not one wrong key. Every press was right the first time."
          : `${stopped} wrong ${plural(stopped, "key was", "keys were")} stopped. Each one had to be put right before you could go on.`,
      );
      break;
    }
    case "slow-steady": {
      const accuracy = Math.floor(stats.accuracy);
      out.push(
        stats.accuracy >= STEADY_ACCURACY
          ? `${accuracy}% accuracy. That calm, clean typing is what speed is built on.`
          : `Accuracy was ${accuracy}%. Go a little slower next time and aim for ${STEADY_ACCURACY}% or better.`,
      );
      if (input.pace) out.push(`The target pace was ${Math.round(input.pace.wpm)} wpm. You typed at ${Math.round(stats.wpm)}.`);
      break;
    }
    case "blind": {
      const wrong = stats.slips ?? wrongKeys(record);
      out.push(
        wrong === 0
          ? "No mistakes, and you could not see any of it."
          : `You made ${wrong} ${plural(wrong, "mistake", "mistakes")} you could not see. The word history shows where.`,
      );
      break;
    }
    case "missed-words": {
      const n = input.forgiven ?? 0;
      out.push(
        n === 0
          ? "No word was right every time yet. They stay on your list."
          : `${n} ${plural(n, "word was", "words were")} right every time. ${plural(n, "It moves", "They move")} down your list.`,
      );
      break;
    }
    case "numpad": {
      out.push(`${keystrokesPerHour(stats).toLocaleString("en-US")} keystrokes per hour.`);
      const off = input.offPad ?? 0;
      if (off > 0) {
        out.push(`${off} ${plural(off, "key", "keys")} came from the number row. Keep your hand on the number pad for this drill.`);
      }
      break;
    }
    case "daily": {
      const d = input.daily;
      if (d?.today) {
        const result = `${Math.round(d.today.wpm)} wpm at ${Math.floor(d.today.accuracy)}%`;
        const streak = `You have played ${d.streak} ${plural(d.streak, "day", "days")} in a row.`;
        out.push(
          d.counted
            ? `Today's result is saved: ${result}. ${streak}`
            : `Today's counted result stays ${result}. This run was extra practice. ${streak}`,
        );
      }
      break;
    }
    case "books": {
      const b = input.book;
      if (b) {
        const gap = leftOutNote(b.leftOut ?? []);
        if (!b.last) out.push(`Page ${b.page + 1} of ${b.pages} is done. Your bookmark is saved.`);
        if (gap) out.push(gap);
        // Pages are left out, so the end is never "the whole book"; with a gap after it, this was not the last page either.
        if (b.last) out.push(`${gap ? "" : "That was the last page. "}You have reached the end of the book.`);
      }
      break;
    }
    case "dictation":
    case "memory": {
      const right = stats.words.filter((w) => w.correct).length;
      out.push(`${right} of ${total} ${plural(total, "word", "words")} right ${input.modeId === "dictation" ? "by ear" : "from memory"}.`);
      break;
    }
  }

  const wrongShift = input.wrongShift ?? 0;
  if (wrongShift > 0) {
    // "The letter" only when every slip was a capital. With a symbol among them, or unknown, it is "the key".
    const letters = (input.wrongCapitals ?? 0) >= wrongShift;
    out.push(`${wrongShift === 1 ? "One key was" : `${wrongShift} keys were`} typed with the wrong Shift key. ${shiftRule(letters)}`);
  }
  return out;
}
