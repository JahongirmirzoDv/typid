/** The moves: each one goes to its place and says how an operator is to take the way there. */
import type { Command } from "./command";
import { cellsAt, chars, charAt, isBlank, len } from "./text";
import { bracketObject, quoteObject, tagObject } from "./enclosed";
import { paragraphObject, sentenceObject, wordObject, type Thing } from "./objects";
import { findPair } from "./pairs";
import { search, searchWord, selectMatch } from "./search";
import {
  fixCursor, END, beep, curChar, curLine, isVisual, lastLine, lineAt, markJump, settleJump, toCell, toFirstText, wanted, type Ed, type Selected,
} from "./state";
import { before } from "./text";
import type { Pos } from "./types";
import { paragraph, sentence, wordBack, wordEnd, wordEndBack, wordForward } from "./words";

export interface Span extends Thing {
  /** A delete over this move goes to the numbered registers, however small it is. */
  numbered: boolean;
  /** The end stays where it is, also at the start of a line. */
  keepEnd: boolean;
}

/** The two ends of the last selection, in the order of the text. */
export function selectedEnds(selected: Selected): { from: Pos; to: Pos } {
  const [a, b] = before(selected.end, selected.start) ? [selected.end, selected.start] : [selected.start, selected.end];
  return selected.mode === "visual-line" ? { from: { line: a.line, col: 0 }, to: { line: b.line, col: END } } : { from: a, to: b };
}

/** The place of a mark, or null when it is not set. */
export function markAt(ed: Ed, name: string): Pos | null {
  if (name === "'" || name === "`") return ed.marks["`"] ?? null;
  if (name === "<" || name === ">") {
    if (!ed.selected) return null;
    const { from, to } = selectedEnds(ed.selected);
    return name === "<" ? from : to;
  }
  if (name === "{" || name === "}") {
    const to = paragraph(ed, ed.cursor.line, name === "}", 1);
    return to && { line: to.line, col: to.toEnd ? Math.max(0, len(lineAt(ed, to.line)) - 1) : 0 };
  }
  if (name === "(" || name === ")") return sentence(ed, ed.cursor, name === ")", 1);
  return ed.marks[name] ?? null;
}

/** Down by lines, to the wanted column. False on the last line. */
export function down(ed: Ed, n: number): boolean {
  const last = lastLine(ed);
  if (n > 0 && ed.cursor.line >= last) return false;
  toCell(ed, Math.min(last, ed.cursor.line + n), wanted(ed));
  return true;
}
export function up(ed: Ed, n: number): boolean {
  if (n > 0 && ed.cursor.line <= 0) return false;
  toCell(ed, Math.max(0, ed.cursor.line - n), wanted(ed));
  return true;
}

/** Off the end of a line again, when a move ended there. */
function backOnLine(ed: Ed, span: Span): void {
  if (ed.cursor.col > 0 && curChar(ed) === "" && !isVisual(ed.mode)) {
    ed.cursor = { line: ed.cursor.line, col: ed.cursor.col - 1 };
    span.inclusive = true;
  }
}

export const fresh = (ed: Ed): Span => ({ start: ed.cursor, linewise: false, inclusive: false, numbered: false, keepEnd: false });

