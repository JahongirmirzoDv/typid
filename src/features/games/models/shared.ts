/**
 * Small pieces the game models share. Like the engine, the models are pure:
 * time arrives as `dtMs`, randomness as an `Rng`, and every function returns a
 * new state instead of changing the one it was given.
 */
import { isCleanWord } from "@/engine/generate/words";
import type { Rng } from "@/engine/rng";

/** Space and Enter are never an answer in the arcade games, so they are never a mistake either. */
export function isBlank(ch: string): boolean {
  return ch === " " || ch === "\n" || ch === "\r" || ch === "\t";
}

/**
 * A made-up group of `length` letters from `letters`, for when no real word
 * fits the keys a learner knows. `first` fixes the opening letter. No letter
 * comes three times running when there is another to use, and rude letter runs
 * are avoided.
 */
export function letterGroup(letters: readonly string[], length: number, rng: Rng, first?: string): string {
  const make = (): string => {
    const out: string[] = first === undefined ? [] : [first];
    while (out.length < length) {
      const i = out.length;
      const twice = i >= 2 && out[i - 1] === out[i - 2];
      const options = twice && letters.length > 1 ? letters.filter((l) => l !== out[i - 1]) : letters;
      out.push(rng.pick(options));
    }
    return out.join("");
  };
  let group = make();
  for (let tries = 0; tries < 20 && !isCleanWord(group); tries++) group = make();
  return group;
}

/** The distinct lower-case letters of a list, in the order given. */
export function lowerLetters(chars: readonly string[]): string[] {
  const seen = new Set<string>();
  for (const ch of chars) if (ch.length === 1 && ch >= "a" && ch <= "z") seen.add(ch);
  return [...seen];
}

/** The words of `pool` spelled only with `letters`, at least `minLength` long, without repeats. */
export function wordsOf(pool: readonly string[], letters: readonly string[], minLength = 1, maxLength = Infinity): string[] {
  const allowed = new Set(letters);
  const seen = new Set<string>();
  for (const word of pool) {
    if (word.length < minLength || word.length > maxLength || seen.has(word)) continue;
    let fits = true;
    for (const ch of word) {
      if (!allowed.has(ch)) {
        fits = false;
        break;
      }
    }
    if (fits) seen.add(word);
  }
  return [...seen];
}
