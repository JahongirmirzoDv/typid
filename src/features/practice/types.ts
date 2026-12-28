/**
 * Contracts for the practice hub: what a mode is, what its builder is given,
 * and what it hands back to the player.
 */
import type { Layout } from "@/content/types";
import type { WordTier } from "@/content/words";
import type { KeyStat } from "@/engine/adaptive";
import type { BackspaceRule, OnError, SessionOptions, Token, WordSource } from "@/engine/types";
import type { Quote } from "@/features/test/build";

export type GroupId = "speed" | "accuracy" | "weak" | "blocks" | "text";

export interface Group {
  id: GroupId;
  title: string;
  about: string;
}

/** One thing the learner can change above the text. Values are always strings. */
export type OptionDef =
  /** A few choices shown side by side. */
  | { id: string; kind: "choice"; label: string; choices: readonly Choice[]; default: string }
  /** A longer list, shown as a drop-down. */
  | { id: string; kind: "select"; label: string; choices: readonly Choice[]; default: string }
  /** One to `max` keys picked on a keyboard; the value is the characters joined, e.g. "qz". */
  | { id: string; kind: "keys"; label: string; max: number; default: string };

export interface Choice {
  value: string;
  label: string;
}

export type Options = Readonly<Record<string, string>>;

/** What a mode must have loaded before it can build its text. */
export interface Needs {
  /** A word list. */
  tier?: WordTier;
  /** Per-key and per-pair statistics. */
  stats?: boolean;
  /** The learner's missed words. */
  missed?: boolean;
  quotes?: boolean;
  /** The learner's recent average speed. */
  average?: boolean;
  /** The learner's best speed in this mode with these options. */
  best?: boolean;
  /** A text the learner chooses: a page of a book, or a text of their own. */
  text?: "book" | "own";
}

/** How the player behaves around the text for a mode. */
export interface Play {
  /** Visible lines of text. Default 3. */
  lines?: number;
  /** Hide mistakes until the end. */
  blind?: boolean;
  /** "word": the word being typed is hidden. "all": text not yet typed is hidden. */
  hide?: "word" | "all";
  /** Each part is spoken aloud when it starts. Needs a browser that can speak. */
  speak?: boolean;
  /** Each part is shown for a few seconds before it is hidden (see the `seconds` option). */
  reveal?: boolean;
  /** Remind the learner when a capital is typed with the wrong Shift key. */
  shiftCheck?: boolean;
  /** Remind the learner when a number-pad key is typed on the number row. */
  padCheck?: boolean;
  /** Wait for a button press before the first part (speech and timers need one). */
  gate?: string;
}

interface ModeBase {
  /** URL slug; results are stored under "practice-<id>". */
  id: string;
  group: GroupId;
  title: string;
  /** One line for the hub card. */
  about: string;
  /** What it trains, in a few words. */
  trains: string;
}

/** An entry that opens another page instead of the player. */
export interface LinkEntry extends ModeBase {
  href: string;
  /** The id results of that page are stored under, for the card's best result. */
  resultMode?: string;
}

/** A mode where the learner writes, so there is no text to build and nothing to compare. It has a page of its own. */
export interface WriteEntry extends ModeBase {
  writes: true;
}

/** A mode the player can run: everything but its builder. */
export interface ModeInfo extends ModeBase {
  options: readonly OptionDef[];
  needs(options: Options): Needs;
  play: Play;
}

export type CatalogEntry = LinkEntry | WriteEntry | ModeInfo;

/** Everything a builder may use. Builders are pure: time and randomness come from here. */
export interface PracticeContext {
  /** Decides the random text. The same seed and context give the same text. */
  seed: string;
  options: Options;
  layout: Layout;
  /** Characters the course has taught so far (Space included). */
  knownKeys: readonly string[];
  /** The word lists that are loaded, by tier. */
  pools: Partial<Record<WordTier, readonly string[]>>;
  /** The learner's own mistake and backspace rules, used where a mode has none of its own. */
  rules: { onError: OnError; backspace: BackspaceRule };
  targetWpm: number;
  /** Epoch ms. */
  now: number;
  /** The learner's local calendar day, "YYYY-MM-DD". */
  day: string;
  keyStats: Readonly<Record<string, KeyStat>>;
  pairStats: Readonly<Record<string, KeyStat>>;
  /** Words submitted wrong, most often first. */
  missed: readonly { word: string; count: number }[];
  quotes: readonly Quote[];
  /** The learner's usual speed over their recent runs, or null when there are none. */
  averageWpm: number | null;
  /** Best speed in this mode with these options, or null. */
  bestWpm: number | null;
  /** The text the learner chose (book page or own text), or null. */
  text: string | null;
  /** For a text of the learner's own: press Enter at the end of each line. */
  keepNewlines?: boolean;
}

/** A pace for the learner to keep up with, drawn as a second bar. */
export interface Pace {
  wpm: number;
  /** "Your best" or "Target pace". */
  label: string;
}

/** What a builder returns: the rules of the session and what to type. */
export interface Built {
  /** Session rules: how it ends, fails and treats mistakes. */
  session: Partial<SessionOptions>;
  /** A fixed text. */
  tokens?: Token[];
  /** Or a stream: endless for timed runs, or a long text fed in batches. */
  source?: WordSource;
  /** How many words a stream holds, when it is not endless. */
  words?: number;
  /**
   * For runs typed as several short pieces, one after another: how many
   * tokens each piece has. They add up to `tokens.length`.
   */
  parts?: number[];
  /** Why there is nothing to type, said to the learner. */
  empty?: string;
  pace?: Pace;
  /** One line above the text: what this run is made of. */
  note?: string;
  /** The passage typed, when it has an author to credit. */
  quote?: Quote;
  /** Details stored with the result. */
  info?: Record<string, string | number | boolean>;
}

/** A mode with its builder. */
export interface PracticeMode extends ModeInfo {
  build(ctx: PracticeContext): Built;
}