/** Does a move or takes an object. Null when Vim would beep. */
export function move(ed: Ed, cmd: Command): Span | null {
  const span = fresh(ed);
  const op = cmd.operator;
  const n = cmd.count ?? 1;
  const { name } = cmd;
  const fail = (): null => {
    beep(ed);
    return null;
  };
  const ok = (done: boolean): Span | null => (done ? span : fail());
  if (name.length === 2 && (name[0] === "i" || name[0] === "a")) return ok(object(ed, span, name, n));

  switch (name) {
    case "l":
    case " ":
    case "<Right>":
      return ok(right(ed, span, n, name === " ", op !== null));
    case "h":
    case "<Left>":
    case "<BS>":
      return ok(leftBy(ed, span, n, name === "<BS>", op));
    case "j":
    case "<Down>":
    case "<C-n>":
    case "<C-j>":
      span.linewise = true;
      return ok(down(ed, n));
    case "k":
    case "<Up>":
    case "<C-p>":
      span.linewise = true;
      return ok(up(ed, n));
    case "+":
    case "<CR>":
    case "-":
      span.linewise = true;
      if (!(name === "-" ? up(ed, n) : down(ed, n))) return fail();
      toFirstText(ed);
      return span;
    case "_":
    case "line":
      span.linewise = true;
      if (!down(ed, n - 1)) return fail();
      if (op !== "y") toFirstText(ed);
      return span;
    case "gj":
    case "gk":
    case "g<Down>":
    case "g<Up>": {
      span.inclusive = wanted(ed) === END;
      const by = name === "gj" || name === "g<Down>" ? 1 : -1;
      const goal = ed.cursor.line + by * n;
      toCell(ed, Math.max(0, Math.min(lastLine(ed), goal)), wanted(ed));
      return ok(ed.cursor.line === goal);
    }
    case "0":
      notAtEnd(ed);
      ed.cursor = { line: ed.cursor.line, col: 0 };
      ed.wantOld = true;
      return span;
    case "^":
      notAtEnd(ed);
      toFirstText(ed);
      return span;
    case "|":
    case "<Home>": {
      const cell = name === "|" ? n - 1 : 0;
      if (name === "<Home>") notAtEnd(ed);
      toCell(ed, ed.cursor.line, cell);
      ed.want = cell;
      ed.wantOld = false;
      return span;
    }
    case "$":
    case "<End>":
      span.inclusive = true;
      ed.want = END;
      ed.wantOld = false;
      return ok(down(ed, n - 1));
    case "g_": {
      span.inclusive = true;
      ed.want = END;
      ed.wantOld = false;
      if (!down(ed, n - 1)) return fail();
      const c = chars(curLine(ed));
      let { col } = ed.cursor;
      if (col > 0 && col >= c.length) col -= 1;
      while (col > 0 && isBlank(c[col])) col -= 1;
      ed.cursor = { line: ed.cursor.line, col };
      ed.wantOld = true;
      return span;
    }
    case "w":
    case "W":
    case "e":
    case "E":
      return word(ed, span, name, n, op);
    case "b":
    case "B":
      ed.wantOld = true;
      return ok(wordBack(ed, n, name === "B", false));
    case "ge":
    case "gE":
      span.inclusive = true;
      ed.wantOld = true;
      return ok(wordEndBack(ed, n, name === "gE", false));
    case "f":
    case "F":
    case "t":
    case "T": {
      const found = { ch: cmd.arg ?? "", forward: name === "f" || name === "t", till: name === "t" || name === "T" };
      if (ed.run.dots === 0) ed.find = found;
      return ok(findChar(ed, span, found, n, false));
    }
    case ";":
    case ",":
      if (!ed.find) return fail();
      return ok(findChar(ed, span, name === ";" ? ed.find : { ...ed.find, forward: !ed.find.forward }, n, true));
    case "gg":
    case "G":
      span.linewise = true;
      markJump(ed);
      toFirstText(ed, Math.min(lastLine(ed), cmd.count !== null ? Math.max(0, n - 1) : name === "G" ? lastLine(ed) : 0));
      return span;
    case "%":
      return percent(ed, span, cmd.count);
    case "(":
    case ")": {
      span.numbered = true;
      ed.wantOld = true;
      const to = sentence(ed, ed.cursor, name === ")", n);
      if (!to) return fail();
      markJump(ed);
      ed.cursor = to;
      backOnLine(ed, span);
      return span;
    }
    case "{":
    case "}": {
      span.numbered = true;
      ed.wantOld = true;
      const to = paragraph(ed, ed.cursor.line, name === "}", n);
      if (!to) return fail();
      markJump(ed);
      const size = len(lineAt(ed, to.line));
      ed.cursor = { line: to.line, col: to.toEnd && size > 0 ? size - 1 : 0 };
      if (to.toEnd && size > 0) span.inclusive = true;
      return span;
    }
    case "H":
    case "M":
    case "L":
      span.linewise = true;
      markJump(ed);
      toFirstText(ed, screenLine(ed, name, n, op !== null));
      return span;
    case "'":
    case "`":
      return toMark(ed, span, name, cmd.arg ?? "", op !== null);
    case "[(":
    case "[{":
    case "])":
    case "]}": {
      let pos: Pos | null = null;
      for (let k = 0; k < n; k++) {
        const next = findPair(ed, pos ?? ed.cursor, name[1], name[0] === "]");
        if (!next) break;
        pos = next;
      }
      if (!pos) return fail();
      markJump(ed);
      ed.cursor = pos;
      ed.wantOld = true;
      return span;
    }
    case "/":
    case "?": {
      span.numbered = true;
      const landed = search(ed, cmd.arg ?? "", name === "/", n, { mark: true });
      if (!landed) return null;
      // A match behind the last character: the cursor goes on that character first.
      fixCursor(ed);
      return { ...span, ...landed };
    }
    case "n":
    case "N":
      return again(ed, span, name === "N", n);
    case "*":
    case "#":
    case "g*":
    case "g#": {
      span.numbered = true;
      const landed = searchWord(ed, name.endsWith("*"), name.length === 1, n);
      return landed && { ...span, ...landed };
    }
    case "gn":
    case "gN":
      return ok(selectMatch(ed, n, name === "gn"));
    default:
      return fail();
  }
}

