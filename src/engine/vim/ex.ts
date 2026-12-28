/** The ":" line: which command it is, on which lines, and what it does. */
import { remove, join, shift, yank } from "./edits";
import type { Region } from "./block";
import { copyLines, everyLine, listMarks, listRegisters, moveLines, sortLines } from "./exlines";
import { parseKeys } from "./keys";
import { put } from "./put";
import { canWrite, readRegister } from "./registers";
import { readAddress, readRange, type Range } from "./range";
import { beep, fixCursor, lastLine, markJump, refuse, setMark, toFirstText, wanted, type Ed } from "./state";
import { NO_PATTERN } from "./search";
import { substitute, type Tally } from "./substitute";
import { undoSteps } from "./undo";

/** Every command the box knows: its shortest form, the whole word, and the name its event gets. */
const KNOWN: readonly (readonly [short: string, long: string, name: string])[] = [
  ["s", "substitute", ":s"], ["g", "global", ":g"], ["v", "vglobal", ":v"], ["norm", "normal", ":norm"], ["m", "move", ":m"], ["t", "t", ":t"], ["co", "copy", ":t"],
  ["d", "delete", ":d"], ["y", "yank", ":y"], ["pu", "put", ":pu"], ["j", "join", ":j"], ["sor", "sort", ":sort"], ["w", "write", ":w"], ["q", "quit", ":q"],
  ["wq", "wq", ":wq"], ["x", "xit", ":x"], ["exi", "exit", ":x"], ["up", "update", ":w"], ["noh", "nohlsearch", ":noh"], ["reg", "registers", ":reg"], ["di", "display", ":reg"],
  ["marks", "marks", ":marks"], ["se", "set", ":set"], ["u", "undo", ":u"], ["red", "redo", ":red"], ["k", "k", ":k"], ["ma", "mark", ":k"], ["p", "print", ":p"], ["P", "Print", ":p"],
  ["qa", "qall", ":q"], ["wa", "wall", ":w"], ["wqa", "wqall", ":wq"], ["xa", "xall", ":x"],
];

/** Commands of real Vim that the box refuses, so that a typing mistake can be told from them. */
const REAL =
  "a|append abbreviate ar|args argdo as|ascii au|autocmd b|buffer bn|bnext bN|bNext bp|bprevious bf|bfirst bl|blast bd|bdelete bw|bwipeout ba|ball bufdo ls files buffers c|change cd cdo cfdo ce|center cl|clist cla|clast " +
  "clo|close cn|cnext cN|cNext cp|cprevious cq|cquit cr|crewind cc ccl|cclose cope|copen changes colo|colorscheme com|command delm|delmarks diffs|diffsplit diffthis dig|digraphs e|edit ea|earlier ec|echo ene|enew exe|execute " +
  "f|file fin|find fo|fold fu|function go|goto gr|grep h|help helpg|helpgrep his|history i|insert if imap ino|inoremap iu|iunmap ju|jumps l|list lat|later le|left let lgr|lgrep lv|lvimgrep mak|make map mapc|mapclear mks|mksession " +
  "n|next new nm|nmap nn|nnoremap no|noremap nu|number on|only o|open pw|pwd r|read rec|recover res|resize ret|retab ri|right ru|runtime sav|saveas sb|sbuffer sil|silent so|source sp|split spe|spell st|stop startinsert " +
  "sus|suspend sy|syntax tab tabe|tabedit tabnew tabn|tabnext tabN|tabNext tabp|tabprevious tabc|tabclose tabo|tabonly ta|tag tags ter|terminal undoj|undojoin undol|undolist unm|unmap verb|verbose ve|version vert|vertical vim|vimgrep " +
  "vi|visual view vm|vmap vn|vnoremap vne|vnew vs|vsplit wn|wnext windo winc|wincmd z";
const REAL_NAMES = REAL.split(" ").map((entry) => entry.split("|"));

/** The full table of what a typed word may stand for. */
function lookUp(word: string): { name: string; known: boolean } | null {
  for (const [short, long, name] of KNOWN) if (word.startsWith(short) && long.startsWith(word)) return { name, known: true };
  for (const [short, long = short] of REAL_NAMES) if (word.startsWith(short) && long.startsWith(word)) return { name: `:${word}`, known: false };
  return null;
}

