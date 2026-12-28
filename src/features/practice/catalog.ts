/**
 * The practice modes as a list: titles, one-line descriptions, options and how
 * the player behaves for each. Light on purpose (no word lists, no sentences),
 * so the hub page and route metadata can import it. The builders that make the
 * text live in `builders.ts`; `modes.ts` joins the two.
 */
import { BOOKS } from "@/content/books";
import type { CatalogEntry, Choice, Group, GroupId, LinkEntry, ModeInfo, Needs, OptionDef, WriteEntry } from "./types";

export const GROUPS: readonly Group[] = [
  { id: "speed", title: "Speed", about: "Short, fast runs that push your pace." },
  { id: "accuracy", title: "Accuracy", about: "Slow down and hit the right key every time." },
  { id: "weak", title: "Weak spots", about: "Practice built from your own mistakes and slow keys." },
  { id: "blocks", title: "Building blocks", about: "The letter groups, capitals, numbers and symbols that words are made of." },
  { id: "text", title: "Real text", about: "Quotes, books, code and your own writing." },
];

/** The ten languages of the code mode, in menu order. Mirrors `CODE_LANGUAGES`; checked in the tests. */
export const LANGUAGE_CHOICES: readonly Choice[] = [
  { value: "javascript", label: "JavaScript" },
  { value: "typescript", label: "TypeScript" },
  { value: "python", label: "Python" },
  { value: "html", label: "HTML" },
  { value: "css", label: "CSS" },
  { value: "sql", label: "SQL" },
  { value: "go", label: "Go" },
  { value: "rust", label: "Rust" },
  { value: "c", label: "C" },
  { value: "bash", label: "Bash" },
];

/** The eight fingers that press character keys, left to right. */
export const FINGER_CHOICES: readonly Choice[] = [
  { value: "left-pinky", label: "Left pinky" },
  { value: "left-ring", label: "Left ring finger" },
  { value: "left-middle", label: "Left middle finger" },
  { value: "left-index", label: "Left index finger" },
  { value: "right-index", label: "Right index finger" },
  { value: "right-middle", label: "Right middle finger" },
  { value: "right-ring", label: "Right ring finger" },
  { value: "right-pinky", label: "Right pinky" },
];

const choice = (id: string, label: string, choices: readonly Choice[], fallback: string): OptionDef => ({
  id,
  kind: "choice",
  label,
  choices,
  default: fallback,
});

const select = (id: string, label: string, choices: readonly Choice[], fallback: string): OptionDef => ({
  id,
  kind: "select",
  label,
  choices,
  default: fallback,
});

const counts = (...values: number[]): Choice[] => values.map((n) => ({ value: String(n), label: String(n) }));

const WORDS_OPTION = choice("words", "Words", counts(25, 50, 100), "50");

const TIER_CHOICES: readonly Choice[] = [
  { value: "200", label: "200" },
  { value: "1k", label: "1k" },
  { value: "5k", label: "5k" },
  { value: "10k", label: "10k" },
];

const none = (): Needs => ({});

