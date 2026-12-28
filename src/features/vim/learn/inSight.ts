import { useEffect, type RefObject } from "react";
import { CURSOR, RING } from "../box/Screen";

/** Free space left under something when the page is moved for it. */
export const MARGIN = 16;

interface Place {
  top: number;
  bottom: number;
}

/**
 * How far the page has to move so that the box of a task is in sight down to its mode line, where commands appear while
 * they are typed. The first line of the task leaves the top only for a `mark` that would be out of sight: the cursor and
 * the ring, the last one before the others. The lowest `covered` pixels of the window are under the status line.
 * Places are from the top of the window.
 */
export function moveFor({ top, bottom }: Place, height: number, marks: readonly Place[] = [], covered = 0): number {
  const missing = bottom + MARGIN - height;
  let by = top < 0 ? top - MARGIN : missing > 0 ? Math.max(0, Math.min(missing, top - MARGIN)) : 0;
  for (const mark of marks) {
    if (mark.top - by < 0) by = mark.top - MARGIN;
    else if (mark.bottom - by > height - covered) by = mark.bottom + MARGIN - height + covered;
  }
  return by;
}

/** The sentence about the finger under the keys to press. */
const SENTENCE = 44;

const keepHeight = (el: HTMLElement) => void (el.style.minHeight = `${el.offsetHeight}px`);

/**
 * Moves the page once, when a task appears. Goes after the effect that draws the text: it looks for the cursor. `area` holds the task, its box, and the keys to press where they are shown.
 * It keeps its height until it goes: what stands under the box is shorter when the task is done, and a page that ends
 * there would be pulled back just as the learner reaches for Next.
 */
export function useInSight(area: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = area.current;
    const box = el?.querySelector(".vb");
    if (!el || !box) return;
    const cap = [...el.querySelectorAll("[data-turn]")].at(-1);
    const bottom = cap ? cap.getBoundingClientRect().bottom + SENTENCE : box.getBoundingClientRect().bottom;
    const marks = [CURSOR, RING].flatMap((what) => box.querySelector(what)?.getBoundingClientRect() ?? []);
    const covered = box.querySelector(".vb-status")!.getBoundingClientRect().height;
    const by = moveFor({ top: el.getBoundingClientRect().top, bottom }, window.innerHeight, marks, covered);
    keepHeight(el);
    if (by !== 0) window.scrollBy(0, by);
  }, [area]);
}
