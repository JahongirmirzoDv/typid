/**
 * The decisions of the first visit: the three ways a visitor can describe
 * themselves, how long their placement test is, which speed to aim for
 * afterwards and where in the course to begin. All pure, so every rule here
 * is tested without a browser.
 */
import { UNIT_LIST, firstUnitFor, stageById, unitMeta, unitsOfStage } from "@/content/curriculum";
import type { StageId } from "@/content/curriculum/types";
import type { Profile } from "@/store/progress";

/** One answer to "Where are you starting from?". */
export interface Choice {
  profile: Profile;
  /** The number key that picks it. */
  key: "1" | "2" | "3";
  title: string;
  /** What happens next, in one line. */
  line: string;
}

export const CHOICES: readonly Choice[] = [
  {
    profile: "new",
    key: "1",
    title: "I am new to touch typing",
    line: "Start at the very beginning, with where your fingers rest.",
  },
  {
    profile: "relearner",
    key: "2",
    title: "I type, but I look at the keys or use a few fingers",
    line: "Take a 30-second test to save your speed today, then learn the proper fingers.",
  },
  {
    profile: "experienced",
    key: "3",
    title: "I already touch type",
    line: "Take a 60-second test and see where to start.",
  },
];

/** The choice for a profile. */
export function choiceFor(profile: Profile): Choice {
  return CHOICES.find((c) => c.profile === profile) as Choice;
}

/** The profile a number key picks ("1", "2" or "3"), or `null` for any other key. */
export function profileForKey(key: string): Profile | null {
  return CHOICES.find((c) => c.key === key)?.profile ?? null;
}

export type PlacementSeconds = 30 | 60;

/** How long the placement test runs for a profile; `null` when there is none (beginners). */
export function placementSeconds(profile: Profile): PlacementSeconds | null {
  if (profile === "relearner") return 30;
  if (profile === "experienced") return 60;
  return null;
}

/** The mode a placement result is stored under, apart from ordinary tests. */
export function placementMode(seconds: PlacementSeconds): "placement-30" | "placement-60" {
  return seconds === 30 ? "placement-30" : "placement-60";
}

/** The slowest target anyone is given, and what a beginner starts with. */
const FIRST_TARGET = 20;
/** The top of the target-speed setting. */
const MAX_TARGET = 150;
/** For a touch typist with no baseline: the speed goal of the course's final exam. */
const NO_BASELINE_TARGET = 40;

function realSpeed(wpm: number | null): number | null {
  return wpm !== null && Number.isFinite(wpm) && wpm >= 0 ? wpm : null;
}

/**
 * The target speed to set after the first visit, in WPM.
 * - new: 20.
 * - relearner: 60% of the baseline to the nearest 5, and at least 20. Proper
 *   fingers are slower at first, so the first goal sits below today's speed.
 * - experienced: the baseline plus 10, rounded up to a 5, at most 150.
 * `placementWpm` is `null` when no placement test was taken.
 */
export function suggestTarget(profile: Profile, placementWpm: number | null): number {
  const base = realSpeed(placementWpm);
  if (profile === "new") return FIRST_TARGET;
  if (profile === "relearner") {
    if (base === null) return FIRST_TARGET;
    // 60% of the baseline in steps of 5: base * 0.6 / 5, written so halves stay exact.
    const sixty = Math.round((base * 3) / 25) * 5;
    return Math.min(MAX_TARGET, Math.max(FIRST_TARGET, sixty));
  }
  if (base === null) return NO_BASELINE_TARGET;
  return Math.min(MAX_TARGET, Math.ceil((base + 10) / 5) * 5);
}

/** Where to begin. */
export type StartPlace =
  /** One unit of the course. */
  | { kind: "unit"; stage: StageId; unitId: string }
  /** A stage of the course; `unitId` is its first unit. */
  | { kind: "stage"; stage: StageId; unitId: string }
  /** Past the course: the smart trainer and the tests. */
  | { kind: "practice"; stage: null; unitId: null };

/** Below this speed a touch typist is sent back to the letters. */
export const LETTERS_BELOW_WPM = 25;
/** Below this accuracy a touch typist is sent back to the letters, whatever the speed. */
export const LETTERS_BELOW_ACCURACY = 90;
/** Up to this speed the capitals stage comes first; above it, fluency. */
export const CAPITALS_UP_TO_WPM = 45;
/**
 * From this speed, with at least `SKIP_COURSE_ACCURACY`, the course has no
 * speed goal left to offer (its final exam asks for 40 WPM), so the trainer
 * and the tests are the place to start.
 */
export const SKIP_COURSE_WPM = 60;
export const SKIP_COURSE_ACCURACY = 95;

