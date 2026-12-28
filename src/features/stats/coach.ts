/**
 * The plateau coach. It compares the tests of the last two weeks with those of
 * the two weeks before. When speed has stopped moving it names the plateau and
 * suggests one change, chosen from the learner's own data; otherwise it says
 * what is going well. Pure: the clock and "today" come in as arguments.
 */
import { MASTERY_MIN_ATTEMPTS, type KeyStat } from "@/engine/adaptive";
import type { DayRow, ResultRow } from "@/store/db";
import { dayNumber } from "./days";
import { keyLabel, percent, plural } from "./format";
import { LINKS } from "./links";

const DAY_MS = 86_400_000;
/** Each half of the comparison is this many days long. */
export const HALF_DAYS = 14;
/** Speed that moved by no more than this, in WPM, has not really moved. */
export const PLATEAU_WITHIN_WPM = 2;
/** Tests needed in the four weeks before a plateau is called. */
export const PLATEAU_MIN_TESTS = 15;
/** Tests needed in each half for its average to mean something. */
export const MIN_TESTS_PER_HALF = 3;
/** The accuracy to reach before pushing for speed, in percent. */
export const ACCURACY_BAR = 95;
/** A key this many times slower than the learner's middle key is "very slow". */
export const SLOW_KEY_FACTOR = 1.5;
/** Well-practised keys needed before one can be called an outlier. */
const SLOW_KEY_MIN_KEYS = 8;
/** Practice on at most this many of the last 14 days counts as "few days". */
export const FEW_DAYS = 5;
/** An average of this many minutes per practice day counts as "long sessions". */
export const LONG_SESSION_MINUTES = 20;
/** Practice on at least this many of the last 14 days counts as "often". */
const OFTEN_DAYS = 5;

export type CoachResult = Pick<ResultRow, "kind" | "mode" | "at" | "wpm" | "accuracy" | "failed" | "info">;

export interface CoachInput {
  /** Current time, epoch ms. */
  now: number;
  /** Today's local day, "YYYY-MM-DD". */
  today: string;
  /** Every stored result, in any order. */
  results: readonly CoachResult[];
  keyStats: Readonly<Record<string, KeyStat>>;
  days: readonly Pick<DayRow, "day" | "activeMs">[];
}

export type CoachState = "start" | "plateau" | "improving" | "steady" | "dip";
export type PlateauCause = "accuracy" | "wordList" | "punctuation" | "slowKeys" | "longSessions" | "variety";

export interface CoachAdvice {
  state: CoachState;
  title: string;
  body: string;
  /** The one thing to do next, and where. */
  action: { label: string; href: string } | null;
  /** What the suggestion is based on; set only for a plateau. */
  cause?: PlateauCause;
  /** Mean speed of the tests in the last two weeks; `null` when there are none. */
  recentWpm: number | null;
  /** Mean speed of the tests in the two weeks before; `null` when there are none. */
  earlierWpm: number | null;
  /** Finished tests in the four weeks. */
  tests: number;
}

