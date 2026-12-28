/** Choosing a keyboard layout: every place where the learner can do it comes through here. */
import { locate } from "@/content/keyboard";
import { qwerty, qwertyUk, storeOf } from "@/content/layouts";
import type { LayoutId } from "@/content/types";
import { getKnowledge, updateKnowledge } from "@/store/db";
import { useSettings } from "@/store/settings";

const placeOn = (layout: typeof qwerty, ch: string) => {
  const at = locate(layout, ch);
  return at && `${at.key.code} ${at.shift}`;
};

/** The marks that both QWERTYs have, on another key each. */
export const MOVED_MARKS: readonly string[] = Object.values(qwerty.chars)
  .flat()
  .filter((ch) => locate(qwertyUk, ch) !== null && placeOn(qwerty, ch) !== placeOn(qwertyUk, ch));

/**
 * Sets the layout. The two QWERTYs share what is known about their keys
 * (`storeOf`), but a learner who found @ over the 2 has not found it over the '
 * yet. So a change from one to the other makes the moved marks they met due for
 * review at once. The lights stay until then: changing back loses nothing.
 * Never throws.
 */
export async function changeLayout(next: LayoutId, now: number): Promise<void> {
  const before = useSettings.getState().layout;
  useSettings.getState().set("layout", next);
  if (before === next || storeOf(before) !== storeOf(next)) return;
  try {
    const met = new Set((await getKnowledge(next)).map((k) => k.key));
    for (const key of MOVED_MARKS) {
      if (!met.has(key)) continue;
      await updateKnowledge(next, key, now, (k) => ({ ...k, review: { ...k.review, due: Math.min(k.review.due, now) } }));
    }
  } catch {
    // The reviews come on their usual days.
  }
}
