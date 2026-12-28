/** ":" commands that take many lines: :g :v :m :t :sort, and the lists of :reg and :marks. */
import { changeCase } from "./text";
import { matchLine } from "./pattern";
import type { Range } from "./range";
import { compileFor, splitPattern, pickPattern, NO_PATTERN } from "./search";
import {
  addLines, beep, dropLines, fixCursor, lastLine, markJump, noteChange, refuse, setMark, shiftMarks, swapLines, toFirstText, wanted, type Ed,
} from "./state";
import { sayLines } from "./put";
import type { Tally } from "./substitute";
import { forgetU, save } from "./undo";

/** :g and :v. The lines are found first, then the command runs on each that is still there. */
export function everyLine(ed: Ed, range: Range, args: string, without: boolean, run: (line: string, tally: Tally) => void): boolean {
  const text = args.trimStart();
  const delimiter = text[0] ?? "";
  if (delimiter === "") return beep(ed, "E148: Regular expression missing from :global");
  if (/[a-zA-Z\\"|]/.test(delimiter)) return beep(ed, "E146: Regular expressions can't be delimited by letters");
  const nested = ed.run.global;
  if (nested && range.given > 0) return beep(ed, "E147: Cannot do :global recursive with a range");
  const split = splitPattern(text.slice(1), delimiter);
  const known = split.pattern === "" ? pickPattern(ed, "", "search") : pickPattern(ed, split.pattern, "sub");
  if (known === null) return beep(ed, NO_PATTERN);
  const pattern = compileFor(ed, known);
  if (typeof pattern === "string") return beep(ed, pattern);
  const command = (split.rest ?? "").trim() === "" ? "p" : (split.rest as string);
  const fits = (line: number) => {
    const found = matchLine(ed.lines, line, 0, pattern);
    return (found !== null) !== without;
  };
  const tally: Tally = { times: 0, lines: 0, toText: false };
  if (nested) {
    if (fits(ed.cursor.line)) run(command, tally);
    return true;
  }

  const first = range.given > 0 ? range.from - 1 : 0;
  const last = range.given > 0 ? range.to - 1 : lastLine(ed);
  const found: number[] = [];
  for (let line = first; line <= last; line++) if (fits(line)) found.push(line);
  if (found.length === 0) {
    ed.message = without ? `Pattern found in every line: ${known}` : `Pattern not found: ${known}`;
    return true;
  }
  markJump(ed);
  wanted(ed);
  const before = ed.lines.length;
  ed.run.global = true;
  // `shiftMarks` moves these along when lines come and go, and takes out those that are deleted.
  ed.run.followed = found;
  while (ed.run.followed.length > 0) {
    ed.cursor = { line: ed.run.followed.shift() as number, col: 0 };
    run(command, tally);
    if (ed.run.failed) break;
  }
  ed.run.followed = [];
  ed.run.global = false;
  if (tally.toText) toFirstText(ed);
  else fixCursor(ed);
  if (tally.times > 2) ed.message = `${tally.times} substitutions on ${tally.lines} line${tally.lines === 1 ? "" : "s"}`;
  else if (!ed.run.failed) sayLines(ed, ed.lines.length - before);
  return true;
}

/** :m. `to` is the line above the new place, counted from 1 (0 for the top). */
export function moveLines(ed: Ed, first: number, last: number, to: number): boolean {
  if (to >= first + 1 && to < last + 1) return beep(ed, "E134: Cannot move a range of lines into itself");
  const n = last - first + 1;
  if (to === first || to === last + 1) {
    toFirstText(ed, to >= first + 1 ? to - 1 : to + n - 1);
    forgetU(ed);
    return true;
  }
  const moved = ed.lines.slice(first, last + 1);
  save(ed, to, 0);
  addLines(ed, to, moved);
  const from = to <= first ? first + n : first;
  const at = to <= first ? to : to - n;
  save(ed, from, n);
  dropLines(ed, from, n);
  // :g does not come to a line any more that has moved.
  ed.run.followed = ed.run.followed.filter((line) => line < first || line > last);
  // Marks on the moved lines wait behind the text until those on the lines between have made room. Vim takes the lines
  // right behind it, so a place that was left there when the last lines were deleted comes along.
  const away = ed.lines.length + n - last - 1;
  shiftMarks(ed, first, last, away, 0);
  if (to > first) shiftMarks(ed, last + 1, to - 1, -n, 0);
  else shiftMarks(ed, to, first - 1, n, 0);
  shiftMarks(ed, first + away, last + away, at - first - away, 0);
  // The first line that is another one now, even when the lines went down from there.
  noteChange(ed, Math.min(first, to), 0);
  setMark(ed, "[", { line: at, col: 0 });
  setMark(ed, "]", { line: at + n - 1, col: 0 });
  if (n > 2) ed.message = `${n} lines moved`;
  forgetU(ed);
  toFirstText(ed, at + n - 1);
  return true;
}

/** :t and :co. */
export function copyLines(ed: Ed, first: number, last: number, to: number): boolean {
  const lines = ed.lines.slice(first, last + 1);
  save(ed, to, 0);
  addLines(ed, to, lines);
  shiftMarks(ed, to, Infinity, lines.length, 0);
  noteChange(ed, to, 0);
  setMark(ed, "[", { line: to, col: 0 });
  setMark(ed, "]", { line: to + lines.length - 1, col: 0 });
  sayLines(ed, lines.length);
  forgetU(ed);
  toFirstText(ed, to + lines.length - 1);
  return true;
}

/** :sort with n, i, u, r, a pattern, and ! to turn it round. */
export function sortLines(ed: Ed, first: number, last: number, args: string, reverse: boolean): boolean {
  const n = last - first + 1;
  if (n <= 1) return true;
  // Vim begins an undo step before it reads what to sort by.
  const fail = (message: string): boolean => {
    save(ed, first, n);
    return beep(ed, message);
  };
  let rest = args.trim();
  let byNumber = false;
  let anyCase = false;
  let unique = false;
  let onMatch = false;
  let source: string | null = null;
  while (rest !== "" && rest[0] !== '"') {
    const flag = rest[0];
    if (flag === "n") byNumber = true;
    else if (flag === "i") anyCase = true;
    else if (flag === "u") unique = true;
    else if (flag === "r") onMatch = true;
    else if ("xfbol".includes(flag)) return refuse(ed);
    else if (/[a-zA-Z]/.test(flag)) return fail(`E475: Invalid argument: ${rest}`);
    else if (flag !== " ") {
      const split = splitPattern(rest.slice(1), flag);
      if (split.rest === null) return fail(`E654: Missing delimiter after search pattern: ${rest.slice(1)}`);
      source = pickPattern(ed, split.pattern, "search");
      if (source === null) return fail(NO_PATTERN);
      rest = split.rest;
      continue;
    }
    rest = rest.slice(1);
  }
  const pattern = source === null ? null : compileFor(ed, source);
  if (typeof pattern === "string") return fail(pattern);
  const old = ed.lines.slice(first, last + 1);
  const keyed = old.map((line, i) => {
    let part = line;
    const found = pattern && matchLine(ed.lines, first + i, 0, pattern);
    if (found) {
      const c = [...line];
      part = onMatch ? c.slice(found.col, found.endCol).join("") : c.slice(found.endCol).join("");
    } else if (pattern) part = "";
    // A line without a number comes before all that have one. A "-" at the end counts as 0.
    const digits = byNumber ? /-?\d+/.exec(part) ?? (part.endsWith("-") ? ["0"] : null) : null;
    return { line, i, text: anyCase ? changeCase(part, "gu") : part, number: digits ? Number(digits[0]) : -Infinity };
  });
  const compare = (a: (typeof keyed)[0], b: (typeof keyed)[0]) => (byNumber ? (a.number === b.number ? 0 : a.number < b.number ? -1 : 1) : a.text < b.text ? -1 : a.text > b.text ? 1 : 0);
  keyed.sort((a, b) => compare(a, b) || a.i - b.i);
  // Turned round as a whole, so lines that count as equal change places too.
  if (reverse) keyed.reverse();
  // Only lines that are the same from end to end are dropped, whatever they were sorted by.
  const same = (a: string, b: string) => (anyCase ? changeCase(a, "gu") === changeCase(b, "gu") : a === b);
  const kept = unique ? keyed.filter((entry, i) => i === 0 || !same(keyed[i - 1].line, entry.line)) : keyed;
  const lines = kept.map((entry) => entry.line);
  const gone = n - lines.length;
  // A step to undo even when all is in order already.
  save(ed, first, n);
  // Vim puts all lines in anew, so :g does not know them any more.
  ed.run.followed = ed.run.followed.filter((line) => line < first || line > last);
  if (gone > 0 || lines.some((line, i) => line !== old[i])) {
    swapLines(ed, first, n, lines);
    if (gone > 0) shiftMarks(ed, last - gone + 1, last, null, -gone);
    noteChange(ed, first, 0);
  }
  sayLines(ed, -gone);
  toFirstText(ed, first);
  return true;
}

const shown = (text: string): string => [...text].map((ch) => (ch === "\n" ? "^J" : ch < " " ? `^${String.fromCharCode(ch.charCodeAt(0) + 64)}` : ch)).join("");

/** What :reg shows, in Vim's order. */
export function listRegisters(ed: Ed, names: string): string[] {
  const out = ["Type Name Content"];
  for (const name of ['"', ..."0123456789-abcdefghijklmnopqrstuvwxyz+/:.".split("")]) {
    const slot = ed.registers[name];
    if (!slot || (slot.text === "" && slot.kind === "char") || (names !== "" && !names.includes(name))) continue;
    out.push(`  ${slot.kind[0]}  "${name}   ${shown(slot.text + (slot.kind === "line" ? "\n" : ""))}`);
  }
  return out;
}

export function listMarks(ed: Ed, names: string): string[] {
  const out = ["mark line  col file/text"];
  const rows = Object.entries(ed.marks).map(([name, pos]) => [name === "`" ? "'" : name, pos] as const);
  const order = "'abcdefghijklmnopqrstuvwxyz[]^.<>";
  rows.sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
  for (const [name, pos] of rows) {
    if (names !== "" && !names.includes(name)) continue;
    const col = pos.col === Infinity ? 2147483647 : pos.col;
    out.push(` ${name} ${String(pos.line + 1).padStart(6)} ${String(col).padStart(4)} ${(ed.lines[pos.line] ?? "").trimStart()}`);
  }
  return out;
}