/** Every entry of the hub, in the order the page shows them within each group. */
export const CATALOG: readonly CatalogEntry[] = [
  // ------------------------------------------------------------------ speed
  {
    id: "sprint",
    group: "speed",
    title: "Word sprints",
    about: "A short dash of common words. Go as fast as you can.",
    trains: "Top speed",
    options: [choice("words", "Words", counts(10, 25, 50), "25")],
    needs: none,
    play: {},
  },
  {
    id: "top-words",
    group: "speed",
    title: "Top words",
    about: "One minute of the most common English words.",
    trains: "Speed on everyday words",
    options: [choice("tier", "Word list", TIER_CHOICES, "200")],
    needs: (o) => ({ tier: tierOf(o.tier) }),
    play: {},
  },
  {
    id: "bursts",
    group: "speed",
    title: "Ten-word bursts",
    about: "Ten short runs of ten words, with a breath between them.",
    trains: "Fast starts",
    options: [],
    needs: none,
    play: {},
  },
  {
    id: "race",
    group: "speed",
    title: "Race your best",
    about: "A bar shows your best run so far. Try to stay ahead of it.",
    trains: "Beating your own record",
    options: [WORDS_OPTION],
    needs: () => ({ best: true }),
    play: {},
  },

  // --------------------------------------------------------------- accuracy
  {
    id: "zero-mistake",
    group: "accuracy",
    title: "Zero mistakes",
    about: "The run ends at your first wrong key. See how far you get.",
    trains: "Care with every key",
    options: [WORDS_OPTION],
    needs: () => ({ tier: "1k" }),
    play: {},
  },
  {
    id: "must-correct",
    group: "accuracy",
    title: "Must correct",
    about: "A wrong key does nothing. You move on only with the right one.",
    trains: "Finding the right key",
    options: [WORDS_OPTION],
    needs: () => ({ tier: "1k" }),
    play: {},
  },
  {
    id: "slow-steady",
    group: "accuracy",
    title: "Slow and steady",
    about: "Follow a pace bar set a little under your usual speed.",
    trains: "An even, calm rhythm",
    options: [],
    needs: () => ({ tier: "1k", average: true }),
    play: {},
  },
  {
    id: "blind",
    group: "accuracy",
    title: "Blind",
    about: "Mistakes stay hidden until the end, so you keep going.",
    trains: "Trusting your fingers",
    options: [WORDS_OPTION],
    needs: () => ({ tier: "1k" }),
    play: { blind: true },
  },

  // ------------------------------------------------------------- weak spots
  {
    id: "trainer",
    group: "weak",
    title: "Smart trainer",
    about: "Drills of real words that lean on your weakest keys.",
    trains: "Your weakest keys",
    href: "/trainer/",
    resultMode: "trainer",
  },
  {
    id: "missed-words",
    group: "weak",
    title: "My missed words",
    about: "The words you got wrong, three times each.",
    trains: "Words that trip you up",
    options: [],
    needs: () => ({ missed: true }),
    play: {},
  },
  {
    id: "slow-pairs",
    group: "weak",
    title: "My slowest letter pairs",
    about: "Your slowest two-letter moves, alone and inside words.",
    trains: "Slow finger moves",
    options: [],
    needs: () => ({ tier: "5k", stats: true }),
    play: {},
  },
  {
    id: "pick-key",
    group: "weak",
    title: "Pick a key",
    about: "Choose one to three keys and type words full of them.",
    trains: "Keys you choose",
    options: [{ id: "keys", kind: "keys", label: "Keys", max: 3, default: "" }],
    needs: () => ({ tier: "5k", stats: true }),
    play: {},
  },
  {
    id: "finger",
    group: "weak",
    title: "One finger",
    about: "Choose a finger and work on the keys it owns.",
    trains: "One finger at a time",
    options: [select("finger", "Finger", FINGER_CHOICES, "left-pinky")],
    needs: () => ({ tier: "5k" }),
    play: {},
  },
  {
    id: "row",
    group: "weak",
    title: "One row",
    about: "Stay on the home, top, bottom or number row.",
    trains: "One row at a time",
    options: [
      choice(
        "row",
        "Row",
        [
          { value: "home", label: "Home" },
          { value: "top", label: "Top" },
          { value: "bottom", label: "Bottom" },
          { value: "number", label: "Number" },
        ],
        "home",
      ),
    ],
    needs: () => ({ tier: "5k" }),
    play: {},
  },

  // -------------------------------------------------------- building blocks
  {
    id: "known-keys",
    group: "blocks",
    title: "Words from keys I know",
    about: "Only the keys the course has taught you: groups of letters at first, then real words.",
    trains: "The keys you have learned",
    options: [],
    needs: () => ({ tier: "5k" }),
    play: {},
  },
  {
    id: "bigrams",
    group: "blocks",
    title: "Common letter pairs",
    about: "The pairs that turn up in almost every word: th, he, in.",
    trains: "Two-letter moves",
    options: [],
    needs: () => ({ tier: "1k" }),
    play: {},
  },
  {
    id: "trigrams",
    group: "blocks",
    title: "Triples and endings",
    about: "Common groups of three letters, and endings such as -ing and -tion.",
    trains: "Letter groups as one move",
    options: [
      choice(
        "set",
        "Groups",
        [
          { value: "both", label: "Both" },
          { value: "trigrams", label: "Triples" },
          { value: "endings", label: "Endings" },
        ],
        "both",
      ),
    ],
    needs: () => ({ tier: "5k" }),
    play: {},
  },
  {
    id: "doubles",
    group: "blocks",
    title: "Double letters",
    about: "Words with a doubled letter: all, see, little.",
    trains: "Pressing one key twice, evenly",
    options: [],
    needs: none,
    play: {},
  },
  {
    id: "one-hand",
    group: "blocks",
    title: "One-hand words",
    about: "Words typed with one hand alone, or with hands taking turns.",
    trains: "Each hand on its own",
    options: [
      choice(
        "hand",
        "Hands",
        [
          { value: "mix", label: "Mix" },
          { value: "left", label: "Left" },
          { value: "right", label: "Right" },
          { value: "alternating", label: "Taking turns" },
        ],
        "mix",
      ),
    ],
    needs: () => ({ tier: "5k" }),
    play: {},
  },
  {
    id: "capitals",
    group: "blocks",
    title: "Capitals",
    about: "Capital letters in words and sentences, with the right Shift key.",
    trains: "Both Shift keys",
    options: [],
    needs: () => ({ tier: "1k" }),
    play: { shiftCheck: true },
  },
  {
    id: "punctuation",
    group: "blocks",
    title: "Punctuation",
    about: "Full stops, commas, question marks and quotes in real sentences.",
    trains: "Punctuation keys",
    options: [
      choice(
        "text",
        "Text",
        [
          { value: "sentences", label: "Sentences" },
          { value: "words", label: "Random words" },
        ],
        "sentences",
      ),
    ],
    needs: (o) => (o.text === "words" ? { tier: "1k" } : {}),
    play: { shiftCheck: true },
  },
  {
    id: "numbers",
    group: "blocks",
    title: "Numbers",
    about: "Dates, times, prices and measures on the number row.",
    trains: "The number row",
    options: [
      choice(
        "kind",
        "Kind",
        [
          { value: "mix", label: "Mix" },
          { value: "dates", label: "Dates" },
          { value: "times", label: "Times" },
          { value: "prices", label: "Prices" },
          { value: "measures", label: "Measures" },
        ],
        "mix",
      ),
    ],
    needs: none,
    play: {},
  },
  {
    id: "symbols",
    group: "blocks",
    title: "Symbols",
    about: "Email addresses, web addresses, sums and brackets.",
    trains: "Symbol keys",
    options: [
      choice(
        "kind",
        "Kind",
        [
          { value: "mix", label: "Mix" },
          { value: "emails", label: "Emails" },
          { value: "urls", label: "Web addresses" },
          { value: "maths", label: "Maths" },
          { value: "brackets", label: "Brackets" },
        ],
        "mix",
      ),
    ],
    needs: none,
    play: {},
  },
  {
    id: "numpad",
    group: "blocks",
    title: "Number pad",
    about: "Key in sums and amounts on the number pad. Press Enter after each one.",
    trains: "Data entry by touch",
    options: [],
    needs: none,
    play: { padCheck: true, lines: 4 },
  },

  // -------------------------------------------------------------- real text
  {
    id: "quotes",
    group: "text",
    title: "Quotes",
    about: "A passage from a classic book.",
    trains: "Real sentences",
    options: [
      choice(
        "length",
        "Length",
        [
          { value: "all", label: "Any" },
          { value: "short", label: "Short" },
          { value: "medium", label: "Medium" },
          { value: "long", label: "Long" },
          { value: "epic", label: "Very long" },
        ],
        "short",
      ),
    ],
    needs: () => ({ quotes: true }),
    play: {},
  },
  {
    id: "books",
    group: "text",
    title: "Books",
    about: "Type a classic book, a page at a time. Pages with words that are offensive today are left out. Your place is saved.",
    trains: "Long reading and typing",
    options: [
      select(
        "book",
        "Book",
        BOOKS.map((b) => ({ value: b.id, label: b.title })),
        BOOKS[0].id,
      ),
    ],
    needs: () => ({ text: "book" }),
    play: { lines: 5 },
  },
  {
    id: "own-text",
    group: "text",
    title: "My own text",
    about: "Paste something, or load a .txt file, and type that.",
    trains: "Whatever you need to type",
    options: [],
    needs: () => ({ text: "own" }),
    play: {},
  },
  {
    id: "your-words",
    group: "text",
    title: "Your own words",
    about: "Get a small task and write two or three sentences yourself. There is nothing to copy.",
    trains: "From copying to writing",
    writes: true,
  },
  {
    id: "code",
    group: "text",
    title: "Code",
    about: "Short pieces of real code in ten languages.",
    trains: "Symbols, brackets and Enter",
    options: [select("language", "Language", LANGUAGE_CHOICES, "javascript")],
    needs: none,
    play: { lines: 8 },
  },
  {
    id: "dictation",
    group: "text",
    title: "Dictation",
    about: "Listen to a sentence and type it without seeing it.",
    trains: "Typing from sound",
    options: [
      choice(
        "text",
        "Text",
        [
          { value: "plain", label: "Small letters" },
          { value: "exact", label: "With capitals and marks" },
        ],
        "plain",
      ),
    ],
    needs: none,
    play: { hide: "all", speak: true, gate: "Play the first sentence" },
  },
  {
    id: "read-ahead",
    group: "text",
    title: "Read ahead",
    about: "The word you are typing disappears, so your eyes move on.",
    trains: "Reading one word ahead",
    options: [],
    needs: none,
    play: { hide: "word" },
  },
  {
    id: "memory",
    group: "text",
    title: "Memory",
    about: "Look at a line for a few seconds, then type it from memory.",
    trains: "Holding a line in your head",
    options: [
      choice(
        "seconds",
        "Seconds to look",
        [
          { value: "3", label: "3" },
          { value: "5", label: "5" },
          { value: "8", label: "8" },
        ],
        "5",
      ),
    ],
    needs: none,
    play: { hide: "all", reveal: true, gate: "Show the first line" },
  },
  {
    id: "daily",
    group: "text",
    title: "Daily challenge",
    about: "One text a day, the same for everyone. Your first try counts.",
    trains: "A daily habit",
    options: [],
    needs: none,
    play: {},
  },
];

