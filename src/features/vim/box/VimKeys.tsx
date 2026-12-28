import { capsOf, describeCaps, type Cap } from "./caps";
import type { VimKeysProps } from "../types";

const SIZE = {
  sm: "min-h-7 min-w-7 px-1.5 py-1 text-sm",
  md: "min-h-10 min-w-10 px-2.5 py-1.5 text-lg",
} as const;

type Turn = "plain" | "done" | "next" | "later";

const LOOK: Readonly<Record<Turn, string>> = {
  plain: "border-line bg-surface-2 text-text",
  done: "border-line bg-transparent text-sub",
  // With the colours of the system there is no fill, so a line goes round it.
  next: "border-main bg-main text-on-main forced-colors:outline-2 forced-colors:outline-offset-2",
  later: "border-line bg-surface-2 text-text",
};

function turnOf(cap: Cap, next: number | undefined): Turn {
  if (next === undefined) return "plain";
  return next >= cap.to ? "done" : next >= cap.from ? "next" : "later";
}

/** Spaces at the ends of a text cannot be seen, so they are drawn. */
const visible = (text: string) => text.replace(/^ +| +$/g, (spaces) => "␣".repeat(spaces.length));

/** The text on a wide cap, with the letters that are typed already set apart. */
function Letters({ cap, next }: { cap: Cap; next: number | undefined }) {
  const chars = [...visible(cap.label)];
  const at = next === undefined ? -1 : next - cap.from;
  if (at <= 0 || at >= chars.length) return visible(cap.label);
  return (
    <>
      <span className="opacity-80">{chars.slice(0, at).join("")}</span>
      <span className="underline decoration-2 underline-offset-4">{chars[at]}</span>
      {chars.slice(at + 1).join("")}
    </>
  );
}

/** Keys as caps, in the order they are pressed. What is typed as text is one wide cap. */
export function VimKeys({ keys, next, size = "md", from }: VimKeysProps) {
  const caps = capsOf(keys, from);
  return (
    <span translate="no" className={`inline-flex flex-wrap items-center align-middle ${size === "sm" ? "gap-1" : "gap-1.5"}`}>
      <span className="sr-only">{describeCaps(caps)}</span>
      {caps.map((cap) => {
        const turn = turnOf(cap, next);
        return (
          <kbd
            key={cap.from}
            aria-hidden
            data-turn={turn}
            className={`inline-flex max-w-full items-center justify-center whitespace-pre-wrap break-all rounded-md border border-b-2 font-mono leading-tight ${SIZE[size]} ${LOOK[turn]}`}
          >
            {cap.kind === "text" ? (
              <span>
                <Letters cap={cap} next={next} />
              </span>
            ) : (
              cap.label
            )}
          </kbd>
        );
      })}
    </span>
  );
}
