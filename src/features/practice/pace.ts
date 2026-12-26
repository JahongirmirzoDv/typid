/**
 * The pace bars: how far along the text the typist is, and how far someone
 * typing at a steady speed would be by now. Pure numbers; `PaceBars.tsx` draws them.
 */

interface Typed {
  target: string;
  typed: string;
  sep: string;
}

/** Characters to type in the whole text, counting the space or Enter after a word. */
export function totalChars(words: readonly Pick<Typed, "target" | "sep">[]): number {
  let n = 0;
  for (const w of words) n += w.target.length + (w.sep === "" ? 0 : 1);
  return n;
}

/**
 * How far the typist is through the text, 0 to 1, by characters: every word
 * before the current one, plus the letters typed in the current word (never
 * more than it has).
 */
export function ownFraction(words: readonly Typed[], wordIndex: number): number {
  const total = totalChars(words);
  if (total === 0) return 0;
  let n = 0;
  const last = Math.min(wordIndex, words.length - 1);
  for (let i = 0; i < last; i++) n += words[i].target.length + (words[i].sep === "" ? 0 : 1);
  const current = words[last];
  if (current) n += Math.min(current.typed.length, current.target.length);
  return Math.min(1, n / total);
}

/** How far a typist at a steady `wpm` is after `elapsedMs`, 0 to 1. A word is five characters. */
export function paceFraction(wpm: number, elapsedMs: number, total: number): number {
  if (total <= 0 || wpm <= 0 || elapsedMs <= 0) return 0;
  return Math.min(1, (wpm * 5 * elapsedMs) / 60_000 / total);
}

/** How many words the typist is ahead of the pace (negative when behind). A word is five characters. */
export function leadInWords(own: number, pace: number, total: number): number {
  return ((own - pace) * total) / 5;
}
