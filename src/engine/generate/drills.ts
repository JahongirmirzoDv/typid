/**
 * The building blocks of a key lesson: the drills that follow "meet the key"
 * in the teaching script, from repeating one key to real words that use it.
 * Each returns a list of things to type; the caller turns them into tokens.
 */
import type { Rng } from "../rng";
import { attachSymbol } from "./symbols";
import { isCleanWord, pseudoWords, randomWords, wordsUsing } from "./words";

/** The share of "tell apart" prompts that are the new key. */
const TELL_APART_SHARE = 0.4;

/** How many different words a new key needs before made-up words are no longer added. */
const ENOUGH_WORDS = 6;

/** How many of the latest lesson words a new word must differ from. */
const REPEAT_WINDOW = 3;

const isLowerLetter = (ch: string) => ch.length === 1 && ch >= "a" && ch <= "z";
const isUpperLetter = (ch: string) => ch.length === 1 && ch >= "A" && ch <= "Z";
const distinct = (xs: readonly string[]) => [...new Set(xs)].filter((x) => x.length > 0);

/**
 * Splits `total` over `keys` as evenly as it can; when it does not divide,
 * randomly chosen keys get one more.
 */
function share(keys: readonly string[], total: number, rng: Rng): Map<string, number> {
  const counts = new Map<string, number>();
  if (keys.length === 0 || total <= 0) return counts;
  const each = Math.floor(total / keys.length);
  const extra = total - each * keys.length;
  rng.shuffle(keys).forEach((key, i) => {
    const n = each + (i < extra ? 1 : 0);
    if (n > 0) counts.set(key, n);
  });
  return counts;
}

/**
 * Lays out the given number of each character in random order so that no
 * character comes three times running. When that cannot be done (one character
 * far outnumbers the rest) it keeps runs as short as the counts allow.
 */
function arrange(counts: ReadonlyMap<string, number>, rng: Rng): string[] {
  const left = new Map(counts);
  let total = 0;
  for (const n of left.values()) total += n;
  const out: string[] = [];

  /**
   * Can what is left still be laid out after a tail of `run` copies of `last`?
   * A character fits in blocks of two between the other characters, so it may
   * have at most 2 for each other character plus what the tail still allows.
   */
  const workable = (last: string, run: number, remaining: number): boolean => {
    for (const [ch, n] of left) {
      const opening = ch === last ? 2 - run : 2;
      if (n > 2 * (remaining - n) + opening) return false;
    }
    return true;
  };

  while (total > 0) {
    const last = out[out.length - 1];
    const run = out.length === 0 ? 0 : out.length > 1 && out[out.length - 2] === last ? 2 : 1;

    const open: string[] = [];
    const safe: string[] = [];
    for (const [ch, n] of left) {
      if (n === 0 || (ch === last && run === 2)) continue;
      open.push(ch);
      // Try the character, see whether the rest can still be finished, and put it back.
      left.set(ch, n - 1);
      if (workable(ch, ch === last ? run + 1 : 1, total - 1)) safe.push(ch);
      left.set(ch, n);
    }

    const remainingOf = (ch: string) => left.get(ch) ?? 0;
    const options = safe.length > 0 ? safe : open.length > 0 ? open : [...left.keys()].filter((ch) => remainingOf(ch) > 0);
    const pick = rng.weighted(options, options.map(remainingOf));
    left.set(pick, remainingOf(pick) - 1);
    total -= 1;
    out.push(pick);
  }
  return out;
}

/**
 * Three-character groups for the first presses of new keys: each key on its
 * own first, in the order given ("fff", "jjj"), then random mixes of two keys
 * ("fjf", "jfj", "ffj", "jff"). Every key takes its turn in the mixes, no mix
 * repeats the one before it, and rude letter runs are avoided. A single key
 * can only be repeated.
 */
