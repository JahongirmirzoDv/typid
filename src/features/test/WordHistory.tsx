"use client";

import { useState, type KeyboardEvent } from "react";
import type { WordResult } from "@/engine/types";

function speedOf(w: WordResult): string {
  return w.wpm === null ? "speed not measured" : `${Math.round(w.wpm)} wpm`;
}

function spoken(w: WordResult): string {
  return w.correct ? `${w.target}, ${speedOf(w)}` : `${w.target}, typed as ${w.typed || "nothing"}, ${speedOf(w)}`;
}

/**
 * The words of a run in the order they were typed. Wrong ones are underlined.
 * Hover, tap or move through them with the arrow keys to see each word's speed.
 * The list is one stop in the tab order, however long it is.
 */
export function WordHistory({ words }: { words: readonly WordResult[] }) {
  /** The word whose speed is shown. */
  const [shown, setShown] = useState<number | null>(null);
  /** The word that holds the list's place in the tab order. */
  const [stop, setStop] = useState(0);

  if (words.length === 0) return null;
  const current = shown !== null ? words[shown] : undefined;

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    let to: number;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") to = Math.min(words.length - 1, i + 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") to = Math.max(0, i - 1);
    else if (e.key === "Home") to = 0;
    else if (e.key === "End") to = words.length - 1;
    else return;
    e.preventDefault();
    setStop(to);
    const items = e.currentTarget.closest("ul")?.querySelectorAll<HTMLButtonElement>("button");
    items?.[to]?.focus();
  };

  return (
    <div>
      <p className="mb-2 h-5 font-mono text-sm text-sub" aria-hidden>
        {current ? (
          <>
            <span className="text-text">{current.target}</span>
            {!current.correct && <span> · typed {current.typed ? `"${current.typed}"` : "nothing"}</span>}
            <span> · {speedOf(current)}</span>
          </>
        ) : (
          "Point at a word to see its speed."
        )}
      </p>
      <ul className="flex flex-wrap gap-x-1 gap-y-0.5 font-mono text-base leading-relaxed" onMouseLeave={() => setShown(null)}>
        {words.map((w, i) => (
          <li key={w.index}>
            <button
              type="button"
              tabIndex={i === Math.min(stop, words.length - 1) ? 0 : -1}
              aria-label={spoken(w)}
              onMouseEnter={() => setShown(i)}
              onFocus={() => {
                setShown(i);
                setStop(i);
              }}
              onBlur={() => setShown(null)}
              onClick={() => setShown(i)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={`rounded px-1 ${
                w.correct
                  ? "text-sub hover:text-text focus-visible:text-text"
                  : "text-error underline decoration-2 underline-offset-4"
              }`}
            >
              {w.target}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
