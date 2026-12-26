/**
 * Which certificates a learner has earned, and the words printed on them.
 *
 * Pure: the page gathers the facts (course progress and saved tests) and the
 * canvas drawing lives in `certificateCanvas.ts`.
 */

/** Speeds, in WPM, that have a certificate of their own. */
export const CERT_SPEEDS = [30, 40, 50, 70] as const;
/** A speed certificate needs at least this accuracy, in percent, in the same test. */
export const CERT_MIN_ACCURACY = 96;
/** Only tests at least this long count for a certificate. */
export const CERT_TEST_MIN_MINUTES = 2;

/** A timed test may stop a few milliseconds before its last second is over. */
const LONG_TEST_MS = CERT_TEST_MIN_MINUTES * 60_000 - 500;

/** Printed on every certificate. */
export const CERT_DISCLAIMER =
  "Self-issued certificate of practice. Results were recorded on the learner's own device and are not independently verified.";

/** A saved test, as far as a certificate cares. */
export interface TestFact {
  /** "time-120", "words-100", "quote-long", "zen", "custom". */
  mode: string;
  wpm: number;
  /** 0 to 100. */
  accuracy: number;
  durationMs: number;
  failed: boolean;
  /** Epoch ms when the test ended. */
  at: number;
}

export interface CertificateFacts {
  /** Every stage of the core path is completed. */
  coreComplete: boolean;
  /** Every stage of the course is completed. */
  courseComplete: boolean;
  /** The last unit of the course, the final exam, is passed. */
  finalExamPassed: boolean;
  /** Saved tests of any length; the long ones are picked out here. */
  tests: readonly TestFact[];
}

export type CertificateId = "core" | "exam" | `speed-${(typeof CERT_SPEEDS)[number]}`;

export interface CertificateLevel {
  id: CertificateId;
  title: string;
  /** One sentence saying what earns it. */
  requirement: string;
  earned: boolean;
  /** What the certificate says after "has completed". */
  milestone: string;
  /** The test printed on the certificate, or `null` when there is no long test yet. */
  test: TestFact | null;
}

/**
 * True for a test that counts towards a certificate: finished, 2 minutes or
 * longer, on text the site chose (not free typing or the learner's own text).
 */
export function isLongTest(t: TestFact): boolean {
  return !t.failed && t.mode !== "zen" && t.mode !== "custom" && t.durationMs >= LONG_TEST_MS;
}

/** A saved result, as far as it matters here. */
export interface SavedRun {
  kind: string;
  mode: string;
  wpm: number;
  accuracy: number;
  durationMs: number;
  failed?: boolean;
  at: number;
  /** Details saved with the result; a lesson run names its unit here. */
  info?: Record<string, string | number | boolean>;
}

/**
 * Picks the saved runs that are tests: every run of the test page, and the
 * timed tests that end the course's checkpoints (the final exam is one).
 * `checkpointIds` holds the ids of those units. A lesson run says which unit
 * it belongs to in `info.unit`; failing that, in its step id, "unit-id.3".
 */
export function certificateTests(rows: readonly SavedRun[], checkpointIds: ReadonlySet<string>): TestFact[] {
  const isTest = (r: SavedRun) => {
    if (r.kind === "test") return true;
    if (r.kind !== "lesson") return false;
    const dot = r.mode.lastIndexOf(".");
    const unit = typeof r.info?.unit === "string" ? r.info.unit : dot === -1 ? r.mode : r.mode.slice(0, dot);
    return checkpointIds.has(unit);
  };
  return rows.filter(isTest).map((r) => ({
    mode: r.mode,
    wpm: r.wpm,
    accuracy: r.accuracy,
    durationMs: r.durationMs,
    failed: r.failed === true,
    at: r.at,
  }));
}

/**
 * The fastest long test with at least `minAccuracy` percent, or `null`.
 * Equal speeds are settled by accuracy, then by which came first.
 */
export function bestLongTest(tests: readonly TestFact[], minAccuracy = 0): TestFact | null {
  let best: TestFact | null = null;
  for (const t of tests) {
    if (!isLongTest(t) || t.accuracy < minAccuracy) continue;
    if (
      best === null ||
      t.wpm > best.wpm ||
      (t.wpm === best.wpm && (t.accuracy > best.accuracy || (t.accuracy === best.accuracy && t.at < best.at)))
    ) {
      best = t;
    }
  }
  return best;
}

/**
 * Every certificate level, in order, with whether it is earned.
 *
 * - Core path: the core path of the course is completed.
 * - Final exam: the final exam is passed.
 * - 30, 40, 50 and 70 WPM: that speed at 96% accuracy or better, in one test
 *   of at least 2 minutes.
 */
