export function mean(xs: readonly number[]): number {
  if (xs.length === 0) return 0;
  let sum = 0;
  for (const x of xs) sum += x;
  return sum / xs.length;
}

/** Population standard deviation. */
export function stdDev(xs: readonly number[]): number {
  if (xs.length === 0) return 0;
  const m = mean(xs);
  let sq = 0;
  for (const x of xs) sq += (x - m) ** 2;
  return Math.sqrt(sq / xs.length);
}

/**
 * Maps a coefficient of variation (st-dev / mean) to a 0–100 consistency score.
 * 0 variation gives 100; the score falls smoothly towards 0 as variation grows.
 * The curve matches Monkeytype's published formula, so consistency numbers are comparable.
 */
export function consistencyFromVariation(variation: number): number {
  return 100 * (1 - Math.tanh(variation + variation ** 3 / 3 + variation ** 5 / 5));
}

/**
 * @deprecated The old name of `consistencyFromVariation`. Nothing in `src/engine` uses it;
 * delete it once `features/test/zen.ts` and `content/guides/guides.test.ts` import the new name.
 */
export const kogasa = consistencyFromVariation;

export function round2(x: number): number {
  return Math.round((x + Number.EPSILON) * 100) / 100;
}

export function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

/** Characters-per-duration to words per minute, at 5 characters per word. */
export function charsToWpm(chars: number, ms: number): number {
  if (ms <= 0) return 0;
  return chars / 5 / (ms / 60000);
}
