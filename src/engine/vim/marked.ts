/**
 * Text for the practice box, with "▮" before the character under the cursor: "one ▮two". Where a selection matters,
 * "▯" stands before the character at its other end: "one ▯two thre▮e".
 */
import type { Pos } from "./types";

export const CURSOR_MARK = "▮";
export const ANCHOR_MARK = "▯";

export interface Marked {
  lines: string[];
  cursor: Pos;
  /** Whether the text named a place for the cursor. */
  marked: boolean;
  /** The other end of the selection, where the text names one. */
  anchor: Pos | null;
}

/** Takes one mark out of the lines and says where it stood. */
function take(lines: string[], mark: string, other: string): Pos | null {
  const line = lines.findIndex((l) => l.includes(mark));
  if (line < 0) return null;
  const at = lines[line].indexOf(mark);
  const before = lines[line].slice(0, at);
  lines[line] = before + lines[line].slice(at + mark.length);
  return { line, col: [...before.replace(other, "")].length };
}

export function parseMarked(text: string): Marked {
  const lines = text.split("\n");
  const cursor = take(lines, CURSOR_MARK, ANCHOR_MARK);
  const anchor = take(lines, ANCHOR_MARK, "");
  return { lines, cursor: cursor ?? { line: 0, col: 0 }, marked: cursor !== null, anchor };
}

export function formatMarked(lines: readonly string[], cursor: Pos): string {
  return lines
    .map((text, i) => {
      if (i !== cursor.line) return text;
      const chars = [...text];
      return chars.slice(0, cursor.col).join("") + CURSOR_MARK + chars.slice(cursor.col).join("");
    })
    .join("\n");
}
