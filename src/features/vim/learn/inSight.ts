import { useEffect, type RefObject } from "react";
import { CURSOR, RING } from "../box/Screen";

/** Free space left at the edge of the window when the page is moved for something. */
export const MARGIN = 16;

interface Place {
  top: number;
  bottom: number;
}

/** Places of a task on the page, from the top of the window. */
export interface Area {
  /** The sentence that says what to do. */
  top: number;
  /** Where the text ends, and what stands right under it: the keys to press, or the buttons. */
  see: number;
  /** Where the last button or the keyboard ends. */
  end: number;
  /** The title of the step, or `top` where there is none. */
  title: number;
}

/**
 * How far the page has to move so that a task can be done without scrolling. The title of the step leaves the window for
 * the text and what stands right under it, but not for the rest, such as the keyboard. The first line of the task leaves it
 * only for a `mark` that would be out of sight: the cursor and the ring, the last one before the others. The lowest
 * `covered` pixels of the window are under the status line.
 */
export function moveFor({ top, see, end, title }: Area, height: number, marks: readonly Place[] = [], covered = 0): number {
  const upTo = (bottom: number, first: number) => Math.min(bottom + MARGIN - height, first - MARGIN);
  let by = top < 0 ? top - MARGIN : Math.max(0, upTo(see, top), upTo(end, title));
  for (const mark of marks) {
    if (mark.top - by < 0) by = mark.top - MARGIN;
    else if (mark.bottom - by > height - covered) by = mark.bottom + MARGIN - height + covered;
  }
  return by;
}

const keepHeight = (el: HTMLElement) => void (el.style.minHeight = `${el.offsetHeight}px`);

/** The title that stands over an element, if any. */
function titleOver(el: HTMLElement): Element | undefined {
  return [...(el.closest("main")?.querySelectorAll("h2") ?? [])].findLast((h) => h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
}

/**
 * Moves the page once, when a task appears. Goes after the effect that draws the text: it looks for the cursor. `area` holds
 * the task, its box, and all that is needed to do it; `data-see` stands on what is as important as the text.
 * It keeps its height until it goes: what stands under the box is shorter when the task is done, and a page that ends
 * there would be pulled back just as the learner reaches for Next.
 */
export function useInSight(area: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = area.current;
    const box = el?.querySelector(".vb");
    if (!el || !box) return;
    const { top, bottom: end } = el.getBoundingClientRect();
    const see = Math.max(...[box, ...el.querySelectorAll("[data-see]")].map((e) => e.getBoundingClientRect().bottom));
    const title = titleOver(el)?.getBoundingClientRect().top ?? top;
    const marks = [CURSOR, RING].flatMap((what) => box.querySelector(what)?.getBoundingClientRect() ?? []);
    const covered = box.querySelector(".vb-status")!.getBoundingClientRect().height;
    const by = moveFor({ top, see, end, title }, window.innerHeight, marks, covered);
    keepHeight(el);
    if (by !== 0) window.scrollBy(0, by);
  }, [area]);
}