/** Splits off a command after "|", and a remark after '"'. */
function cutBar(text: string, remarks: boolean): { text: string; next: string | null } {
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\\" && text[i + 1] === "|") i += 1;
    else if (text[i] === "|") return { text: text.slice(0, i), next: text.slice(i + 1) };
    else if (text[i] === '"' && remarks) return { text: text.slice(0, i), next: null };
  }
  return { text, next: null };
}

/** Runs a whole ":" line and gives the name of its first command. */
export function runLine(ed: Ed, line: string, tally: Tally | null = null): string {
  let first = "";
  let rest: string | null = line;
  // A ":" line leaves the wanted column alone, but for the commands that go somewhere.
  wanted(ed);
  while (rest !== null) {
    const before = ed.run.failed;
    ed.run.failed = false;
    const done: { name: string; next: string | null } = runOne(ed, rest, tally);
    if (first === "") first = done.name;
    // Nothing to undo or to join is only a beep: what stands behind the "|" still runs.
    const beeped = [":u", ":red", ":j"].includes(done.name) && !/^E\d/.test(ed.message);
    if (ed.run.failed && !beeped) break;
    ed.run.failed ||= before;
    rest = done.next;
  }
  return first;
}

function runOne(ed: Ed, line: string, tally: Tally | null): { name: string; next: string | null } {
  const text = line.replace(/^[\s:]+/, "");
  const end = (name: string, next: string | null = null) => ({ name, next });
  // Only the range of the selection, with nothing to do for it: the cursor stays.
  if (text === "" || text[0] === '"' || text === "'<,'>") return end(":");
  const { cursor } = ed;
  const range = readRange(ed, text);
  if (typeof range === "string") {
    beep(ed, range);
    return end(":");
  }
  if (!/;/.test(text.slice(0, text.length - range.rest.length))) ed.cursor = cursor;
  // A range can be typed behind the one of a selection. Vim then skips "." "$" and "%", and :s does not know itself any more.
  const rest = range.given > 0 ? range.rest.replace(/^[.$%]+/, "") : range.rest;
  if (rest !== range.rest && /^s\b/.test(rest)) {
    beep(ed, NO_PATTERN);
    return end(":s");
  }
  if (rest === "" || rest[0] === '"' || rest[0] === "|") {
    if (range.given > 0) {
      if (range.from > range.to) return backwards(ed, ":");
      toFirstText(ed, Math.max(0, Math.min(lastLine(ed), range.to - 1)));
    }
    return end(":", rest[0] === "|" ? rest.slice(1) : null);
  }

  let word: string;
  let name: string;
  if (/^[&<>!=@*~#]/.test(rest)) {
    word = rest[0];
    if (word !== "&" && word !== "<" && word !== ">") {
      refuse(ed);
      return end(`:${word}`);
    }
    name = `:${word}`;
  } else {
    // "s" takes flags right behind it, and "k" its letter.
    const letters = /^[a-zA-Z]+/.exec(rest)?.[0] ?? "";
    word = /^k[a-zA-Z]?$/.test(letters) && letters !== "ke" ? "k" : /^s[cgriIp]*$/.test(letters) && !/^(?:sp|sil)/.test(letters) ? "s" : /^d[elete]*[lp]$/.test(letters) && letters !== "del" ? letters.slice(0, -1) : letters;
    const found = lookUp(word);
    if (!found) {
      beep(ed, `E492: Not an editor command: ${text}`);
      return end(":");
    }
    name = found.name;
    if (!found.known) {
      refuse(ed);
      return end(name);
    }
  }
  let args = rest.slice(word.length);
  let next: string | null = null;
  // Behind these a "|" can be part of a pattern or of the keys.
  if (![":g", ":v", ":norm", ":s", ":&"].includes(name)) ({ text: args, next } = cutBar(args, name !== ":reg" && name !== ":sort"));
  if (range.from > range.to) return backwards(ed, name);
  // One line is sorted before Vim reads any further.
  if (name === ":sort" && (range.given > 0 ? range.from === range.to : lastLine(ed) === 0)) next = null;
  if (range.given > 0 && range.to === 0 && name !== ":pu") {
    // Line 0 is taken as the first one, except where it means "above it".
    range.to = 1;
  }
  const bang = args[0] === "!" && ![":s", ":&", ":>", ":<"].includes(name);
  if (bang) args = args.slice(1);
  if (bang && name === ":g") name = ":v";
  if (name === ":s" || name === ":&") return end(name, substitute(ed, word === "&" ? "&" : "s", args.trimStart(), Math.max(0, range.from - 1), range.to - 1, tally));
  doCommand(ed, name, { ...range, from: Math.max(name === ":pu" ? 0 : 1, range.from) }, args, bang, word);
  return end(name, next);
}

function backwards(ed: Ed, name: string): { name: string; next: null } {
  beep(ed, "E493: Backwards range given");
  return { name, next: null };
}

const trailing = (ed: Ed, text: string): false => beep(ed, `E488: Trailing characters: ${text}`);

/** Reads "[x] [count]" behind :d, :y and the like, and changes the range by the count. */
function registerAndCount(ed: Ed, range: Range, text: string, withRegister: boolean): string | null | false {
  let rest = text.trim();
  let register: string | null = null;
  if (withRegister && rest !== "" && !/^\d/.test(rest)) {
    if (!canWrite(rest[0])) return trailing(ed, rest);
    register = rest[0];
    rest = rest.slice(1).trimStart();
  }
  const digits = /^\d+/.exec(rest)?.[0];
  if (digits) {
    if (Number(digits) === 0) return beep(ed, "E939: Positive count required");
    range.from = range.to;
    range.to = Math.min(lastLine(ed) + 1, range.to + Number(digits) - 1);
    range.given += 1;
    rest = rest.slice(digits.length).trimStart();
  }
  if (rest !== "" && rest[0] !== '"') return trailing(ed, rest);
  return register;
}

function regionOf(range: Range, op: string, register: string | null): Region {
  const start = { line: range.from - 1, col: 0 };
  return {
    start, end: { line: range.to - 1, col: 0 }, lines: range.to - range.from + 1, linewise: true, inclusive: false, block: false, startCell: 0, endCell: 0, toEnd: false, visual: false, empty: false, op, register, numbered: false, forced: false,
  };
}

function doCommand(ed: Ed, name: string, range: Range, args: string, bang: boolean, word: string): boolean {
  switch (name) {
    case ":g":
    case ":v":
      return everyLine(ed, range, args, name === ":v", (line, sum) => void runLine(ed, line, sum));
    case ":norm":
      return pressKeys(ed, range, args);
    case ":d":
    case ":y": {
      const register = registerAndCount(ed, range, args, true);
      if (register === false) return false;
      const region = regionOf(range, name === ":d" ? "d" : "y", register);
      if (name === ":y") return yank(ed, region);
      markJump(ed);
      toFirstText(ed, range.from - 1);
      const n = ed.lines.length;
      const done = remove(ed, region);
      if (done && ed.lines.length === 1 && ed.lines[0] === "" && n > 0) ed.message = "--No lines in buffer--";
      return done;
    }
    case ":>":
    case ":<": {
      const more = /^[<>]*/.exec(args)?.[0].length ?? 0;
      if (registerAndCount(ed, range, args.slice(more), false) === false) return false;
      markJump(ed);
      toFirstText(ed, range.from - 1);
      shift(ed, regionOf(range, word, null), more + 1, false);
      return true;
    }
    case ":pu": {
      const rest = args.trim();
      const register = rest === "" ? null : rest[0];
      if (rest.length > 1) return trailing(ed, rest.slice(1));
      if (register === "=") return refuse(ed);
      const above = bang || range.to === 0;
      ed.cursor = { line: Math.max(0, range.to - 1), col: ed.cursor.col };
      fixCursor(ed);
      return put(ed, readRegister(ed, register), register ?? '"', { after: !above, count: 1, asLines: true, onLast: true });
    }
    case ":j": {
      if (registerAndCount(ed, range, args, false) === false) return false;
      ed.cursor = { line: range.from - 1, col: ed.cursor.col };
      if (range.from === range.to) {
        if (range.given >= 2 || range.to === ed.lines.length) {
          fixCursor(ed);
          return range.given >= 2 || beep(ed);
        }
        range.to += 1;
      }
      join(ed, range.to - range.from + 1, !bang);
      toFirstText(ed);
      return true;
    }
    case ":m":
    case ":t": {
      const to = readAddress(ed, args);
      if (typeof to === "string") return beep(ed, to);
      if (to.line === null || to.line < 0 || to.line > ed.lines.length) return beep(ed, "E16: Invalid range");
      return name === ":m" ? moveLines(ed, range.from - 1, range.to - 1, to.line) : copyLines(ed, range.from - 1, range.to - 1, to.line);
    }
    case ":sort":
      return sortLines(ed, range.given > 0 ? range.from - 1 : 0, range.given > 0 ? range.to - 1 : lastLine(ed), args, bang);
    case ":w":
    case ":wq":
    case ":x":
    case ":q":
      return leave(ed, name, range, args.trim(), bang);
    case ":noh":
      ed.searchShown = null;
      return true;
    case ":reg":
      ed.output = listRegisters(ed, args.trim());
      return true;
    case ":marks":
      ed.output = listMarks(ed, args.trim());
      return true;
    case ":set":
      return setOptions(ed, args);
    case ":u":
    case ":red":
      if (args.trim() !== "" || range.given > 0) return refuse(ed);
      return undoFromLine(ed, name === ":u");
    case ":k": {
      const letter = args.trim();
      if (!/^[a-z'`[\]<>]$/.test(letter)) return letter === "" ? beep(ed, "E471: Argument required") : trailing(ed, letter);
      setMark(ed, letter === "'" ? "`" : letter, { line: range.to - 1, col: 0 });
      return true;
    }
    default: {
      if (registerAndCount(ed, range, args, false) === false) return false;
      ed.output = [...ed.output, ...ed.lines.slice(range.from - 1, range.to)];
      toFirstText(ed, range.to - 1);
      return true;
    }
  }
}

/** :u and :red say nothing about the wanted column, unless they go to the first letter of a line. */
function undoFromLine(ed: Ed, back: boolean): boolean {
  undoSteps(ed, 1, back);
  return true;
}

function pressKeys(ed: Ed, range: Range, args: string): boolean {
  // The keys were typed as text, so <Esc> and the like in them are only characters.
  const text = args.trimStart();
  if (text === "") return beep(ed, "E471: Argument required");
  const keys = [...text].flatMap((ch) => (ch === "<" ? ["<"] : parseKeys(ch)));
  if (range.given === 0) {
    ed.run.play(ed, keys);
  } else {
    for (let line = range.from - 1; line < range.to; line++) {
      ed.cursor = { line: Math.min(line, lastLine(ed)), col: 0 };
      ed.run.play(ed, keys);
    }
  }
  wanted(ed);
  return true;
}

function leave(ed: Ed, name: string, range: Range, args: string, bang: boolean): boolean {
  if (args !== "" && args[0] !== '"') return name === ":q" ? trailing(ed, args) : refuse(ed);
  if (name !== ":q" && range.given > 0 && !bang) return beep(ed, "E140: Use ! to write partial buffer");
  const changed = ed.disk !== ed.lines && (ed.disk.length !== ed.lines.length || ed.disk.some((l, i) => l !== ed.lines[i]));
  if (name === ":q") {
    if (changed && !bang) return beep(ed, "E37: No write since last change (add ! to override)");
    ed.quit = changed ? "unsaved" : "saved";
    return true;
  }
  ed.disk = ed.lines;
  const size = ed.lines.reduce((n, l) => n + l.length + 1, 0);
  ed.message = `${ed.lines.length}L, ${size}B written`;
  if (name !== ":w") ed.quit = "saved";
  return true;
}

const SWITCHES: Readonly<Record<string, "ignorecase" | "smartcase" | "hlsearch" | "autoindent">> = {
  ic: "ignorecase", ignorecase: "ignorecase", scs: "smartcase", smartcase: "smartcase", hls: "hlsearch", hlsearch: "hlsearch", ai: "autoindent", autoindent: "autoindent",
};

function setOptions(ed: Ed, args: string): boolean {
  for (const word of args.trim().split(/\s+/)) {
    if (word === "") return refuse(ed);
    const wide = /^(?:sw|shiftwidth)=(\d+)$/.exec(word);
    if (wide) {
      ed.options = { ...ed.options, shiftwidth: Number(wide[1]) || 8 };
      continue;
    }
    const [, no, name, mark] = /^(no|inv)?([a-z]+)([!?]?)$/.exec(word) ?? [];
    const option = SWITCHES[name] ?? SWITCHES[word.replace(/[!?]$/, "")];
    if (!option) return refuse(ed);
    const now = ed.options[option];
    if (mark === "?") ed.message = `${now ? "  " : "no"}${option}`;
    else ed.options = { ...ed.options, [option]: mark === "!" || no === "inv" ? !now : no !== "no" };
    if (option === "hlsearch" && ed.options.hlsearch) ed.searchShown = ed.patterns[ed.patterns.last];
  }
  return true;
}
