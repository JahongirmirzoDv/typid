/**
 * Things to type that are built round symbols: email and web addresses, sums,
 * bracket pairs and short symbol drills.
 */
import type { Rng } from "../rng";

/**
 * The only domains the generators use. They are set aside for examples and
 * documentation, so no address made here can belong to anyone.
 */
export const EXAMPLE_DOMAINS: readonly string[] = ["example.com", "example.org", "example.net"];

/** Made-up names are one word from each list: "quiet.river", "blue-kite". */
const NAME_FIRST = ["blue", "red", "green", "quiet", "sunny", "happy", "swift", "calm", "brave", "kind", "bright", "little"];
const NAME_SECOND = ["fox", "owl", "kite", "river", "stone", "maple", "cloud", "tiger", "panda", "comet", "garden", "harbor"];

const LOWER_LETTERS: readonly string[] = [..."abcdefghijklmnopqrstuvwxyz"];

/** An opening bracket's partner, and the other way round. */
const CLOSER: Readonly<Record<string, string>> = { "(": ")", "[": "]", "{": "}", "<": ">" };
const OPENER: Readonly<Record<string, string>> = { ")": "(", "]": "[", "}": "{", ">": "<" };

const WRAPPING = "\"'`";
const JOINING = "-/_&+=|\\^*";
const LEADING = "@#$~";

/**
 * Hands out the items of `xs` in shuffled rounds, so over any stretch each
 * item comes up equally often, and never twice in a row across a round's end.
 */
function inTurn<T>(xs: readonly T[], rng: Rng): () => T {
  let round: T[] = [];
  let last: T | undefined;
  return () => {
    if (round.length === 0) {
      round = rng.shuffle(xs);
      // Shuffled rounds can meet end to start on the same item: swap it away.
      if (round.length > 1 && round[0] === last) [round[0], round[1]] = [round[1], round[0]];
    }
    last = round.shift() as T;
    return last;
  };
}

/**
 * Puts a symbol on a word the way it is usually written, so a new symbol key
 * can be practised with real words:
 * - quotes and the backtick go round the word: `"sad"`;
 * - a bracket goes round it with its partner: `(sad)`, whichever of the two is given;
 * - `- / _ & + = | \ ^ *` join it to `partner` (or to itself): `well-made`;
 * - `@ # $ ~` go in front: `#sad`;
 * - anything else goes after: `sad;`, `sad%`.
 *
 * `allowed`, when given, is the set of characters the learner knows: a bracket
 * whose partner is not in it is used alone (`(sad`).
 */
export function attachSymbol(
  word: string,
  symbol: string,
  opts: { partner?: string; allowed?: ReadonlySet<string> } = {},
): string {
  const knows = (ch: string) => !opts.allowed || opts.allowed.has(ch);
  if (symbol.length !== 1) return word + symbol;
  if (WRAPPING.includes(symbol)) return symbol + word + symbol;
  if (CLOSER[symbol]) return symbol + word + (knows(CLOSER[symbol]) ? CLOSER[symbol] : "");
  if (OPENER[symbol]) return (knows(OPENER[symbol]) ? OPENER[symbol] : "") + word + symbol;
  if (JOINING.includes(symbol)) return word + symbol + (opts.partner ?? word);
  if (LEADING.includes(symbol)) return symbol + word;
  return word + symbol;
}

/** A made-up name such as "quiet.river" or "bluekite7": two words, a joiner, sometimes a number. */
function madeUpName(rng: Rng, joiners: readonly string[]): string {
  const name = rng.pick(NAME_FIRST) + rng.pick(joiners) + rng.pick(NAME_SECOND);
  return rng.next() < 0.3 ? name + String(1 + rng.int(99)) : name;
}

/**
 * `count` email addresses such as "quiet.river@example.org": a neutral made-up
 * name at one of the reserved example domains, all in lower case.
 */
export function emails(rng: Rng, count: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < count; i++) out.push(`${madeUpName(rng, [".", "_", "-", ""])}@${rng.pick(EXAMPLE_DOMAINS)}`);
  return out;
}

/**
 * `count` web addresses on the reserved example domains, from a bare
 * "https://example.com" to "https://www.example.org/maple/blue-kite?id=42".
 * Some have a page name (".html"), a query ("?id=42") or a fragment ("#top").
 */
export function urls(rng: Rng, count: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    let url = rng.next() < 0.85 ? "https://" : "http://";
    if (rng.next() < 0.3) url += "www.";
    url += rng.pick(EXAMPLE_DOMAINS);

    const segments = rng.weighted([0, 1, 2], [2, 5, 3]);
    for (let s = 0; s < segments; s++) {
      url += "/" + (rng.next() < 0.4 ? `${rng.pick(NAME_FIRST)}-${rng.pick(NAME_SECOND)}` : rng.pick(NAME_SECOND));
    }
    // A page name, query or fragment only makes sense after a path.
    if (segments > 0) {
      const ending = rng.next();
      if (ending < 0.15) url += ".html";
      else if (ending < 0.35) url += `?${rng.pick(["id", "page", "q"])}=${1 + rng.int(99)}`;
      else if (ending < 0.45) url += `#${rng.pick(["top", "about", "notes"])}`;
    }
    out.push(url);
  }
  return out;
}

/**
 * `count` true statements in whole numbers, spaced the way they are usually
 * typed: "(3 + 4) * 2 = 14", "18 / 6 = 3", "7^2 = 49", "5 < 12". They use
 * `+ - * / ^ ( ) = < >`, and no result is negative or a fraction.
 */