/** The stored word tier for an option value; anything unknown is the bundled top 200. */
export function tierOf(value: string | undefined): "200" | "1k" | "5k" | "10k" {
  return value === "1k" || value === "5k" || value === "10k" ? value : "200";
}

export function isLink(entry: CatalogEntry): entry is LinkEntry {
  return "href" in entry;
}

export function isWriting(entry: CatalogEntry): entry is WriteEntry {
  return "writes" in entry;
}

/** The modes the player can run, in hub order. */
export const MODE_INFOS: readonly ModeInfo[] = CATALOG.filter((e): e is ModeInfo => !isLink(e) && !isWriting(e));

const PAGES: readonly (ModeInfo | WriteEntry)[] = CATALOG.filter((e): e is ModeInfo | WriteEntry => !isLink(e));

/** Ids of the modes that have a page under /practice/: the ones of the player, and the one where the learner writes. */
export const MODE_IDS: readonly string[] = PAGES.map((m) => m.id);

const PAGE_BY_ID: ReadonlyMap<string, ModeInfo | WriteEntry> = new Map(PAGES.map((m) => [m.id, m]));

/** The mode whose page is /practice/<id>/. */
export function pageOf(id: string): ModeInfo | WriteEntry | undefined {
  return PAGE_BY_ID.get(id);
}

