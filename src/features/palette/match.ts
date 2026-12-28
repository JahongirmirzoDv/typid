/**
 * The search behind the command palette and the settings search box: the words
 * typed, or how they start, looked for in names, keywords and the line about a
 * thing. British and American spelling count as one, and a slip of one letter
 * is forgiven when nothing else fits. Pure, so it is tested without a browser.
 */

export interface Matchable {
  /** The name shown, and the text a match counts most in. */
  title: string;
  /** Other names for the very same thing: "numpad" for the number pad. They count as much as the title. */
  names?: readonly string[];
  /** What people may type when this is what they need. A whole phrase counts almost as much as a name. */
  phrases?: readonly string[];
  /** The keys it is about, compared as they are written: "ciw", "@". */
  keys?: readonly string[];
  /** The kind of thing it is: "Theme", "Go to", a settings section. */
  group?: string;
  /** Other words that should find it. */
  keywords?: string;
  /** The line about it. It is looked into last. */
  about?: string;
  /** What it is a part of, in one word. "undo" and "undo in vim" both find a command of Vim. */
  topic?: string;
  /** One of the main pages: they stay on top while only a few letters are typed. */
  menu?: true;
  /** Shown only when something is typed that finds it. For the long lists of pages. */
  quiet?: true;
}

/** No more than this many of the quiet ones answer a query: a list to read at a glance. */
export const MOST_QUIET = 8;

/** With no more letters than this, the main pages come first. */
const FEW_LETTERS = 3;

/** Lower-case, with punctuation turned into single spaces. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Spellings that differ by country, each brought to the same one. They also work on a word that is half typed. */
const SPELLINGS: readonly (readonly [RegExp, string])[] = [
  [/^practis/, "practic"],
  [/^(col|behavi|neighb|fav)ou/, "$1o"],
  [/^centre/, "center"],
  [/^(synchron|organ|memor|custom)is/, "$1iz"],
  [/^grey/, "gray"],
];

/** A word as it is compared: one spelling, and one form for one and many. */
function plain(word: string): string {
  const spelled = SPELLINGS.reduce((w, [from, to]) => w.replace(from, to), word);
  return spelled.replace(/^(.{2,}[^s])s$/, "$1");
}

const wordsOf = (text: string): string[] => normalize(text).split(" ").filter(Boolean).map(plain);

/** Words that say nothing about what is looked for, here where everything is about typing. */
const SMALL = new Set(wordsOf("a an and the to of in on at with for from my me i am it is do does how can what where which that this want need please typing type learn"));

const without = (words: readonly string[], drop: (word: string) => boolean): readonly string[] => {
  const kept = words.filter((w) => !drop(w));
  return kept.length > 0 ? kept : words;
};
const meant = (words: readonly string[]) => without(words, (w) => SMALL.has(w));

/** "ctrl r", "Ctrl+R", "<C-r>" and "^r" as the lists write it: "Ctrl-r". */
const asKeys = (typed: string) =>
  typed.replace(/^(?:<c-(.)>|(?:ctrl|control|strg)[\s+-]*(\S)|\^(\S))$/i, (_all, a, b, c) => `Ctrl-${(a ?? b ?? c).toLowerCase()}`);

/** A name in the forms a query is held against. */
interface Name {
  full: string;
  /** Without the small words. */
  meant: string;
  /** Without the spaces: "homerow". */
  joined: string;
}

interface Entry {
  names: Name[];
  phrases: Name[];
  /** The words of the names; of phrases, group and keywords; and of the line about it. */
  own: string[];
  extra: string[];
  about: string[];
  /** `extra` in one piece. */
  extraText: string;
}

function nameOf(text: string): Name {
  const words = wordsOf(text);
  return { full: words.join(" "), meant: meant(words).join(" "), joined: plain(normalize(text).replaceAll(" ", "")) };
}

const entries = new WeakMap<Matchable, Entry>();
function entryOf(item: Matchable): Entry {
  let entry = entries.get(item);
  if (!entry) {
    const names = [item.title, ...(item.names ?? [])];
    const phrases = item.phrases ?? [];
    const extra = [...phrases, item.group ?? "", item.keywords ?? "", item.topic ?? ""].flatMap(wordsOf);
    entry = {
      names: names.map(nameOf),
      phrases: phrases.map(nameOf),
      own: names.flatMap(wordsOf),
      extra,
      about: wordsOf(item.about ?? ""),
      extraText: extra.join(" "),
    };
    entries.set(item, entry);
  }
  return entry;
}

/** True when a word starts with what was typed. */
type Fits = (word: string, typed: string) => boolean;
const starts: Fits = (word, typed) => word.startsWith(typed);

/** Long enough that a word written as one, or with a slip in it, is not taken for another. */
const JOINED_FROM = 5;
const SLIP_FROM = 4;

/** Like `starts`, but one letter may be wrong, missing or too many, or two may be swapped. */
const nearly: Fits = (word, typed) => {
  if (word.startsWith(typed)) return true;
  if (typed.length < SLIP_FROM) return false;
  let at = 0;
  while (at < typed.length && typed[at] === word[at]) at++;
  const rest = typed.slice(at);
  const left = word.slice(at);
  return (
    left.slice(1).startsWith(rest.slice(1)) || // one is wrong
    left.slice(1).startsWith(rest) || // one is missing
    left.startsWith(rest.slice(1)) || // one is too many
    (rest.length > 1 && left[0] === rest[1] && left[1] === rest[0] && left.slice(2).startsWith(rest.slice(2))) // two are swapped
  );
};

