/**
 * The marked-text notation of `EditorTask.start` and `EditorTask.goal`
 * (src/content/curriculum/types.ts): "|" marks the cursor and "[" … "]" a
 * selection. Pure functions; nothing here touches the DOM.
 *
 * Extras the contract leaves open:
 * - a backslash in front of "|", "[", "]" or "\" keeps that character as text;
 * - with no marker, a start puts the cursor at the end, and a goal is judged
 *   on its text alone;
 * - a "[" … "]" pair wins over a "|"; brackets that make no pair are text.
 */

/** What a text box holds: the same three values a `<textarea>` reports. */
export interface EditorState {
  text: string;
  selectionStart: number;
  selectionEnd: number;
}

interface Scan extends EditorState {
  /** True when the string marked a cursor or a selection. */
  marked: boolean;
}

const MARKERS = "|[]\\";

function unifyNewlines(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

function scan(input: string): Scan {
  const src = unifyNewlines(input);

  // Step 1: characters, with escaped ones flagged as plain text.
  const chars: { ch: string; plain: boolean }[] = [];
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    const next = src[i + 1];
    if (ch === "\\" && next !== undefined && MARKERS.includes(next)) {
      chars.push({ ch: next, plain: true });
      i++;
    } else {
      chars.push({ ch, plain: ch === "\\" });
    }
  }

  // Step 2: which characters are markers.
  const open = chars.findIndex((c) => !c.plain && c.ch === "[");
  const close = open < 0 ? -1 : chars.findIndex((c, i) => i > open && !c.plain && c.ch === "]");
  const hasSelection = close >= 0;
  const pipe = hasSelection ? -1 : chars.findIndex((c) => !c.plain && c.ch === "|");

  // Step 3: the text without its markers, and where they stood.
  let text = "";
  let selectionStart = -1;
  let selectionEnd = -1;
  chars.forEach((c, i) => {
    if (hasSelection && i === open) selectionStart = text.length;
    else if (hasSelection && i === close) selectionEnd = text.length;
    else if (i === pipe) selectionStart = selectionEnd = text.length;
    else text += c.ch;
  });

  const marked = hasSelection || pipe >= 0;
  if (!marked) selectionStart = selectionEnd = text.length;
  return { text, selectionStart, selectionEnd, marked };
}

/** Reads a marked string into text plus cursor or selection offsets. */
export function parseMarked(marked: string): EditorState {
  const { text, selectionStart, selectionEnd } = scan(marked);
  return { text, selectionStart, selectionEnd };
}

/** How close a text box is to a goal: all there, only the cursor left, or the text still differs. */
export type GoalProgress = "done" | "cursor" | "text";

export function progressToGoal(state: EditorState, goal: string): GoalProgress {
  const want = scan(goal);
  if (unifyNewlines(state.text) !== want.text) return "text";
  if (!want.marked) return "done";
  // Offsets are counted in text with plain new lines, the way the goal counts them.
  const at = (offset: number) => unifyNewlines(state.text.slice(0, offset)).length;
  const from = at(Math.min(state.selectionStart, state.selectionEnd));
  const to = at(Math.max(state.selectionStart, state.selectionEnd));
  return from === want.selectionStart && to === want.selectionEnd ? "done" : "cursor";
}

/**
 * True when the box matches the goal: the same text and, if the goal marks
 * one, the same cursor or selection. Only the result is judged, never the keys
 * that produced it, and not the direction a selection was made in.
 */
export function matchesGoal(state: EditorState, goal: string): boolean {
  return progressToGoal(state, goal) === "done";
}

/** A marked string cut into the pieces a preview draws. */
export interface MarkedParts {
  before: string;
  selected: string;
  after: string;
  /** True when a cursor should be drawn between `before` and `after`. */
  cursor: boolean;
}

export function splitMarked(marked: string): MarkedParts {
  const s = scan(marked);
  return {
    before: s.text.slice(0, s.selectionStart),
    selected: s.text.slice(s.selectionStart, s.selectionEnd),
    after: s.text.slice(s.selectionEnd),
    cursor: s.marked && s.selectionStart === s.selectionEnd,
  };
}

function spoken(text: string): string {
  return text.replace(/\n/g, " (new line) ").replace(/\t/g, " (tab) ");
}

/** The same picture as the preview, in words, for screen readers. */
export function describeMarked(marked: string): string {
  const s = scan(marked);
  const { text } = s;
  if (text === "") return "The box is empty.";
  const reads = `The text reads "${spoken(text)}".`;
  if (!s.marked) return reads;

  if (s.selectionStart !== s.selectionEnd) {
    const all = s.selectionStart === 0 && s.selectionEnd === text.length;
    const picked = spoken(text.slice(s.selectionStart, s.selectionEnd));
    return `${reads} ${all ? "All of the text is selected." : `"${picked}" is selected.`}`;
  }

  const pos = s.selectionStart;
  const lineStart = text.lastIndexOf("\n", pos - 1) + 1;
  const nextBreak = text.indexOf("\n", pos);
  const lineEnd = nextBreak < 0 ? text.length : nextBreak;
  let where: string;
  if (text.includes("\n")) {
    const line = text.slice(0, pos).split("\n").length;
    if (pos === lineStart) where = `at the start of line ${line}`;
    else if (pos === lineEnd) where = `at the end of line ${line}`;
    else where = `after "${wordsBefore(text.slice(lineStart, pos))}"`;
  } else if (pos === 0) where = "at the start";
  else if (pos === text.length) where = "at the end";
  else where = `after "${wordsBefore(text.slice(lineStart, pos))}"`;
  return `${reads} The cursor is ${where}.`;
}

/** The last word or two of a piece of text, enough to say where a cursor sits. */
function wordsBefore(text: string): string {
  const tail = text.match(/(?:\S+\s*){1,2}$/);
  return spoken(tail ? tail[0] : text);
}
