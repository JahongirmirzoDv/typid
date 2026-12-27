/**
 * A race against a recorded run: where the challenger was at each moment, who
 * won, and the sentences that say so. Pure numbers and words; `RaceBars.tsx`
 * and `RaceResult.tsx` draw them.
 */
import { netChars } from "@/engine/stats";
import type { WordState } from "@/engine/types";
import { totalChars } from "@/features/practice/pace";
import { stepOf, type Challenge } from "./challenge";

/** The characters the challenger had finished `elapsedMs` into their run, moving evenly between two points. */
export function charsAt({ progress, durationMs }: Pick<Challenge, "progress" | "durationMs">, elapsedMs: number): number {
  if (elapsedMs <= 0) return 0;
  if (elapsedMs >= durationMs) return progress[progress.length - 1];
  const step = stepOf(durationMs);
  const i = Math.floor(elapsedMs / step);
  const from = progress[i - 1] ?? 0;
  const length = Math.min(step, durationMs - i * step);
  return from + ((progress[i] - from) * (elapsedMs - i * step)) / length;
}

/**
 * How many characters fill a bar: the whole text, or, in a timed test, whose
 * text never ends, as far as the challenger got.
 */
export function finishLine(challenge: Challenge, words: Parameters<typeof totalChars>[0]): number {
  return challenge.config.mode === "time" ? challenge.progress[challenge.progress.length - 1] : totalChars(words);
}

/** How far apart the two are, in words of five characters: "3 words ahead". */
export function leadText(own: number, theirs: number): string {
  const lead = Math.round((own - theirs) / 5);
  const words = Math.abs(lead);
  if (words === 0) return "level";
  return `${words} ${words === 1 ? "word" : "words"} ${lead > 0 ? "ahead" : "behind"}`;
}

export interface Standing {
  /** How full each bar is, 0 to 1. */
  own: number;
  theirs: number;
  /** True once the challenger's run was over while the learner's goes on. */
  finished: boolean;
  /** How far apart they are; empty before the first key and once the challenger has finished. */
  lead: string;
}

/**
 * Where both are, `elapsedMs` into the race. The bars count the characters
 * finished correctly, which is what the speed is made of. A challenger who
 * left a mistake in the text has fewer of them than the text is long, so the
 * end of their run fills their bar and ends the count: being further along
 * than someone who is already done is not being ahead. A timed test ends for
 * both at once.
 */
export function standing(challenge: Challenge, words: readonly WordState[], wordIndex: number, elapsedMs: number): Standing {
  const own = netChars(words, wordIndex);
  const theirs = charsAt(challenge, elapsedMs);
  const line = finishLine(challenge, words);
  const part = (chars: number) => (line === 0 ? 0 : Math.min(1, chars / line));
  const finished = challenge.config.mode !== "time" && elapsedMs >= challenge.durationMs;
  const started = own > 0 || theirs > 0;
  return { own: part(own), theirs: finished ? 1 : part(theirs), finished, lead: started && !finished ? leadText(own, theirs) : "" };
}

/** "Sam typed 62 WPM with 97% accuracy. Can you beat it?" */
export function invitation({ name, wpm, accuracy }: Challenge): string {
  return `${name || "A friend"} typed ${wpm} WPM with ${accuracy}% accuracy. Can you beat it?`;
}

/** Speed decides, in whole words per minute: the numbers both results show. */
export function outcome(own: number, theirs: number): "won" | "lost" | "draw" {
  if (own === theirs) return "draw";
  return own > theirs ? "won" : "lost";
}

/** Who won, in a few words and one sentence. `own` is the speed the result shows. */
export function verdict(own: number, { name, wpm }: Challenge): { title: string; detail: string } {
  const them = name || "your friend";
  const Them = name || "Your friend";
  switch (outcome(own, wpm)) {
    case "won":
      return { title: "You win!", detail: `You were ${own - wpm} WPM faster than ${them}.` };
    case "draw":
      return { title: "It is a draw!", detail: `You and ${them} both typed ${wpm} WPM.` };
    case "lost":
      return { title: `${Them} wins this one.`, detail: `${Them} was ${wpm - own} WPM faster. You know the text now, so try it again.` };
  }
}
