/**
 * Seeded random numbers. Lessons and daily challenges must produce the same
 * text every time for the same seed, so nothing in the engine or content code
 * calls `Math.random()`.
 */
export interface Rng {
  /** A number in [0, 1). */
  next(): number;
  /** An integer in [0, maxExclusive). */
  int(maxExclusive: number): number;
  pick<T>(xs: readonly T[]): T;
  /** A shuffled copy; the input is left untouched. */
  shuffle<T>(xs: readonly T[]): T[];
  /** Picks one item with probability proportional to its weight. */
  weighted<T>(xs: readonly T[], weights: readonly number[]): T;
}

function hash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createRng(seed: number | string): Rng {
  let a = typeof seed === "number" ? seed >>> 0 : hash(seed);

  // mulberry32
  const next = (): number => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const int = (maxExclusive: number): number => Math.floor(next() * maxExclusive);

  return {
    next,
    int,
    pick: (xs) => xs[int(xs.length)],
    shuffle: (xs) => {
      const out = xs.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = int(i + 1);
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
    weighted: (xs, weights) => {
      let total = 0;
      for (const w of weights) total += Math.max(0, w);
      let r = next() * total;
      for (let i = 0; i < xs.length; i++) {
        r -= Math.max(0, weights[i]);
        if (r < 0) return xs[i];
      }
      // Rounding can leave r at exactly 0: fall back to the last item with weight.
      for (let i = xs.length - 1; i >= 0; i--) if (weights[i] > 0) return xs[i];
      return xs[xs.length - 1];
    },
  };
}
