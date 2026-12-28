/**
 * The search behind the command palette and the settings search box: plain
 * substring and word-start matching, no fuzzy guessing. Pure, so it is tested
 * without a browser.
 */

export interface Matchable {
  /** The name shown, and the text a match counts most in. */
  title: string;
  /** The kind of thing it is: "Theme", "Go to", a settings section. */
  group?: string;
  /** Other words that should find it. */
  keywords?: string;
  /** Shown only when something is typed that finds it, after all the others. For long lists of pages. */
  quiet?: true;
}

/** Lower-case, with punctuation turned into single spaces. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function startsAWord(text: string, query: string): boolean {
  return ` ${text}`.includes(` ${query}`);
}

/**
 * How well an item answers a query. Lower is better; null means no match.
 *
 * 0 the title is the query · 1 the title starts with it · 2 a word in the
 * title starts with it · 3 the title contains it · 4 a word in the group or
 * keywords starts with it · 5 the group or keywords contain it · 6 every word
 * of the query is found somewhere.
 */
export function matchRank(query: string, item: Matchable): number | null {
  const q = normalize(query);
  if (q === "") return 0;

  const title = normalize(item.title);
  if (title === q) return 0;
  if (title.startsWith(q)) return 1;
  if (startsAWord(title, q)) return 2;
  if (title.includes(q)) return 3;

  const extra = normalize(`${item.group ?? ""} ${item.keywords ?? ""}`);
  if (startsAWord(extra, q)) return 4;
  if (extra.includes(q)) return 5;

  const words = q.split(" ");
  if (words.length > 1) {
    const all = `${title} ${extra}`;
    if (words.every((w) => all.includes(w))) return 6;
  }
  return null;
}

/** The items that match, best first, the quiet ones last. Equal matches keep the order they came in. */
export function filterByQuery<T extends Matchable>(items: readonly T[], query: string): T[] {
  if (normalize(query) === "") return items.filter((item) => !item.quiet);
  const ranked: { item: T; rank: number; at: number }[] = [];
  items.forEach((item, at) => {
    const rank = matchRank(query, item);
    if (rank !== null) ranked.push({ item, rank, at });
  });
  ranked.sort((a, b) => Number(a.item.quiet ?? false) - Number(b.item.quiet ?? false) || a.rank - b.rank || a.at - b.at);
  return ranked.map((r) => r.item);
}