function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function median(sorted: readonly number[]): number {
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** The keys far slower than the learner's middle key, slowest first. Space and Enter are not judged. */
export function verySlowKeys(keyStats: Readonly<Record<string, KeyStat>>): string[] {
  const timed = Object.entries(keyStats)
    .filter(([key, s]) => key.trim() !== "" && s.n >= MASTERY_MIN_ATTEMPTS && s.emaMs !== null && s.emaMs > 0)
    .map(([key, s]) => ({ key, ms: s.emaMs as number }));
  if (timed.length < SLOW_KEY_MIN_KEYS) return [];
  const middle = median(timed.map((k) => k.ms).sort((a, b) => a - b));
  return timed
    .filter((k) => k.ms >= middle * SLOW_KEY_FACTOR)
    .sort((a, b) => b.ms - a.ms || a.key.localeCompare(b.key))
    .map((k) => k.key);
}

interface Recent {
  /** Days with practice among the last 14. */
  days: number;
  /** Mean minutes per practice day. */
  minutesPerDay: number;
}

function lastTwoWeeks(days: CoachInput["days"], today: string): Recent {
  const end = dayNumber(today);
  const active = days.filter((d) => {
    const n = dayNumber(d.day);
    return d.activeMs > 0 && n > end - HALF_DAYS && n <= end;
  });
  return { days: active.length, minutesPerDay: (mean(active.map((d) => d.activeMs)) ?? 0) / 60_000 };
}

type Suggestion = Pick<CoachAdvice, "body" | "action"> & { cause: PlateauCause };

/** The one change to suggest for a plateau: the first of these that the learner's data points to. */
function suggest(
  window: readonly CoachResult[],
  tests: readonly CoachResult[],
  recentAccuracy: number | null,
  slowKeys: readonly string[],
  practice: Recent,
): Suggestion {
  if (recentAccuracy !== null && recentAccuracy < ACCURACY_BAR) {
    return {
      cause: "accuracy",
      body: `Your accuracy is ${percent(recentAccuracy)}. Slow down until you are above ${ACCURACY_BAR}%, and use must-correct practice, where every slip has to be fixed before you go on. Speed follows accuracy.`,
      action: { label: "Practise with must-correct", href: LINKS.mustCorrect },
    };
  }

  const tiers = tests.map((r) => r.info?.tier).filter((tier) => tier !== undefined);
  if (tiers.length > 0 && tiers.every((tier) => String(tier) === "200")) {
    return {
      cause: "wordList",
      body: "Every test you took used the 200 most common words. Your fingers know those now. Move up to the 1k or 5k word list so they meet new words.",
      action: { label: "Change the word list", href: LINKS.test },
    };
  }

  // The Vim unit "vim-quotes" is about text inside quotes, not about typing any.
  const punctuated = window.some((r) => r.kind !== "vim" && (r.info?.punctuation === true || /quote|punct/.test(r.mode)));
  if (!punctuated) {
    return {
      cause: "punctuation",
      body: "You have not practised punctuation in the last four weeks. Turn on punctuation in the test, or type some quotes: real sentences need commas, full stops and capitals.",
      action: { label: "Turn on punctuation", href: LINKS.test },
    };
  }

  if (slowKeys.length > 0) {
    const [first, second] = slowKeys.map(keyLabel);
    const which =
      slowKeys.length === 1
        ? `One key holds you back: ${first} is much slower than your other keys.`
        : slowKeys.length === 2
          ? `Two keys hold you back: ${first} and ${second} are much slower than your other keys.`
          : `A few keys hold you back, ${first} and ${second} most of all.`;
    return {
      cause: "slowKeys",
      body: `${which} The trainer builds drills from real words that use them.`,
      action: { label: "Open the trainer", href: LINKS.trainer },
    };
  }

  if (practice.days > 0 && practice.days <= FEW_DAYS && practice.minutesPerDay >= LONG_SESSION_MINUTES) {
    return {
      cause: "longSessions",
      body: `You practised on ${practice.days} of the last 14 days, about ${plural(Math.round(practice.minutesPerDay), "minute")} each time. Shorter practice every day works better than long sessions now and then. Try ten minutes a day.`,
      action: { label: "Set a daily goal", href: LINKS.settings },
    };
  }

  return {
    cause: "variety",
    body: "Your accuracy, word list and keys all look fine. Change one thing this week: longer tests, quotes, or a page of a book.",
    action: { label: "See all practice", href: LINKS.practice },
  };
}

type Praise = Pick<CoachAdvice, "title" | "body">;

/** Something that is going well, or `null` when the data shows nothing yet. */
function praise(recentCount: number, recentAccuracy: number | null, practice: Recent): Praise | null {
  if (recentCount >= MIN_TESTS_PER_HALF && recentAccuracy !== null && recentAccuracy >= ACCURACY_BAR) {
    return {
      title: "Your accuracy is strong",
      body: `You typed at ${percent(recentAccuracy)} accuracy over your last ${plural(recentCount, "test")}. Accurate fingers get faster on their own.`,
    };
  }
  if (practice.days >= OFTEN_DAYS) {
    return {
      title: "You are practising often",
      body: `You practised on ${practice.days} of the last 14 days. Short, regular practice is what builds speed.`,
    };
  }
  return null;
}

/** What the coach has to say today. */
export function coach({ now, today, results, keyStats, days }: CoachInput): CoachAdvice {
  const from = now - 2 * HALF_DAYS * DAY_MS;
  const split = now - HALF_DAYS * DAY_MS;
  const window = results.filter((r) => r.at > from && r.at <= now);
  const tests = window.filter((r) => r.kind === "test" && !r.failed);
  const recent = tests.filter((r) => r.at > split);
  const earlier = tests.filter((r) => r.at <= split);

  const recentWpm = mean(recent.map((r) => r.wpm));
  const earlierWpm = mean(earlier.map((r) => r.wpm));
  const numbers = { recentWpm, earlierWpm, tests: tests.length };
  const takeTest = { label: "Take a test", href: LINKS.test };

  if (tests.length === 0) {
    return {
      state: "start",
      title: "Take a few tests",
      body: "The coach compares your last two weeks of tests with the two weeks before. Take a test now and then, and advice will appear here.",
      action: takeTest,
      ...numbers,
    };
  }

  // Zen has no text to copy, so its accuracy says nothing.
  const recentAccuracy = mean(recent.filter((r) => r.mode !== "zen").map((r) => r.accuracy));
  const practice = lastTwoWeeks(days, today);
  const good = praise(recent.length, recentAccuracy, practice);

  const comparable =
    recentWpm !== null &&
    earlierWpm !== null &&
    recent.length >= MIN_TESTS_PER_HALF &&
    earlier.length >= MIN_TESTS_PER_HALF;

  if (comparable) {
    const change = recentWpm - earlierWpm;
    const fromTo = `from ${Math.round(earlierWpm)} to ${Math.round(recentWpm)} wpm`;

    if (change > PLATEAU_WITHIN_WPM) {
      return {
        state: "improving",
        title: "You are getting faster",
        body: `Your average went ${fromTo} in four weeks. Keep doing what you are doing.${good ? ` ${good.body}` : ""}`,
        action: null,
        ...numbers,
      };
    }
    if (change < -PLATEAU_WITHIN_WPM) {
      return {
        state: "dip",
        title: "A small dip",
        body: `Your average went ${fromTo}. That happens after a break, or when you slow down to be accurate. It comes back.${good ? ` ${good.body}` : ""}`,
        action: takeTest,
        ...numbers,
      };
    }
    if (tests.length >= PLATEAU_MIN_TESTS) {
      const suggestion = suggest(window, tests, recentAccuracy, verySlowKeys(keyStats), practice);
      return {
        state: "plateau",
        title: "You have reached a plateau",
        body: `Your speed has stayed near ${Math.round(recentWpm)} wpm for four weeks. That is normal, and one change usually gets it moving again. ${suggestion.body}`,
        action: suggestion.action,
        cause: suggestion.cause,
        ...numbers,
      };
    }
  }

  if (good) return { state: "steady", ...good, action: takeTest, ...numbers };
  return {
    state: "steady",
    title: "Keep going",
    body: `Take a test every day or two. After ${PLATEAU_MIN_TESTS} tests in four weeks the coach can compare your speed and suggest what to change.`,
    action: takeTest,
    ...numbers,
  };
}
