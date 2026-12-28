import { Fragment, type ReactNode } from "react";

/** A sentence in which the parts between backticks are drawn as keys. */
export function Ticked({ text }: { text: string }): ReactNode {
  return text.split("`").map((part, i) =>
    i % 2 === 0 ? (
      <Fragment key={i}>{part}</Fragment>
    ) : (
      <kbd
        key={i}
        translate="no"
        className="whitespace-pre-wrap rounded-md border border-b-2 border-line bg-surface-2 box-decoration-clone px-1.5 py-px font-mono text-[0.88em] text-text"
      >
        {part}
      </kbd>
    ),
  );
}