function rankOf(query: Query, entry: Entry, inside: boolean, fits: Fits): number | null {
  const { full, meant: short, joined, own } = query;

  let best = Infinity;
  const found = (rank: number) => {
    if (rank < best) best = rank;
  };
  for (const name of entry.names) {
    if (name.full === full) return 0;
    if (name.meant === short) found(0.1);
    if (joined.length >= JOINED_FROM && name.joined === joined) found(0.2);
    if (name.full.startsWith(full)) found(1);
    if (joined.length >= JOINED_FROM && name.joined.startsWith(joined)) found(1.2);
    if (` ${name.full}`.includes(` ${full}`)) found(2);
    if (inside && full.length >= FEW_LETTERS && name.full.includes(full)) found(3);
  }
  if (best <= 1) return best;
  if (entry.phrases.some((p) => p.full === full || p.meant === short)) found(1.5);
  if (own.length > 1 && own.every((w) => entry.own.some((word) => fits(word, w)))) found(2.5);
  if (best < Infinity) return best;

  if (` ${entry.extraText}`.includes(` ${full}`)) return 4;
  if (inside && full.length >= FEW_LETTERS && entry.extraText.includes(full)) return 5;
  const near = [...entry.own, ...entry.extra];
  if (own.every((w) => near.some((word) => fits(word, w)))) return own.length > 1 ? 6 : 4;
  if (own.every((w) => near.some((word) => fits(word, w)) || entry.about.some((word) => fits(word, w)))) return 7;
  return null;
}

/** What was typed, taken apart once for the whole list. */
interface Query extends Name {
  /** The words that say something. */
  own: string[];
}

function queryOf(text: string): Query {
  const name = nameOf(text);
  return { ...name, own: name.meant.split(" ") };
}

interface Asked {
  keys: string;
  words: string[];
  whole: Query;
  /** The query without this topic, by topic. Null when it is not named, or when nothing is left. */
  within: Map<string, Query | null>;
}

function ask(query: string): Asked {
  const typed = query.trim();
  return { keys: asKeys(typed), words: normalize(typed).split(" ").filter(Boolean), whole: queryOf(typed), within: new Map() };
}

function withoutTopic(asked: Asked, topic: string): Query | null {
  let query = asked.within.get(topic);
  if (query === undefined) {
    // "undo in vim": without the topic, "in" is one word too many.
    const rest = asked.words.length > 1 && asked.words.includes(topic) ? asked.words.filter((w) => w !== topic && !SMALL.has(w)) : [];
    query = rest.length > 0 ? queryOf(rest.join(" ")) : null;
    asked.within.set(topic, query);
  }
  return query;
}

function rank(asked: Asked, item: Matchable, fits: Fits): number | null {
  if (asked.keys === "") return 0;
  if (item.keys?.includes(asked.keys)) return 0;
  if (asked.words.length === 0) {
    // Signs alone, such as the title of the lesson "( )": what has all of them among its keys.
    const signs = [...asked.keys.replace(/\s+/g, "")];
    return signs.every((sign) => item.keys?.includes(sign)) ? 0.1 : null;
  }

  const entry = entryOf(item);
  // The quiet ones are many, so letters from the middle of a word do not find them.
  const inside = !item.quiet;
  const plainly = rankOf(asked.whole, entry, inside, fits);
  const topical = item.topic ? withoutTopic(asked, item.topic) : null;
  const within = topical ? rankOf(topical, entry, inside, fits) : null;
  return within === null ? plainly : Math.min(within + 0.1, plainly ?? Infinity);
}

/**
 * How well an item answers a query. Lower is better; null means no match.
 *
 * 0 a name or the keys are the query · 1 a name starts with it · 1.5 a phrase
 * is the query · 2 a word in a name starts with it · 2.5 the names have all of
 * its words · 3 a name contains it · 4 a word in the phrases, the group or the
 * keywords starts with it · 5 they contain it · 6 every word of the query is
 * found somewhere · 7 the same, with the line about it. A little is added where
 * only the small words or the spaces differ.
 */
export function matchRank(query: string, item: Matchable): number | null {
  return rank(ask(query), item, starts);
}

/**
 * The items that match, best first. Where two match equally well, the quiet
 * one comes later, and otherwise they keep the order they came in.
 */
export function filterByQuery<T extends Matchable>(items: readonly T[], query: string): T[] {
  if (query.trim() === "") return items.filter((item) => !item.quiet);
  const typed = normalize(query);
  const letters = typed.length;
  /** A main page whose own name starts this way. Its other names do not lift it: "s" is for Stats, not for "Speed test". */
  const onTop = (item: T) => item.menu && letters <= FEW_LETTERS && normalize(item.title).startsWith(typed);

  const asked = ask(query);
  const ranked = (fits: Fits) => {
    const out: { item: T; rank: number; at: number }[] = [];
    items.forEach((item, at) => {
      const r = rank(asked, item, fits);
      if (r === null) return;
      // One or two letters start too many words to list them all.
      if (item.quiet && letters < FEW_LETTERS && r >= 1) return;
      out.push({ item, rank: onTop(item) ? r - FEW_LETTERS : r, at });
    });
    return out;
  };
  const exact = ranked(starts);
  const found = exact.length > 0 ? exact : ranked(nearly);

  found.sort((a, b) => a.rank - b.rank || Number(a.item.quiet ?? false) - Number(b.item.quiet ?? false) || a.at - b.at);
  let quiet = 0;
  return found.filter(({ item }) => !item.quiet || ++quiet <= MOST_QUIET).map(({ item }) => item);
}