export function repeatDrill(keys: readonly string[], rng: Rng, groups = 12): string[] {
  const ks = distinct(keys);
  if (ks.length === 0) return [];
  const out: string[] = [];
  for (const k of ks) if (out.length < groups) out.push(k.repeat(3));

  let turn: string[] = [];
  while (out.length < groups) {
    if (ks.length === 1) {
      out.push(ks[0].repeat(3));
      continue;
    }
    if (turn.length === 0) turn = rng.shuffle(ks);
    const x = turn.shift() as string;
    let group = "";
    for (let tries = 0; tries < 20; tries++) {
      const y = rng.pick(ks.filter((k) => k !== x));
      group = rng.pick([x + y + x, x + x + y, x + y + y]);
      if (group !== out[out.length - 1] && isCleanWord(group)) break;
    }
    out.push(group);
  }
  return out;
}

/**
 * The reach-and-return drill: home key, new key, home key ("ded"), `times`
 * times over, so the finger learns the way there and back. Needs no
 * randomness. A key that is its own home key is simply repeated ("fff").
 */
export function reachReturn(key: string, homeKey: string, times = 10): string[] {
  const out: string[] = [];
  for (let i = 0; i < times; i++) out.push(homeKey + key + homeKey);
  return out;
}

/**
 * Single characters in random order for telling a new key from the keys it is
 * easily confused with (its neighbours and the other keys of the same finger).
 * The new key makes up 40% of the prompts, rounded, and at least one; the
 * rivals share the rest as evenly as they can. No character comes three times
 * running. With no rivals the key is simply repeated.
 */
export function tellApart(key: string, rivals: readonly string[], rng: Rng, count = 20): string[] {
  if (count <= 0) return [];
  const others = distinct(rivals).filter((r) => r !== key);
  if (others.length === 0) return Array.from({ length: count }, () => key);

  const ofKey = Math.min(count, Math.max(1, Math.round(count * TELL_APART_SHARE)));
  const counts = share(others, count - ofKey, rng);
  counts.set(key, ofKey);
  return arrange(counts, rng);
}

/**
 * Single-key prompts that mix new keys into the keys already known. The new
 * keys make up `share` of the prompts (default 40%), split evenly between
 * them; the rest go round the known keys so as many as possible appear. No key
 * comes three times running. If either list is empty the other fills every prompt.
 */
export function mixedKeys(
  newKeys: readonly string[],
  knownKeys: readonly string[],
  rng: Rng,
  count = 30,
  shareOfNew = 0.4,
): string[] {
  if (count <= 0) return [];
  const fresh = distinct(newKeys);
  const known = distinct(knownKeys).filter((k) => !fresh.includes(k));
  if (fresh.length === 0 && known.length === 0) return [];

  let ofNew = Math.min(count, Math.max(0, Math.round(count * shareOfNew)));
  if (known.length === 0) ofNew = count;
  if (fresh.length === 0) ofNew = 0;

  const counts = share(fresh, ofNew, rng);
  for (const [k, n] of share(known, count - ofNew, rng)) counts.set(k, n);
  return arrange(counts, rng);
}

/**
 * `count` random groups of `size` characters drawn from `keys`, such as
 * "fjdk" or "kdjf". A group has at least two different characters when there
 * are two keys to choose from, never the same character three times running,
 * differs from the group before it, and avoids rude letter runs.
 */
export function keyGroups(keys: readonly string[], rng: Rng, count: number, size = 4): string[] {
  const ks = distinct(keys);
  if (ks.length === 0 || count <= 0 || size <= 0) return [];

  const make = (): string => {
    const chars: string[] = [];
    for (let i = 0; i < size; i++) {
      const twice = i >= 2 && chars[i - 1] === chars[i - 2];
      chars.push(rng.pick(twice && ks.length > 1 ? ks.filter((k) => k !== chars[i - 1]) : ks));
    }
    if (ks.length > 1 && size > 1 && chars.every((c) => c === chars[0])) {
      // Only possible for a group of two: swap one of them for another key.
      chars[rng.int(size)] = rng.pick(ks.filter((k) => k !== chars[0]));
    }
    return chars.join("");
  };

  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    let group = make();
    for (let tries = 0; tries < 20 && (!isCleanWord(group) || group === out[i - 1]); tries++) group = make();
    out.push(group);
  }
  return out;
}

