import type { VimTask } from "@/content/vim/types";
import { parseMarked } from "@/engine/vim/marked";
import type { VimStillProps } from "../types";
import "./box.css";
import { compareTexts } from "./compare";
import type { Look } from "./picture";
import { Rows } from "./Rows";
import { smallFor } from "./small";
import { describeMarked } from "./words";

/** How a marked text looks: its cursor where it names one, and a selection up to its other end. */
export function lookOfMarked(text: string, mode?: VimTask["mode"]): Look {
  const { lines, cursor, marked, anchor } = parseMarked(text);
  const kind = mode === "visual-line" ? "line" : mode === "visual-block" ? "block" : "char";
  return {
    lines,
    top: 0,
    height: lines.length,
    cursor: marked ? { ...cursor, shape: mode === "insert" ? "line" : "block" } : null,
    selection: anchor ? { kind, from: anchor, to: cursor, toEnd: false } : null,
  };
}

/** A text that nothing can change, with its cursor, and with the places that differ from another text. */
export function VimStill({ text, against, label, size = "md", mode }: VimStillProps) {
  const look = lookOfMarked(text, mode);
  const compared = against === undefined ? null : compareTexts(look.lines, parseMarked(against).lines);
  return (
    <figure className="@container m-0 w-full" translate="no">
      {label && <figcaption className="mb-2 text-sm text-sub">{label}</figcaption>}
      <div className="sr-only">
        {describeMarked(text).map((line, i) => (
          <p key={i}>{line}</p>
        ))}
      </div>
      <div aria-hidden data-size={smallFor(look.lines, "alone") ? "sm" : size} data-mode={mode} className="vb-still rounded-theme border border-line bg-surface py-2.5 pl-1.5 pr-3.5">
        <Rows look={{ ...look, compared: compared?.lines, goneAtEnd: compared?.goneAtEnd }} />
      </div>
    </figure>
  );
}
