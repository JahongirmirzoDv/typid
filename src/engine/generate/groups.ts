/**
 * Practice for letter groups (the common pairs, triples and word endings):
 * the group typed on its own, then real words that contain it.
 */
import type { Rng } from "../rng";

/** How many of the commonest matching words a drill chooses its examples from. */
const EXAMPLE_POOL = 20;

/**
 * The first `limit` words of `pool`, in pool order, that contain `group`
 * anywhere in them. An empty group matches nothing.
 */
export function wordsContaining(pool: readonly string[], group: string, limit: number): string[] {
  const out: string[] = [];
  if (group.length === 0) return out;
  for (const word of pool) {
    if (out.length >= limit) break;
    if (word.includes(group)) out.push(word);
  }
  return out;
}

/**
 * Letter-group practice such as "th th the then". The groups come in random
 * order, one block each: the group typed `repeat` times (default 2) and, when
 * a `pool` of words is given, `wordsPerGroup` (default 2) different words that
 * contain it, chosen from the commonest twenty.
 *
 * `count` is the number of items wanted: the drill goes round the groups
 * again, in a new order and never the same group twice running, until it has
 * that many, and the last block is cut short to fit. Without `count` every
 * group gets exactly one block.
 */
export function groupDrill(
  groups: readonly string[],
  rng: Rng,
  opts: { repeat?: number; count?: number; pool?: readonly string[]; wordsPerGroup?: number } = {},
): string[] {
  const gs = [...new Set(groups)].filter((g) => g.length > 0);
  if (gs.length === 0) return [];
  const repeat = Math.max(1, Math.floor(opts.repeat ?? 2));
  const perGroup = Math.max(0, Math.floor(opts.wordsPerGroup ?? 2));

  const block = (group: string): string[] => {
    const items: string[] = Array.from({ length: repeat }, () => group);
    if (opts.pool && perGroup > 0) {
      const examples = wordsContaining(opts.pool, group, EXAMPLE_POOL);
      items.push(...rng.shuffle([...new Set(examples)]).slice(0, perGroup));
    }
    return items;
  };

  const out: string[] = [];
  let last: string | undefined;
  const round = (): void => {
    const order = rng.shuffle(gs);
    // A new round must not open with the group that closed the last one.
    if (order.length > 1 && order[0] === last) [order[0], order[1]] = [order[1], order[0]];
    for (const g of order) {
      out.push(...block(g));
      last = g;
    }
  };

  if (opts.count === undefined) {
    round();
    return out;
  }
  while (out.length < opts.count) round();
  return out.slice(0, Math.max(0, opts.count));
}