/** Where an entry's card leads. */
export function hrefOf(entry: CatalogEntry): string {
  return isLink(entry) ? entry.href : `/practice/${entry.id}/`;
}

const INFO_BY_ID: ReadonlyMap<string, ModeInfo> = new Map(MODE_INFOS.map((m) => [m.id, m]));

export function modeInfo(id: string): ModeInfo | undefined {
  return INFO_BY_ID.get(id);
}

export function entriesOfGroup(group: GroupId): CatalogEntry[] {
  return CATALOG.filter((e) => e.group === group);
}

/** The id a mode's results are stored under: "practice-<id>". */
export function resultModeId(id: string): string {
  return `practice-${id}`;
}

/**
 * The id a run of slow and missed words is stored under, whichever mode's
 * result screen it was started from. No card has this id, so the run is
 * nobody's best and no mode's later runs are measured against it.
 */
export const SLOW_MISSED_RESULT = resultModeId("slow-and-missed-words");

/** The id an entry's best result is looked up by. */
export function resultModeOf(entry: CatalogEntry): string {
  return isLink(entry) ? (entry.resultMode ?? "") : resultModeId(entry.id);
}

/** A mode's options at their defaults. */
export function defaultOptions(mode: Pick<ModeInfo, "options">): Record<string, string> {
  const out: Record<string, string> = {};
  for (const o of mode.options) out[o.id] = o.default;
  return out;
}

/**
 * Stored options made safe: unknown ids are dropped, a value that is not one
 * of the choices falls back to the default, and picked keys are cut to the limit.
 */
export function sanitizeOptions(mode: Pick<ModeInfo, "options">, stored: unknown): Record<string, string> {
  const src = stored && typeof stored === "object" ? (stored as Record<string, unknown>) : {};
  const out = defaultOptions(mode);
  for (const o of mode.options) {
    const value = src[o.id];
    if (typeof value !== "string") continue;
    if (o.kind === "keys") out[o.id] = [...new Set([...value])].filter((ch) => ch.trim() !== "").slice(0, o.max).join("");
    else if (o.choices.some((c) => c.value === value)) out[o.id] = value;
  }
  return out;
}

/** The keys picked so far with `ch` added or taken away; past `max`, the oldest makes room for the new one. */
export function toggleKey(picked: string, ch: string, max: number): string {
  const list = [...picked];
  if (list.includes(ch)) return list.filter((c) => c !== ch).join("");
  return [...list, ch].slice(-max).join("");
}
