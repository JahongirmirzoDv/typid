/** A text as rows of spans: what the surface draws, for the box, for its goal and for a text that stands still. */
import type { Mode, Pos, VimState } from "@/engine/vim/types";
import type { GoalLine, SpaceGap } from "./compare";

export type CursorShape =
  | "block"
  | "line"
  | "underline"
  /** The keys go to the line under the text for now. */
  | "waiting";

export interface Selection {
  kind: "char" | "line" | "block";
  from: Pos;
  to: Pos;
  /** A block that reaches the end of every line. */
  toEnd: boolean;
}

export type Range = readonly [from: number, to: number];

export interface Look {
  lines: readonly string[];
  /** First line in the window, and how many it shows. */
  top: number;
  height: number;
  cursor?: (Pos & { shape: CursorShape }) | null;
  selection?: Selection | null;
  /** Where the last search matches on a line. */
  matches?: ((line: string) => readonly Range[]) | null;
  /** The place to go to. */
  target?: Pos | null;
  /** Where spaces are wrong. Those that are too many are drawn as dots. */
  spaces?: readonly SpaceGap[] | null;
  /** For a goal: how each line differs from the text now. */
  compared?: readonly GoalLine[] | null;
  /** For a goal: lines of the text now that must go away after the last one. */
  goneAtEnd?: number;
}

export interface Span {
  text: string;
  /** Names of marks, without the prefix they have in box.css. Empty for plain text. */
  cls: string;
}

export interface Row {
  /** Counted from 1. */
  number: number;
  /** Names of marks for the whole line. */
  cls: string;
  spans: Span[];
}

export function cursorShape(mode: Mode): CursorShape {
  if (mode === "insert") return "line";
  if (mode === "replace") return "underline";
  return mode === "command" || mode === "search" ? "waiting" : "block";
}

export function lookOf(state: VimState): Look {
  const { mode, anchor, cursor } = state;
  const kind = mode === "visual" ? "char" : mode === "visual-line" ? "line" : mode === "visual-block" ? "block" : null;
  return {
    lines: state.lines,
    top: state.top,
    height: state.options.height,
    cursor: { ...cursor, shape: cursorShape(mode) },
    selection: kind && anchor ? { kind, from: anchor, to: cursor, toEnd: state.blockToEnd } : null,
  };
}

/** The columns of a line that are selected. One more than its length means that its end is selected too. */
export function selectionOn({ kind, from, to, toEnd }: Selection, line: number, length: number): Range | null {
  const [first, last] = from.line < to.line || (from.line === to.line && from.col <= to.col) ? [from, to] : [to, from];
  if (line < first.line || line > last.line) return null;
  if (kind === "line") return [0, length + 1];
  if (kind === "char") return [line === first.line ? first.col : 0, line === last.line ? Math.min(last.col + 1, length + 1) : length + 1];
  const left = Math.min(from.col, to.col);
  const right = toEnd ? length : Math.min(Math.max(from.col, to.col) + 1, length);
  return left < right ? [left, right] : null;
}

/** One line of the window. */
export function rowOf(look: Look, line: number): Row {
  const text = look.lines[line];
  const chars = [...text];
  const marks: string[][] = [];
  const mark = (name: string, from: number, to: number) => {
    for (let col = from; col < to; col++) (marks[col] ??= []).push(name);
  };

  const { cursor, target, selection } = look;
  if (cursor?.line === line) mark(cursor.shape, cursor.col, cursor.col + 1);
  if (target?.line === line) mark("ring", target.col, target.col + 1);
  for (const gap of look.spaces ?? []) {
    if (gap.line !== line) continue;
    mark("space", gap.col, gap.col + gap.n);
    chars.fill("·", gap.col, gap.col + Math.max(0, gap.n));
  }
  const selected = selection ? selectionOn(selection, line, chars.length) : null;
  if (selected) mark("select", ...selected);
  for (const [from, to] of look.matches?.(text) ?? []) mark("match", from, to);
  for (const [from, to] of look.compared?.[line]?.ranges ?? []) {
    if (from < to) mark("change", from, to);
    else mark("gap", from, from + 1);
  }

  const spans: Span[] = [];
  const cells = Math.max(chars.length, marks.length);
  for (let col = 0; col < cells; col++) {
    const tail = col >= chars.length;
    // Past the end there is one cell at most, for a cursor or for the end of a selected line.
    if (tail && (!marks[col] || spans.at(-1)?.cls.endsWith("tail"))) continue;
    const cls = [...(marks[col] ?? []), ...(tail ? ["tail"] : [])].join(" ");
    const last = spans.at(-1);
    if (last && last.cls === cls) last.text += chars[col];
    else spans.push({ text: tail ? " " : chars[col], cls });
  }
  return { number: line + 1, cls: rowClass(look, line), spans };
}

function rowClass({ target, compared, goneAtEnd = 0, lines }: Look, line: number): string {
  const names: string[] = [];
  if (target?.line === line) names.push("aim");
  const goal = compared?.[line];
  if (goal) {
    if (goal.isNew) names.push("new");
    if (goal.gone > 0) names.push("gone");
    if (!goal.isNew && goal.ranges.length === 0) names.push("right");
    if (goneAtEnd > 0 && line === lines.length - 1) names.push("gone-after");
  }
  return names.join(" ");
}

/** The numbers of the lines in the window, from 0. */
export function windowOf(look: Pick<Look, "lines" | "top" | "height">): Range {
  return [Math.min(look.top, Math.max(0, look.lines.length - 1)), Math.min(look.lines.length, look.top + look.height)];
}

export function rowsOf(look: Look): Row[] {
  const [from, to] = windowOf(look);
  return Array.from({ length: Math.max(0, to - from) }, (_, i) => rowOf(look, from + i));
}
