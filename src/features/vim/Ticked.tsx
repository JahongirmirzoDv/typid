import { Fragment, type ReactNode } from "react";

/** Commands up to this length stay on one line: they fit on the narrowest phone. */
const WHOLE = 24;

/** A sentence in which the parts between backticks are drawn as keys. */
export function Ticked({ text }: { text: string }): ReactNode {
  return text.split("`").map((part, i) =>
    i % 2 === 0 ? (
      <Fragment key={i}>{part}</Fragment>
    ) : (
      <kbd
        key={i}
        translate="no"
        className={`${part.length <= WHOLE ? "whitespace-pre" : "whitespace-pre-wrap"} rounded-md border border-b-2 border-line bg-surface-2 box-decoration-clone px-1.5 py-px font-mono text-[0.88em] text-text`}
      >
        {part}
      </kbd>
    ),
  );
}