function right(ed: Ed, span: Span, count: number, wrap: boolean, operating: boolean): boolean {
  const past = isVisual(ed.mode);
  for (let n = count; n > 0; n--) {
    const { line, col } = ed.cursor;
    const size = len(lineAt(ed, line));
    if (past ? col >= size : col + 1 >= size) {
      if (wrap && line < lastLine(ed)) {
        if (operating && !span.inclusive && size > 0) span.inclusive = true;
        else {
          ed.cursor = { line: line + 1, col: 0 };
          ed.wantOld = true;
          span.inclusive = false;
        }
        continue;
      }
      if (!operating) return n !== count;
      if (size > 0) span.inclusive = true;
      return true;
    }
    ed.cursor = { line, col: col + 1 };
    ed.wantOld = true;
  }
  return true;
}

function leftBy(ed: Ed, span: Span, count: number, wrap: boolean, op: string | null): boolean {
  for (let n = count; n > 0; n--) {
    const { line, col } = ed.cursor;
    if (col > 0) {
      ed.cursor = { line, col: col - 1 };
      ed.wantOld = true;
    } else if (wrap && line > 0) {
      toCell(ed, line - 1, END);
      ed.wantOld = true;
      const size = len(lineAt(ed, line - 1));
      if ((op === "d" || op === "c") && size > 0) {
        // The end of the line before is deleted too, so the cursor has to stand behind its last character.
        ed.cursor = { line: line - 1, col: size };
        span.keepEnd = true;
      }
    } else return op !== null || n !== count;
  }
  return true;
}

function word(ed: Ed, span: Span, name: string, count: number, op: string | null): Span | null {
  const big = name === "W" || name === "E";
  const from = ed.cursor;
  let toEnd = name === "e" || name === "E";
  let stop = false;
  const ch = curChar(ed);
  // cw on a word goes to its end and not to the next word.
  if (!toEnd && op === "c" && ch !== "" && !isBlank(ch)) toEnd = stop = true;
  span.inclusive = toEnd;
  ed.wantOld = true;
  const done = toEnd ? wordEnd(ed, count, big, stop, false) : wordForward(ed, count, big, op !== null);
  if (before(from, ed.cursor)) backOnLine(ed, span);
  if (!done && op === null) {
    beep(ed);
    return null;
  }
  return span;
}

/** After a Ctrl-o the cursor goes back behind the last character, but not after a move to the start of the line. */
function notAtEnd(ed: Ed): void {
  if (ed.aside) ed.aside = { ...ed.aside, atEnd: null };
}

/** What an argument key stands for as a character. */
export function argChar(arg: string): string {
  if (arg.startsWith("<C-v>")) return argChar(arg.slice(5));
  if (arg === "<Tab>" || arg === "<C-i>") return "\t";
  if (arg === "<CR>") return "\r";
  if (arg === "<Esc>") return "\u001b";
  const ctrl = /^<C-(.)>$/u.exec(arg);
  return ctrl ? String.fromCharCode(ctrl[1].toUpperCase().charCodeAt(0) & 0x1f) : arg;
}

function findChar(ed: Ed, span: Span, what: NonNullable<Ed["find"]>, count: number, repeated: boolean): boolean {
  const c = chars(curLine(ed));
  const ch = argChar(what.ch);
  const step = what.forward ? 1 : -1;
  // A repeated t that already stands before its character goes on to the next one.
  let stop = !(repeated && count === 1 && what.till);
  let { col } = ed.cursor;
  for (let n = 0; n < count; n++) {
    for (;;) {
      col += step;
      if (col < 0 || col >= c.length) return false;
      if (c[col] === ch && stop) break;
      stop = true;
    }
  }
  ed.cursor = { line: ed.cursor.line, col: what.till ? col - step : col };
  span.inclusive = what.forward;
  ed.wantOld = true;
  return true;
}

