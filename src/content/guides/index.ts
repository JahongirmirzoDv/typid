/**
 * The written guides, in reading order. All of the text is original to Typid.
 *
 *   import { GUIDES, getGuide, guideNeighbours } from "@/content/guides";
 */
import { breaks } from "./breaks";
import { eyesOnScreen } from "./eyes-on-screen";
import { homeRow } from "./home-row";
import { howToPractise } from "./how-to-practise";
import { layouts } from "./layouts";
import { learnVim } from "./learn-vim";
import { numbersAndSymbols } from "./numbers-and-symbols";
import { plateaus } from "./plateaus";
import { posture } from "./posture";
import { relearning } from "./relearning";
import { rhythm } from "./rhythm";
import { scores } from "./scores";
import { shiftKeys } from "./shift-keys";
import { shortcuts } from "./shortcuts";
import type { Guide } from "./types";
import { typingCode } from "./typing-code";

export type { Guide, GuideBlock, GuideLink, GuideSection } from "./types";
export { blockTexts, countWords, guideWordCount, plainText, readingMinutes, sectionId } from "./text";

/** Every guide, in the order a new learner would want them. */
export const GUIDES: readonly Guide[] = [
  posture,
  homeRow,
  howToPractise,
  shiftKeys,
  eyesOnScreen,
  rhythm,
  plateaus,
  relearning,
  numbersAndSymbols,
  typingCode,
  learnVim,
  scores,
  layouts,
  breaks,
  shortcuts,
];

const BY_SLUG: ReadonlyMap<string, Guide> = new Map(GUIDES.map((g) => [g.slug, g]));

/** The guide with the given slug, or `undefined` when there is none. */
export function getGuide(slug: string): Guide | undefined {
  return BY_SLUG.get(slug);
}

/** The guides before and after one in reading order; `null` at either end and for an unknown slug. */
export function guideNeighbours(slug: string): { previous: Guide | null; next: Guide | null } {
  const at = GUIDES.findIndex((g) => g.slug === slug);
  if (at < 0) return { previous: null, next: null };
  return { previous: GUIDES[at - 1] ?? null, next: GUIDES[at + 1] ?? null };
}