export function certificateLevels(facts: CertificateFacts): CertificateLevel[] {
  const accurate = bestLongTest(facts.tests, CERT_MIN_ACCURACY);
  const shown = accurate ?? bestLongTest(facts.tests);

  const levels: CertificateLevel[] = [
    {
      id: "core",
      title: "Core path",
      requirement: "Complete the core path of the course: the keyboard, every letter, capitals and punctuation.",
      earned: facts.coreComplete,
      milestone: "the core path of the Typid touch-typing course",
      test: shown,
    },
    {
      id: "exam",
      title: "Final exam",
      requirement: "Pass the final exam at the end of the course.",
      earned: facts.finalExamPassed,
      milestone: facts.courseComplete
        ? "the Typid touch-typing course and its final exam"
        : "the final exam of the Typid touch-typing course",
      test: shown,
    },
  ];
  for (const wpm of CERT_SPEEDS) {
    levels.push({
      id: `speed-${wpm}`,
      title: `${wpm} WPM`,
      requirement: `Reach ${wpm} WPM at ${CERT_MIN_ACCURACY}% accuracy or better in a test of at least ${CERT_TEST_MIN_MINUTES} minutes.`,
      earned: accurate !== null && accurate.wpm >= wpm,
      milestone: `a typing test at ${wpm} words per minute or faster`,
      test: accurate,
    });
  }
  return levels;
}

/** A test's length in words: "2-minute test", or "test of 2 min 14 s" when it is not whole minutes. */
export function testLengthLabel(durationMs: number): string {
  const seconds = Math.round(durationMs / 1000);
  const minutes = Math.round(seconds / 60);
  if (minutes >= 1 && Math.abs(seconds - minutes * 60) <= 1) return `${minutes}-minute test`;
  return `test of ${Math.floor(seconds / 60)} min ${seconds % 60} s`;
}

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });

/** A day as it is printed on the certificate: "14 March 2026", in the device's own time zone. */
export function certificateDate(at: number): string {
  return DATE.format(at);
}

/** The name as printed: trimmed, single spaces. Empty when nothing was typed. */
export function cleanName(name: string): string {
  return name.replace(/\s+/g, " ").trim();
}

const speedAndAccuracy = (t: TestFact) => `${Math.floor(t.wpm)} WPM at ${Math.floor(t.accuracy)}% accuracy`;

/**
 * Where the learner stands on long tests, in a sentence or two for the
 * certificate page: their best one that counts, and what holds back a faster one.
 */
export function longTestNote(tests: readonly TestFact[]): string {
  const fastest = bestLongTest(tests);
  if (!fastest) {
    return `You have not finished a test of ${CERT_TEST_MIN_MINUTES} minutes or more yet. Shorter tests do not count here.`;
  }
  const length = `test of ${CERT_TEST_MIN_MINUTES} minutes or more`;
  const needs = `a speed certificate needs ${CERT_MIN_ACCURACY}% or better`;
  const accurate = bestLongTest(tests, CERT_MIN_ACCURACY);
  if (!accurate) {
    return `Your fastest ${length}: ${speedAndAccuracy(fastest)}, on ${certificateDate(fastest.at)}. A${needs.slice(1)}, so slow down a little.`;
  }
  const best = `Your best ${length}: ${speedAndAccuracy(accurate)}, on ${certificateDate(accurate.at)}.`;
  if (Math.floor(fastest.wpm) <= Math.floor(accurate.wpm)) return best;
  return `${best} You have also reached ${Math.floor(fastest.wpm)} WPM, but at ${Math.floor(fastest.accuracy)}% accuracy: ${needs}.`;
}

export interface CertificateText {
  heading: string;
  name: string;
  completed: string;
  milestone: string;
  /** The best long test in one line, or `null` when there is none. */
  result: string | null;
  issued: string;
  disclaimer: string;
}

/** Every line of a certificate. `now` is the moment it is issued. */
export function certificateText(level: CertificateLevel, name: string, now: number): CertificateText {
  const t = level.test;
  return {
    heading: "Certificate of practice",
    name: cleanName(name) || "A Typid learner",
    completed: "has completed",
    milestone: level.milestone,
    // Rounded down, so the certificate never claims more than was typed.
    result: t ? `Best ${testLengthLabel(t.durationMs)}: ${speedAndAccuracy(t)}, on ${certificateDate(t.at)}` : null,
    issued: `Issued ${certificateDate(now)}`,
    disclaimer: CERT_DISCLAIMER,
  };
}

/** A file name for the downloaded picture: lowercase letters, digits and hyphens only. */
export function certificateFileName(name: string, id: CertificateId): string {
  const slug = cleanName(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `typid-certificate-${id}${slug ? `-${slug}` : ""}.png`;
}
