import { Fragment } from "react";
import { splitLabel } from "./keys";

const ARROW_NAMES: Readonly<Record<string, string>> = {
  "←": "Left arrow",
  "→": "Right arrow",
  "↑": "Up arrow",
  "↓": "Down arrow",
};

/** One key, drawn as a keycap. Symbols are read out by name, not by shape. */
export function Keycap({ label }: { label: string }) {
  const { symbol, word } = splitLabel(label);
  const arrow = ARROW_NAMES[word];
  return (
    <kbd className="inline-flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-md border border-b-2 border-line bg-surface-2 px-2.5 font-mono text-sm text-text">
      {symbol && <span aria-hidden="true">{symbol}</span>}
      {arrow ? (
        <>
          <span aria-hidden="true">{word}</span>
          <span className="sr-only">{arrow}</span>
        </>
      ) : (
        word
      )}
    </kbd>
  );
}

/**
 * A task's keys as keycaps. Keys pressed together are joined with a plus sign;
 * separate shortcuts sit apart from each other.
 */
export function KeyRow({ chords, label, className = "" }: { chords: string[][]; label: string; className?: string }) {
  return (
    <ul aria-label={label} className={`flex flex-wrap items-center gap-x-6 gap-y-3 ${className}`}>
      {chords.map((chord, i) => (
        <li key={i} className="flex items-center gap-1.5">
          {chord.map((key, j) => (
            <Fragment key={j}>
              {j > 0 && <span className="text-sm text-sub">+</span>}
              <Keycap label={key} />
            </Fragment>
          ))}
        </li>
      ))}
    </ul>
  );
}