/**
 * `count` words for the "real words" step of a key lesson. Every word uses
 * only the `allowed` characters (the new keys count as allowed) and contains
 * at least one new key; the new keys share the words equally. Words of one
 * letter are left out and no word repeats within three words.
 *
 * For each new key the words come from, in order of preference:
 * 1. real words from `pool` that contain it;
 * 2. for a capital letter, real words that start with it, capitalised ("Dad");
 *    for a symbol, real words with the symbol attached the usual way ("sad;",
 *    see `attachSymbol`);
 * 3. made-up words (`pseudoWords`), only while fewer than six different words
 *    were found, so real words still lead.
 *
 * With no new keys it returns any words that fit the allowed characters.
 */
export function lessonWords(
  pool: readonly string[],
  allowed: ReadonlySet<string>,
  newKeys: readonly string[],
  rng: Rng,
  count: number,
): string[] {
  if (count <= 0) return [];
  const fresh = distinct(newKeys);
  const all = new Set<string>([...allowed, ...fresh]);
  const usable = wordsUsing(pool, all, { minLength: 2 });
  const letters = [...all].filter(isLowerLetter);
  /** What made-up words are built from: letters when there are any. */
  const material = letters.length > 0 ? letters : [...all];

  if (fresh.length === 0) {
    const missing = Math.min(ENOUGH_WORDS, count) - new Set(usable).size;
    const madeUp = missing > 0 ? pseudoWords(material, rng, missing) : [];
    return randomWords([...usable, ...madeUp], rng, count);
  }

  /** The candidate words for one new key, topped up with made-up ones to `need`. */
  const candidatesFor = (key: string, need: number): string[] => {
    let found = usable.filter((w) => w.includes(key));
    const short = () => new Set(found).size < need;

    if (short() && isUpperLetter(key)) {
      const lower = key.toLowerCase();
      found = [...found, ...usable.filter((w) => w[0] === lower).map((w) => key + w.slice(1))];
    } else if (short() && !isLowerLetter(key) && usable.length > 0) {
      // A couple of dozen words is plenty of variety for one symbol.
      const bases = rng.shuffle(usable).slice(0, 24);
      found = [...found, ...bases.map((w) => attachSymbol(w, key, { allowed: all, partner: rng.pick(usable) }))];
    }

    if (short()) {
      const missing = need - new Set(found).size;
      const letterKey = isLowerLetter(key) || isUpperLetter(key);
      const madeUp = letterKey
        ? pseudoWords(material, rng, missing, { mustInclude: key })
        : pseudoWords(material, rng, missing).map((w) => attachSymbol(w, key, { allowed: all }));
      found = [...found, ...madeUp];
    }
    return found;
  };

  // Deal the words out to the new keys, then shuffle whose turn each one is.
  const order = rng.shuffle(fresh);
  const turns: string[] = [];
  for (let i = 0; i < count; i++) turns.push(order[i % order.length]);
  const candidates = new Map<string, string[]>();
  for (const key of order) {
    const need = Math.min(ENOUGH_WORDS, turns.filter((k) => k === key).length);
    if (need > 0) candidates.set(key, candidatesFor(key, need));
  }

  const out: string[] = [];
  for (const key of rng.shuffle(turns)) {
    const options = candidates.get(key) ?? [];
    if (options.length === 0) continue;
    const recent = out.slice(-REPEAT_WINDOW);
    // Prefer a word not seen in the last three; failing that, one that differs from the last.
    const unseen = options.filter((w) => !recent.includes(w));
    const notLast = options.filter((w) => w !== out[out.length - 1]);
    out.push(rng.pick(unseen.length > 0 ? unseen : notLast.length > 0 ? notLast : options));
  }
  return out;
}
