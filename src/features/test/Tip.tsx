"use client";

import { useEffect, useId, useState, type CSSProperties, type ReactNode, type SyntheticEvent } from "react";

/** Switches a transition off for learners who asked for less motion, by system setting or in Typid's settings. */
export const CALM = "motion-reduce:transition-none [html[data-motion=reduce]_&]:transition-none";

/** The widest a tip gets, and how far it stays from the edge of the screen, in pixels. */
const MAX_WIDTH = 240;
const EDGE = 8;
/** Room a tip needs below its content before it is shown above instead. */
const ROOM_BELOW = 96;

/** Where a tip goes for its content: under it, or above when there is no room, and always on screen. */
function placeUnder(el: HTMLElement): CSSProperties {
  const box = el.getBoundingClientRect();
  const width = Math.min(MAX_WIDTH, window.innerWidth - 2 * EDGE);
  const left = Math.max(EDGE, Math.min(box.left, window.innerWidth - EDGE - width));
  const below = window.innerHeight - box.bottom >= ROOM_BELOW;
  return { left, maxWidth: width, ...(below ? { top: box.bottom + 8 } : { bottom: window.innerHeight - box.top + 8 }) };
}

/**
 * A short explanation that appears on hover, on keyboard focus and on a tap.
 * The wrapped content stays readable on its own; the tip only adds to it.
 *
 * The tip is placed against the screen when it opens, so it never hangs off
 * the edge of a phone, and it takes up no room while it is closed.
 */
export function Tip({
  text,
  children,
  block = false,
  className = "",
}: {
  text: string;
  children: ReactNode;
  /** Wrap block content (a stat, a card) instead of a few words. */
  block?: boolean;
  className?: string;
}) {
  const id = useId();
  /** The content the open tip belongs to; `null` while it is closed. */
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [place, setPlace] = useState<CSSProperties | null>(null);
  const open = anchor !== null && place !== null;

  // The tip is placed against the screen, so it has to follow its content when the page moves.
  // (Tabbing to something off-screen scrolls it into view just after it takes focus.)
  useEffect(() => {
    if (!anchor) return;
    const follow = () => setPlace(placeUnder(anchor));
    window.addEventListener("scroll", follow, { passive: true, capture: true });
    window.addEventListener("resize", follow);
    return () => {
      window.removeEventListener("scroll", follow, { capture: true });
      window.removeEventListener("resize", follow);
    };
  }, [anchor]);

  const show = (e: SyntheticEvent<HTMLElement>) => {
    setAnchor(e.currentTarget);
    setPlace(placeUnder(e.currentTarget));
  };
  const hide = () => {
    setAnchor(null);
    setPlace(null);
  };

  const Wrap = block ? "div" : "span";
  return (
    <Wrap
      tabIndex={0}
      aria-describedby={id}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      onKeyDown={(e) => {
        if (e.key === "Escape") hide();
      }}
      className={`cursor-help rounded ${block ? "w-fit" : "inline-flex"} ${className}`}
    >
      {children}
      <span
        id={id}
        role="tooltip"
        style={place ?? undefined}
        className={`pointer-events-none fixed z-30 w-max rounded-theme border border-line bg-surface-2 px-2.5 py-1.5 text-left font-sans text-xs font-normal leading-snug tracking-normal text-text shadow-lg ${
          open ? "block" : "hidden"
        }`}
      >
        {text}
      </span>
    </Wrap>
  );
}
