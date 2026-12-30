/**
 * The words of a shared result: what goes with the picture, and what the
 * picture itself says. Pure: no DOM and no clock. Nothing here names the
 * learner or the day, so a shared result tells nobody who typed it or when.
 */
import type { Stats } from "@/engine/types";
import { SITE_URL, hostName } from "@/features/guides/siteUrl";

/** The two headline numbers of a result, as whole numbers. */
export interface ResultFigures {
  /** Words per minute, rounded to the nearest whole number. */
  wpm: number;
  /** Accuracy in percent, rounded down; `null` for zen, which has no text to check against. */
  accuracy: number | null;
}

/**
 * The headline numbers the way the result screen shows them. Accuracy is
 * rounded down so that 99.99% is never called 100%. The result screen and the
 * share picture both take their numbers from here, so they always agree.
 */
export function resultFigures(stats: Pick<Stats, "wpm" | "accuracy">, zen: boolean): ResultFigures {
  return { wpm: Math.round(stats.wpm), accuracy: zen ? null : Math.floor(stats.accuracy) };
}

/** The title a share sheet shows above the picture. */
export const SHARE_TITLE = "My typing speed on Typid";

/** The sentence that goes with a shared result, followed by the site's address. */
export function shareText(figures: ResultFigures, siteUrl: string = SITE_URL): string {
  const accuracy = figures.accuracy === null ? "" : ` with ${figures.accuracy}% accuracy`;
  return `I typed ${figures.wpm} WPM${accuracy} on Typid. ${siteUrl}`;
}

/** The name of the picture file: "typid-62-wpm.png". */
export function shareFileName(figures: ResultFigures): string {
  return `typid-${figures.wpm}-wpm.png`;
}

/** Every piece of text on the share picture except the wordmark, which never changes. */
export interface ShareCardText {
  /** The speed in figures: "62". */
  wpm: string;
  /** The accuracy with its sign, "97%"; `null` for zen. */
  accuracy: string | null;
  /** The test in a few words, as the result shows it: "time 30 · top 200". */
  typeLabel: string;
  /** The site's host name: "typid.example". */
  host: string;
}

/** What the share picture says for this result. */
export function shareCardText(figures: ResultFigures, typeLabel: string, siteUrl: string = SITE_URL): ShareCardText {
  return {
    wpm: String(figures.wpm),
    accuracy: figures.accuracy === null ? null : `${figures.accuracy}%`,
    typeLabel,
    host: hostName(siteUrl),
  };
}