function unitPlace(unitId: string): StartPlace {
  return { kind: "unit", stage: (unitMeta(unitId)?.stage ?? "keyboard") as StageId, unitId };
}

function stagePlace(stage: StageId): StartPlace {
  return { kind: "stage", stage, unitId: unitsOfStage(stage)[0].id };
}

/** The first unit that teaches a letter. */
function firstLetterUnitId(): string {
  const unit = UNIT_LIST.find((u) => u.newKeys.some((k) => k >= "a" && k <= "z" && k.length === 1));
  return (unit ?? UNIT_LIST[0]).id;
}

/**
 * The unit or section to begin with.
 * - new and relearner: the first lesson the course gives that profile. A
 *   relearner's speed does not matter: the fingers have to be learned afresh.
 * - experienced, from the placement test (`accuracy` is 0 to 100):
 *   under 25 WPM or under 90% accuracy, the first letter unit;
 *   25 to 45 WPM, the capitals stage; above that, the fluency stage;
 *   60 WPM or more at 95% or better, straight to the trainer and tests.
 *   With no test result, the fluency stage, where the course starts touch typists.
 */
export function recommendStart(profile: Profile, placementWpm: number | null, accuracy: number | null): StartPlace {
  if (profile !== "experienced") return unitPlace(firstUnitFor(profile));

  const wpm = realSpeed(placementWpm);
  if (wpm === null) return stagePlace("fluency");
  if (wpm < LETTERS_BELOW_WPM || (accuracy !== null && accuracy < LETTERS_BELOW_ACCURACY)) {
    return unitPlace(firstLetterUnitId());
  }
  if (wpm <= CAPITALS_UP_TO_WPM) return stagePlace("capitals");
  if (wpm >= SKIP_COURSE_WPM && accuracy !== null && accuracy >= SKIP_COURSE_ACCURACY) {
    return { kind: "practice", stage: null, unitId: null };
  }
  return stagePlace("fluency");
}

/** The page a start place opens. */
export function startHref(place: StartPlace): string {
  return place.kind === "practice" ? "/trainer/" : `/learn/${place.unitId}/`;
}

/** A start place in words. */
export interface StartCopy {
  title: string;
  /** Why this is the place, in a sentence or two. */
  why: string;
  /** The label of the button that goes there. */
  action: string;
}

const STAGE_WHY: Partial<Record<StageId, string>> = {
  capitals: "You know the letters. Next come both Shift keys and the marks that real sentences need.",
  fluency: "You are quick with everyday words. Fluency builds whole words and a steady rhythm on top of that.",
};

/** The words for a start place: a title, the reason, and the button label. */
export function describeStart(place: StartPlace): StartCopy {
  if (place.kind === "practice") {
    return {
      title: "Go straight to the trainer and tests",
      why: "You are already faster than the course asks for. The smart trainer finds your weakest keys and works on them.",
      action: "Open the smart trainer",
    };
  }
  if (place.kind === "stage") {
    const stage = stageById(place.stage);
    return {
      title: `Start at ${stage.title}`,
      why: STAGE_WHY[place.stage] ?? stage.summary,
      action: `Start ${stage.title}`,
    };
  }
  const unit = unitMeta(place.unitId);
  if (place.stage === "keyboard") {
    // Only the course's first unit is "lesson 1". A relearner skips the tour and
    // opens Unit 2, so the button names that unit, as the page it opens does.
    if (unit && unit.number > 1) {
      return { title: `Start with ${unit.title}`, why: unit.summary, action: `Start with ${unit.title}` };
    }
    return {
      title: "Start with lesson 1",
      why: "The first lesson shows you the keyboard and where your fingers rest.",
      action: "Start lesson 1",
    };
  }
  return {
    title: "Start with the home row",
    why: "A fresh pass through the letters will make every finger sure of its key. It goes quickly when you already type.",
    action: unit ? `Start with ${unit.title}` : "Start the home row",
  };
}

/** The 26 letters, in the order the course teaches them. */
const COURSE_LETTERS: readonly string[] = UNIT_LIST.flatMap((u) => u.newKeys).filter(
  (k) => k.length === 1 && k >= "a" && k <= "z",
);

/**
 * The keys practice may use for this learner. `taught` is what the course has
 * taught so far (`useCourse().knownKeys`). A touch typist knows every letter
 * from the start; everyone else knows exactly what they were taught. Space
 * comes last, as in `knownKeysAfter`.
 */
export function knownKeysFor(profile: Profile | null, taught: readonly string[]): string[] {
  if (profile !== "experienced") return [...taught];
  const keys = new Set<string>(COURSE_LETTERS);
  for (const key of taught) if (key !== " ") keys.add(key);
  return [...keys, " "];
}
