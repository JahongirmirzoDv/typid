/**
 * The drills of a day for someone who types already: one for speed, one for a
 * steady hand, and a real text. They are kinds of practice the site has
 * anyway, picked by the learner's own numbers along the advice of
 * `src/content/guides/plateaus.ts`; change the two together.
 *
 * Pure: the day decides whose turn it is, so a day has the same drills
 * wherever and however often it is opened, and the next day has others.
 */
import { dayDiff } from "@/engine/motivation";
import { USUAL_OVER, isFreeWriting } from "@/features/practice/history";

/** What the choice of drills goes by. */
export interface TypistNumbers {
  /** The learner's usual speed; null before the first run. */
  wpm: number | null;
  /** Their usual accuracy, in percent; null before the first run. */
  accuracy: number | null;
  /** Their slowest letter pairs. Empty until enough has been typed. */
  slowPairs: readonly string[];
}

export const NO_NUMBERS: TypistNumbers = { wpm: null, accuracy: null, slowPairs: [] };

/** One drill, as it is kept in the day's record. */
export interface Drill {
  /** A kind of practice: the id of an entry in src/features/practice/catalog.ts. */
  mode: string;
  options: Record<string, string>;
  /** Estimated minutes. */
  minutes: number;
  /** About how many words to type; 0 for a drill that has a length of its own. */
  words: number;
  /** One sentence on why it was chosen. */
  why: string;
}

export interface Drills {
  speed: Drill;
  steady: Drill;
  text: Drill;
}

/** The kinds of practice a day may ask for. A record that names another one was not made by this version. */
export const DRILL_MODES: readonly string[] = [
  "top-words",
  "bigrams",
  "trigrams",
  "bursts",
  "read-ahead",
  "slow-pairs",
  "slow-steady",
  "must-correct",
  "quotes",
];

/** Someone whose speed is not known yet is taken for this fast: the middle of the guide's sections. */
const UNKNOWN_WPM = 60;
const DRILL_MINUTES = 3;
const TEXT_MINUTES = 2;
/** Ten bursts of ten words with a breath after each. */
const BURSTS_MINUTES = 2;
/** The most words on the page at once. */
const MOST_WORDS = 360;
/** From this speed on a long passage is over too soon, and a very long one takes about two minutes. */
const EPIC_FROM_WPM = 55;

/** Below this accuracy, in percent, clean typing comes first. The coach of the stats page uses the same bar. */
export const CLEAN_ACCURACY = 95;

type Band = 40 | 60 | 80 | 100;

/** The section of the plateau guide nearest to this speed. */
export function bandOf(wpm: number | null): Band {
  const at = wpm ?? UNKNOWN_WPM;
  return at < 50 ? 40 : at < 70 ? 60 : at < 90 ? 80 : 100;
}

/** The middle accuracy of the latest finished tests and practice runs, newest first in `rows`; null without any. Free writing has none. */
export function usualAccuracy(rows: readonly { accuracy: number; kind?: string; mode?: string; failed?: boolean }[]): number | null {
  const last = rows
    .filter((r) => !r.failed && (r.kind === "test" || r.kind === "practice") && !isFreeWriting(r.mode ?? ""))
    .slice(0, USUAL_OVER)
    .map((r) => r.accuracy)
    .sort((a, b) => a - b);
  if (last.length === 0) return null;
  const mid = Math.floor(last.length / 2);
  return last.length % 2 === 1 ? last[mid] : (last[mid - 1] + last[mid]) / 2;
}

type Choice = Pick<Drill, "mode" | "options" | "why">;

const pick = (mode: string, why: string, options: Record<string, string> = {}): Choice => ({ mode, options, why });

function speedChoices(band: Band, helps: string, careful: boolean): Choice[] {
  const bigger = (tier: string) => pick("top-words", `${helps} use a bigger word list, so less common words get practice too.`, { tier });
  if (careful) {
    const calm = `at a calm pace: under ${CLEAN_ACCURACY}% accuracy, clean typing comes before fast typing.`;
    return [pick("top-words", `The most common words ${calm}`, { tier: "200" }), pick("bigrams", `Common letter pairs ${calm}`)];
  }
  const common = pick("top-words", `${helps} drill the most common words until each one is a single movement.`, { tier: "200" });
  const pairs = pick("bigrams", `${helps} practise common letter pairs, such as th and er.`);
  switch (band) {
    case 40:
      return [common, pairs];
    case 60:
      return [common, pairs, pick("trigrams", `${helps} practise common endings and groups of three letters, such as ing.`, { set: "both" })];
    case 80:
      return [bigger("1k"), bigger("5k"), bigger("10k")];
    case 100:
      return [
        pick("bursts", `${helps} type short bursts a little faster than is comfortable.`),
        pick("top-words", `${helps} take a longer run now and then, to build the stamina to hold your speed.`, { tier: "10k" }),
      ];
  }
}

function steadyChoices(band: Band, helps: string, careful: string | null, hasPairs: boolean): Choice[] {
  if (careful) {
    return [
      pick("must-correct", `${careful}, and this drill lets only the right key through.`),
      pick("slow-steady", `${careful}, so slow down a little and you will finish sooner.`),
    ];
  }
  const even = pick("slow-steady", `${helps} keep an even beat, because steadier typing usually comes before faster typing.`);
  const ahead = pick("read-ahead", `${helps} read one word ahead, so your fingers never wait for your eyes.`);
  const pairs = hasPairs ? [pick("slow-pairs", `${helps} drill your slowest letter pairs instead of whole tests.`)] : [];
  if (band === 40) return [even, pick("must-correct", `${helps} get each key right the first time, because putting mistakes right costs time.`)];
  if (band === 60) return [ahead, ...pairs, even];
  return [...pairs, even, ...(hasPairs ? [] : [ahead])];
}

/** The drills of `day` ("YYYY-MM-DD") for a learner with these numbers. */
export function chooseDrills(day: string, { wpm, accuracy, slowPairs }: TypistNumbers): Drills {
  const band = bandOf(wpm);
  const helps = wpm === null ? "It helps to" : `At about ${Math.round(wpm)} WPM it helps to`;
  const careful = accuracy !== null && accuracy < CLEAN_ACCURACY ? `Your accuracy is about ${Math.floor(accuracy)}%` : null;
  const words = Math.min(MOST_WORDS, Math.round((wpm ?? UNKNOWN_WPM) * DRILL_MINUTES));

  // Counting days, and not drawing lots, so that no drill comes twice running.
  const turn = Math.abs(dayDiff("2026-01-01", day)) || 0;
  const of = (choices: Choice[]): Drill => {
    const choice = choices[turn % choices.length];
    return choice.mode === "bursts" ? { ...choice, minutes: BURSTS_MINUTES, words: 0 } : { ...choice, minutes: DRILL_MINUTES, words };
  };
  return {
    speed: of(speedChoices(band, helps, careful !== null)),
    steady: of(steadyChoices(band, helps, careful, slowPairs.length > 0)),
    text: {
      mode: "quotes",
      options: { length: (wpm ?? UNKNOWN_WPM) >= EPIC_FROM_WPM ? "epic" : "long" },
      minutes: TEXT_MINUTES,
      words: 0,
      why: "Real text has capitals and punctuation, and they stay slow until you train them.",
    },
  };
}