export function mathExpressions(rng: Rng, count: number): string[] {
  /** A whole number from `lo` to `hi`, both included. */
  const between = (lo: number, hi: number) => lo + rng.int(hi - lo + 1);

  const forms: (() => string)[] = [
    () => {
      const a = between(1, 50);
      const b = between(1, 50);
      return `${a} + ${b} = ${a + b}`;
    },
    () => {
      const b = between(1, 40);
      const a = b + between(0, 40);
      return `${a} - ${b} = ${a - b}`;
    },
    () => {
      const a = between(2, 12);
      const b = between(2, 12);
      return `${a} * ${b} = ${a * b}`;
    },
    () => {
      const a = between(1, 12);
      const b = between(2, 12);
      return `${a * b} / ${b} = ${a}`;
    },
    () => {
      const a = between(1, 9);
      const b = between(1, 9);
      const c = between(2, 9);
      return `(${a} + ${b}) * ${c} = ${(a + b) * c}`;
    },
    () => {
      const a = between(2, 9);
      const c = between(1, 9);
      const b = c + between(1, 9);
      return `${a} * (${b} - ${c}) = ${a * (b - c)}`;
    },
    () => {
      const a = between(1, 20);
      const b = between(2, 9);
      const c = between(2, 9);
      return `${a} + ${b} * ${c} = ${a + b * c}`;
    },
    () => {
      const a = between(2, 12);
      return `${a}^2 = ${a * a}`;
    },
    () => {
      const a = between(0, 98);
      const b = a + between(1, 50);
      return rng.next() < 0.5 ? `${a} < ${b}` : `${b} > ${a}`;
    },
  ];

  const out: string[] = [];
  for (let i = 0; i < count; i++) out.push(rng.pick(forms)());
  return out;
}

/** Short things that go inside brackets: names a learner might see in code. */
const BRACKET_WORDS = ["id", "key", "name", "item", "list", "row", "sum", "max"];

/**
 * `count` bracket pairs with something short inside: "[a]", "{x}", "(n)",
 * "[42]", "{key}", and now and then an empty pair "()" or one pair inside
 * another "[(a)]". `brackets` lists the pairs to use as two-character strings,
 * so a lesson can keep to the ones learned so far; all are used equally.
 */
export function bracketPairs(rng: Rng, count: number, brackets: readonly string[] = ["()", "[]", "{}"]): string[] {
  const pairs = [...new Set(brackets)].filter((b) => b.length === 2);
  if (pairs.length === 0 || count <= 0) return [];

  const inside = (): string => {
    const kind = rng.next();
    if (kind < 0.5) return rng.pick(LOWER_LETTERS);
    if (kind < 0.7) return String(rng.int(100));
    if (kind < 0.9) return rng.pick(BRACKET_WORDS);
    return "";
  };

  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const outer = rng.pick(pairs);
    let content = inside();
    if (pairs.length > 1 && rng.next() < 0.15) {
      const inner = rng.pick(pairs.filter((p) => p !== outer));
      content = inner[0] + content + inner[1];
    }
    out.push(outer[0] + content + outer[1]);
  }
  return out;
}

/**
 * `count` groups of three or four characters that mix the given symbols with
 * letters, for learning where a symbol is: "a@a", "#f#", "jk$", "d@#". Each
 * group is built round one symbol and the symbols take turns, so every symbol
 * gets an equal share. `letters` defaults to a-z; pass the letters a learner
 * knows to keep to those.
 */
export function symbolDrill(
  symbols: readonly string[],
  rng: Rng,
  count: number,
  opts: { letters?: readonly string[] } = {},
): string[] {
  const syms = [...new Set(symbols)].filter((s) => s.length > 0);
  if (syms.length === 0 || count <= 0) return [];
  const letters = opts.letters && opts.letters.length > 0 ? opts.letters : LOWER_LETTERS;
  const nextSymbol = inTurn(syms, rng);

  /** s: the group's symbol; t: a different symbol; l, m: letters. */
  const alone: ((s: string, l: string, m: string) => string)[] = [
    (s, l) => l + s + l,
    (s, l) => s + l + s,
    (s, l, m) => l + m + s,
    (s, l, m) => s + l + m,
    (s, l, m) => l + s + m,
    (s, l) => l + s + l + s,
  ];
  const paired: ((s: string, t: string, l: string) => string)[] = [
    (s, t, l) => l + s + t,
    (s, t, l) => s + t + l,
    (s, t, l) => s + l + t,
  ];

  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const s = nextSymbol();
    const l = rng.pick(letters);
    const m = rng.pick(letters);
    if (syms.length > 1 && rng.next() < 0.25) {
      const t = rng.pick(syms.filter((x) => x !== s));
      out.push(rng.pick(paired)(s, t, l));
    } else {
      out.push(rng.pick(alone)(s, l, m));
    }
  }
  return out;
}

/** How a plain character (u) and its shifted partner (s) are mixed in one group. */
const SHIFT_PATTERNS = ["us", "su", "usu", "sus", "uus", "ssu", "usus", "susu"];

/**
 * `count` short groups that practise a key with and without Shift. Each entry
 * of `pairs` is [unshifted, shifted], such as ["1", "!"] or ["a", "A"], and
 * each group uses both characters of one pair: "1!", "!1!", "11!". The pairs
 * take turns, so every key gets an equal share.
 */
export function shiftedPairs(pairs: readonly (readonly [string, string])[], rng: Rng, count: number): string[] {
  const usable = pairs.filter(([plain, shifted]) => plain.length > 0 && shifted.length > 0);
  if (usable.length === 0 || count <= 0) return [];
  const nextPair = inTurn(usable, rng);

  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const [plain, shifted] = nextPair();
    let group = "";
    for (const ch of rng.pick(SHIFT_PATTERNS)) group += ch === "u" ? plain : shifted;
    out.push(group);
  }
  return out;
}