function percent(ed: Ed, span: Span, count: number | null): Span | null {
  if (count !== null) {
    if (count > 100) {
      beep(ed);
      return null;
    }
    span.linewise = true;
    markJump(ed);
    toFirstText(ed, Math.max(0, Math.min(lastLine(ed), Math.floor((ed.lines.length * count + 99) / 100) - 1)));
    return span;
  }
  span.inclusive = true;
  span.numbered = true;
  const pos = findPair(ed, ed.cursor, null);
  if (!pos) {
    beep(ed);
    return null;
  }
  markJump(ed);
  ed.cursor = pos;
  ed.wantOld = true;
  return span;
}

/** The line that H, M or L goes to. Only an action follows a count for L out of the window, as in Vim. */
function screenLine(ed: Ed, name: string, count: number, acting: boolean): number {
  const last = Math.min(lastLine(ed), ed.top + ed.options.height - 1);
  if (name === "H") return Math.min(last, ed.top + count - 1);
  if (name === "L") return Math.max(acting ? 0 : ed.top, last - (count - 1));
  const shown = Math.min(ed.options.height, last - ed.top + 1);
  return ed.top + Math.floor((shown + 1) / 2) - 1;
}

function toMark(ed: Ed, span: Span, kind: string, name: string, operating: boolean): Span | null {
  const pos = markAt(ed, name);
  ed.wantOld = true;
  if (!pos || pos.line > lastLine(ed)) {
    beep(ed, pos ? "E19: Mark has invalid line number" : /^[a-zA-Z0-9'`"^.<>[\](){}]$/.test(name) ? "E20: Mark not set" : "E78: Unknown mark");
    if (operating && kind === "`") ed.markFailed = true;
    return null;
  }
  markJump(ed);
  if (kind === "'") {
    span.linewise = true;
    toFirstText(ed, pos.line);
  } else {
    span.numbered = true;
    const size = len(lineAt(ed, pos.line));
    ed.cursor = { line: pos.line, col: Math.max(0, Math.min(pos.col, isVisual(ed.mode) ? size : size - 1)) };
  }
  return span;
}

/** n and N. When the match with its offset is where the cursor stands already, Vim goes one further. */
function again(ed: Ed, span: Span, reverse: boolean, count: number): Span | null {
  span.numbered = true;
  const from = ed.cursor;
  const { forward } = ed.way;
  let landed = search(ed, null, forward, count, { reverse, mark: true });
  if (!landed) return null;
  if (!landed.wrapped && !landed.linewise && from.line === ed.cursor.line && from.col === ed.cursor.col) {
    settleJump(ed);
    landed = search(ed, null, forward, count + 1, { reverse, mark: true });
    if (!landed) return null;
  }
  return { ...span, linewise: landed.linewise, inclusive: landed.inclusive };
}

function object(ed: Ed, span: Span, name: string, count: number): boolean {
  const around = name[0] === "a";
  const what = name[1];
  ed.wantOld = true;
  let done: boolean;
  switch (what) {
    case "w":
    case "W":
      done = wordObject(ed, span, count, around, what === "W");
      break;
    case "s":
      done = sentenceObject(ed, span, count, around);
      break;
    case "p":
      done = paragraphObject(ed, span, count, around);
      break;
    case "t":
      done = tagObject(ed, span, count, around);
      break;
    case "(":
    case "{":
    case "[":
    case "<":
      done = bracketObject(ed, span, count, around, what, { "(": ")", "{": "}", "[": "]", "<": ">" }[what]);
      break;
    default:
      done = quoteObject(ed, span, count, around, what);
  }
  const size = len(curLine(ed));
  // Vim takes the cursor back from behind the line here, except in Visual mode.
  if (!isVisual(ed.mode) && done && ed.cursor.col > size) ed.cursor = { line: ed.cursor.line, col: size };
  return done;
}

/** The first and last cell of the character at a place. */
export const cellsOf = (ed: Ed, pos: Pos): { start: number; end: number } => cellsAt(lineAt(ed, pos.line), pos.col);
export const charOf = (ed: Ed, pos: Pos): string => charAt(lineAt(ed, pos.line), pos.col);
