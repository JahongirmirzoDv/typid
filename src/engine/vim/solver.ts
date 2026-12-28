/**
 * Finds short ways (docs/VIM.md, "Files"): the keys from one place in a text to another, and the one change that turns
 * a text into another. Both use only commands of the skills in `allowed`, and play every answer in the practice Vim
 * before they give it, so an answer always lands.
 *
 * A digit costs two keys: a number has to be counted first, so it must earn its place. Among ways of the same length
 * the one that an ordinary person would find wins.
 */
import { createVim, press } from "./index";
import { parseMarked } from "./marked";
import { move } from "./motions";
import { allMet, countDigits, needsOf } from "./needs";
import { newEd, newRun, type Ed } from "./state";
import { chars, charClass, colAtCell, cursorCell, indentLen, len, samePos, unitOf } from "./text";
import { DEFAULT_OPTIONS, type Pos, type VimKey, type VimState } from "./types";

/** What one key costs. What a way costs beyond its keys says how unusual it is, and never adds up to a key. */
const KEY = 1000;
/** Nobody counts more words or letters than this at a glance. Lines have numbers beside them. */
const COUNTED = 9;
/** Characters of a pattern. A longer one is typed only when nothing shorter tells the place apart. */
const PATTERN = 24;
/** The same for a pattern from which another move goes on. */
const ON_THE_WAY = 4;
/** More than there are places in any text: a cost and a place make one number. */
const PLACES = 2 ** 20;

/** How unusual a move is. `f` stands between the words and the search. */
const ODD: Readonly<Record<string, number>> = {
  j: 10, k: 10, h: 14, l: 14, w: 10, b: 10, e: 10, "0": 10, $: 10, "^": 12, W: 14, B: 14, E: 14, gg: 12, G: 12, "{": 14, "}": 14, ge: 40,
  f: 25, F: 30, t: 30, T: 40, "%": 25, "*": 30, "#": 30, H: 30, M: 30, L: 30, "<C-d>": 25, "<C-u>": 25, "/": 50, "?": 55,
};
const COUNT_ODD = 25;

/** Moves whose landing depends on nothing but the place they start from. */
const PLAIN_MOVES = ["w", "b", "e", "0", "^", "$", "W", "B", "E", "ge", "{", "}", "%"] as const;
const COUNTED_MOVES: ReadonlySet<string> = new Set(["w", "b", "e", "W", "B", "E", "{", "}"]);

const nothing = () => {};

/** The keys that every keyboard types without a second thought. */
const isPlainChar = (ch: string): boolean => ch.length === 1 && ch >= " " && ch <= "~";
/** Characters that stand for something else in a pattern, so they need a "\" in front. */
const isSpecial = (ch: string, forward: boolean): boolean => ".*[~\\^$".includes(ch) || ch === (forward ? "/" : "?");

function search(pattern: string, forward: boolean): VimKey[] {
  const keys: VimKey[] = [forward ? "/" : "?"];
  for (const ch of pattern) {
    if (isSpecial(ch, forward)) keys.push("\\");
    keys.push(ch);
  }
  keys.push("<CR>");
  return keys;
}

/**
 * The cheapest ways from one place to all others, found by going out from it (Dijkstra). A place is a line and the
 * column that j and k would keep, because the next j depends on it.
 */
class Ways {
  private readonly rows: ArrayLike<string>[];
  private readonly plain: boolean[];
  private readonly first: number[];
  /** Places in a line: one for each cell, one for the empty line, and the last for "to the end of every line". */
  private readonly wide: number;
  private readonly cost: Float64Array;
  private readonly before: Int32Array;
  private readonly keys: (readonly VimKey[] | undefined)[];
  private readonly closed: Uint8Array;
  private readonly heap: number[] = [];
  private readonly ed: Ed;
  /** For each plain move: where it leads, by line and column. -1: it fails. -2: nobody has asked yet. */
  private readonly tables = new Map<string, Int32Array>();
  private readonly plainMoves: readonly string[];
  private words: Map<string, number[]> | null = null;
  private readonly seen = new Uint8Array(128);
  private readonly can: Readonly<Record<string, boolean>>;
  /** The cheapest way to the goal so far: nothing dearer is worth following. */
  private best = Infinity;
  /** The place that is being left, and what it cost to get there. */
  private at = 0;
  private spent = 0;

  private readonly lines: readonly string[];
  private readonly from: Pos;
  private readonly to: Pos | null;

  /** With a goal it stops there, without one it goes everywhere. */
  constructor(lines: readonly string[], from: Pos, allowed: ReadonlySet<string>, to: Pos | null, limit: number) {
    this.lines = lines;
    this.from = from;
    this.to = to;
    this.rows = lines.map(chars);
    this.plain = lines.map((l) => /^[\x20-\x7e]*$/.test(l));
    this.first = lines.map((l) => (indentLen(l) === l.length ? Math.max(0, len(l) - 1) : indentLen(l)));
    this.wide = 2 + Math.max(...lines.map((l, i) => (this.plain[i] ? l.length : cursorCell(l, len(l)))));
    const size = this.wide * lines.length;
    this.cost = new Float64Array(size).fill(Infinity);
    this.before = new Int32Array(size).fill(-1);
    this.keys = new Array(size);
    this.closed = new Uint8Array(size);
    this.ed = { ...newEd(lines, from, {}), run: newRun(nothing, nothing) } as Ed;
    this.can = {
      step: allowed.has("hjkl"), count: allowed.has("count-move"), ends: allowed.has("file-ends"), line: allowed.has("go-to-line"), page: allowed.has("half-page"),
      find: allowed.has("find"), till: allowed.has("till"), back: allowed.has("find-back"), again: allowed.has("find-repeat"), star: allowed.has("star"),
      search: allowed.has("search"), searchBack: allowed.has("search-back"), patterns: allowed.has("search-patterns"),
      // What the window shows depends on how somebody came here, so these count only when it shows the whole text.
      screen: allowed.has("screen-lines") && lines.length <= DEFAULT_OPTIONS.height,
    };
    this.plainMoves = PLAIN_MOVES.filter((name) => allMet(needsOf({ name }), allowed));
    const start = this.place(from.line, from.col);
    this.cost[start] = 0;
    this.goOut(start, limit);
  }

  /** The cheapest cost of standing there, whatever column j would keep. */
  costOf(pos: Pos): number {
    return this.cost[this.cheapest(pos)] ?? Infinity;
  }

  keysTo(pos: Pos): VimKey[] | null {
    let at = this.cheapest(pos);
    if (at < 0) return null;
    const parts: (readonly VimKey[])[] = [];
    for (let by = this.keys[at]; by; by = this.keys[at]) {
      parts.push(by);
      at = this.before[at];
    }
    return parts.reverse().flat();
  }

  private cheapest(pos: Pos): number {
    const at = this.place(pos.line, pos.col);
    let best = this.cost[at] < Infinity ? at : -1;
    // On the last character of a line, or a wide one, j may keep another column than the one it stands on.
    const from = pos.line * this.wide;
    if (!this.plain[pos.line] || pos.col >= this.rows[pos.line].length - 1) {
      for (let k = 0; k < this.wide; k++) if (this.cost[from + k] < (best < 0 ? Infinity : this.cost[best]) && this.colOf(pos.line, k) === pos.col) best = from + k;
    }
    return best;
  }

  private place(line: number, col: number): number {
    return line * this.wide + (this.plain[line] ? col : cursorCell(this.lines[line], col));
  }

  private colOf(line: number, cell: number): number {
    const last = Math.max(0, this.rows[line].length - 1);
    if (cell === this.wide - 1) return last;
    return Math.min(last, this.plain[line] ? cell : colAtCell(this.lines[line], cell));
  }

  private goOut(start: number, limit: number): void {
    const { heap, to } = this;
    this.leaveFrom(start);
    if (to) this.searchGoal(to);
    // A text to look for is typed once, from where the way begins: patterns of a size wait until nothing cheaper is left.
    let size = 1;
    for (let tried = 1; tried < limit; ) {
      const next = heap.length > 0 ? Math.floor(heap[0] / PLACES) : Infinity;
      if (next >= this.best) return;
      if (size <= ON_THE_WAY && next >= (size + 2) * KEY) {
        this.at = start;
        this.spent = 0;
        if (!to || (size + 3) * KEY < this.best) this.searchAll(size);
        size++;
        continue;
      }
      if (heap.length === 0) return;
      const at = this.pop();
      if (this.closed[at]) continue;
      tried++;
      this.leaveFrom(at);
    }
  }

  private leaveFrom(at: number): void {
    this.closed[at] = 1;
    this.at = at;
    this.spent = this.cost[at];
    const line = Math.floor(at / this.wide);
    const cell = at % this.wide;
    this.leave(line, this.colOf(line, cell), cell);
  }

  /** Whether a command of so many keys can still lead to the goal more cheaply: by itself on its line, or with one more key. */
  private pays(keys: number, line = -1): boolean {
    return this.spent + (keys + (line < 0 || line === this.to?.line ? 0 : 1)) * KEY < this.best;
  }

  /** Everything that one command can do from a place. */
  private leave(line: number, col: number, cell: number): void {
    const { can, rows } = this;
    const last = rows.length - 1;
    const size = rows[line].length;
    if (can.step) {
      if (col > 0) this.go(line, col - 1, "h");
      if (col + 1 < size) this.go(line, col + 1, "l");
      if (line < last) this.reach((line + 1) * this.wide + cell, KEY + ODD.j, () => ["j"]);
      if (line > 0) this.reach((line - 1) * this.wide + cell, KEY + ODD.k, () => ["k"]);
      if (can.count && this.pays(3)) {
        // Three steps cost as much as 3j, so a number starts to pay at four.
        for (let n = 4; n <= COUNTED; n++) {
          if (col - n >= 0) this.go(line, col - n, "h", n);
          if (col + n < size) this.go(line, col + n, "l", n);
        }
        for (let n = 4; line + n <= last; n++) this.vertical(line + n, cell, "j", n);
        for (let n = 4; line - n >= 0; n++) this.vertical(line - n, cell, "k", n);
      }
    }
    for (const name of this.plainMoves) {
      let to = this.lookUp(name, line, col);
      if (to < 0) continue;
      if (name === "$") this.reach((line + 1) * this.wide - 1, KEY + ODD.$, () => ["$"]);
      else this.land(to, name);
      if (!can.count || !COUNTED_MOVES.has(name) || !this.pays(3)) continue;
      for (let n = 2; n <= COUNTED && to >= 0; n++) {
        to = this.lookUp(name, Math.floor(to / this.wide), to % this.wide);
        if (to >= 0 && n >= 4) this.land(to, name, n);
      }
    }
    if (can.ends) {
      this.go(0, this.first[0], "gg");
      this.go(last, this.first[last], "G");
    }
    if (can.line && this.pays(3)) for (let l = 0; l <= last; l++) if (l !== line) this.go(l, this.first[l], "G", l + 1);
    if (can.page) {
      const half = Math.floor(DEFAULT_OPTIONS.height / 2);
      if (line < last) this.go(Math.min(last, line + half), this.first[Math.min(last, line + half)], "<C-d>");
      if (line > 0) this.go(Math.max(0, line - half), this.first[Math.max(0, line - half)], "<C-u>");
    }
    if (can.screen) for (const name of ["H", "M", "L"]) this.land(this.lookUp(name, line, col), name);
    if ((can.find || can.till || can.back) && this.pays(2, line)) this.aim(line, col);
    if (can.star) this.sameWord(line, col);
  }

  /** f t F T with every character of the line, and ; or a number for the ones behind the first. */
  private aim(line: number, col: number): void {
    const { can, seen } = this;
    const row = this.rows[line];
    const hit = (to: number, name: string, ch: string, nth: number): void => {
      if (to === col) return;
      if (nth === 1) this.reach(this.place(line, to), 2 * KEY + ODD[name], () => [name, ch]);
      else if (nth <= 3 || !can.count) {
        if (can.again) this.reach(this.place(line, to), (nth + 1) * KEY + ODD[name] + 8 * (nth - 1), () => [name, ch, ...new Array<VimKey>(nth - 1).fill(";")]);
      } else if (nth <= COUNTED) this.reach(this.place(line, to), 4 * KEY + ODD[name] + COUNT_ODD, () => [String(nth), name, ch]);
    };
    if (can.find || can.till) {
      seen.fill(0);
      for (let i = col + 1; i < row.length; i++) {
        const ch = row[i];
        if (!isPlainChar(ch)) continue;
        const nth = ++seen[ch.charCodeAt(0)];
        if (can.find) hit(i, "f", ch, nth);
        if (can.till) hit(i - 1, "t", ch, nth);
        // Too far, and back with a comma: the way of somebody who has not met F.
        if (nth === 1 && can.find && can.again && !can.back) {
          let commas = 0;
          for (let k = col; k >= 0; k--) {
            if (row[k] !== ch) continue;
            const n = ++commas;
            if (k < col) this.reach(this.place(line, k), (2 + n) * KEY + ODD.f + 20 * n, () => ["f", ch, ...new Array<VimKey>(n).fill(",")]);
          }
        }
      }
    }
    if (can.back) {
      seen.fill(0);
      for (let i = col - 1; i >= 0; i--) {
        const ch = row[i];
        if (!isPlainChar(ch)) continue;
        const nth = ++seen[ch.charCodeAt(0)];
        hit(i, "F", ch, nth);
        hit(i + 1, "T", ch, nth);
      }
    }
  }

  /** * and #, from inside a word to its next and its last place before. */
  private sameWord(line: number, col: number): void {
    const row = this.rows[line];
    if (charClass(row[col] ?? "") !== 2) return;
    this.words ??= this.wordPlaces();
    let start = col;
    while (start > 0 && charClass(row[start - 1]) === 2) start--;
    const places = this.words.get(this.wordAt(row, start)) ?? [];
    const own = places.indexOf(line * this.wide + start);
    if (places.length < 2) return;
    this.land(places[(own + 1) % places.length], "*");
    this.land(places[(own - 1 + places.length) % places.length], "#");
  }

  private wordAt(row: ArrayLike<string>, start: number): string {
    let word = "";
    for (let i = start; i < row.length && charClass(row[i]) === 2; i++) word += row[i];
    return word;
  }

  private wordPlaces(): Map<string, number[]> {
    const out = new Map<string, number[]>();
    this.rows.forEach((row, line) => {
      for (let i = 0; i < row.length; i++) {
        if (charClass(row[i]) !== 2 || (i > 0 && charClass(row[i - 1]) === 2)) continue;
        const word = this.wordAt(row, i);
        const places = out.get(word);
        if (places) places.push(line * this.wide + i);
        else out.set(word, [line * this.wide + i]);
      }
    });
    return out;
  }

  /** / and ? for the goal itself, with the shortest pattern that finds it first. */
  private searchGoal(to: Pos): void {
    if (!this.plain[to.line]) return;
    for (const forward of [true, false]) {
      if (!(forward ? this.can.search : this.can.searchBack)) continue;
      const places = this.inOrder(forward);
      for (let size = 1; size <= PATTERN && (size + 2) * KEY < this.best; size++) {
        const text = this.lines[to.line].slice(to.col, to.col + size);
        if (text.length < size) break;
        const [line, col] = places.find(([l, c]) => this.lines[l].startsWith(text, c)) ?? [-1, -1];
        if (line === to.line && col === to.col) {
          this.found(line, col, text, forward);
          break;
        }
      }
    }
  }

  /** / and ? for every place that some pattern of this size finds first: another move may go on from there. */
  private searchAll(size: number): void {
    for (const forward of [true, false]) {
      if (!(forward ? this.can.search : this.can.searchBack)) continue;
      const seen = new Set<string>();
      for (const [line, col] of this.inOrder(forward)) {
        const text = this.lines[line].slice(col, col + size);
        if (text.length < size || seen.has(text)) continue;
        seen.add(text);
        this.found(line, col, text, forward);
      }
    }
  }

  private found(line: number, col: number, text: string, forward: boolean): void {
    // Only in a plain line is a place in the string also a column.
    if (!this.plain[line]) return;
    // Vim passes over a match that begins inside another one: "aa" in "aaa".
    for (let k = 1; k < text.length; k++) if (this.lines[line].startsWith(text, col + k) || (col >= k && this.lines[line].startsWith(text, col - k))) return;
    let special = 0;
    for (const ch of text) if (isSpecial(ch, forward)) special++;
    if (special > 0 && !this.can.patterns) return;
    // A blank at an end of a pattern is hard to see.
    const blank = text.startsWith(" ") || text.endsWith(" ") ? 30 : 0;
    this.reach(line * this.wide + col, (text.length + special + 2) * KEY + ODD[forward ? "/" : "?"] + 2 * text.length + blank + 20 * special, () => search(text, forward));
  }

  /** All places as a search meets them: from behind the cursor round the end of the text and up to it. */
  private inOrder(forward: boolean): readonly (readonly [line: number, col: number])[] {
    return (this.order[forward ? 0 : 1] ??= this.placesInOrder(forward));
  }
  private readonly order: (readonly (readonly [number, number])[])[] = [];

  private placesInOrder(forward: boolean): [line: number, col: number][] {
    const after: [number, number][] = [];
    const before: [number, number][] = [];
    const { from, lines } = this;
    const own = unitOf(lines[from.line], from.col);
    lines.forEach((text, line) => {
      for (let col = 0; col < text.length; col++) {
        if (line > from.line || (line === from.line && col > own)) after.push([line, col]);
        else if (line < from.line || col < own) before.push([line, col]);
      }
    });
    return forward ? [...after, ...before] : [...before.reverse(), ...after.reverse()];
  }

  /** Where a plain move leads, as the practice Vim itself does it. */
  private lookUp(name: string, line: number, col: number): number {
    let table = this.tables.get(name);
    if (!table) this.tables.set(name, (table = new Int32Array(this.cost.length).fill(-2)));
    const at = line * this.wide + col;
    if (table[at] !== -2) return table[at];
    const { ed } = this;
    ed.cursor = { line, col };
    ed.wantOld = true;
    const done = move(ed, { register: null, count: null, operator: null, force: "", name, arg: null, bad: "" });
    table[at] = done && !(ed.cursor.line === line && ed.cursor.col === col) ? ed.cursor.line * this.wide + ed.cursor.col : -1;
    return table[at];
  }

  /** `to` is a line and a column here, not a cell. */
  private land(to: number, name: string, count = 0): void {
    if (to >= 0) this.go(Math.floor(to / this.wide), to % this.wide, name, count);
  }

  private go(line: number, col: number, name: string, count = 0): void {
    const digits = count === 0 ? "" : String(count);
    this.reach(this.place(line, col), (name.length === 2 ? 2 : 1) * KEY + 2 * digits.length * KEY + ODD[name] + (count ? COUNT_ODD : 0), () => name.length === 2 ? [...name] : [...digits, name]);
  }

  private vertical(line: number, cell: number, name: "j" | "k", count: number): void {
    const digits = String(count);
    this.reach(line * this.wide + cell, KEY + 2 * digits.length * KEY + ODD[name] + COUNT_ODD, () => [...digits, name]);
  }

  /** One way to a place: what it costs beyond the way so far, and its keys. */
  private reach(place: number, by: number, keysOf: () => readonly VimKey[]): void {
    if (this.spent + by >= this.cost[place]) return;
    const keys = keysOf();
    const last = this.keys[this.at];
    // Among equals, first all steps down and then all to the side.
    const cost = this.spent + by + (last && last[0] !== keys[0] ? 4 : 0);
    if (cost >= this.cost[place]) return;
    const { to } = this;
    if (to) {
      const line = Math.floor(place / this.wide);
      if (line === to.line && this.colOf(line, place % this.wide) === to.col) this.best = Math.min(this.best, cost);
      // From anywhere else it takes one more key at least.
      else if (cost + KEY >= this.best) return;
    }
    this.cost[place] = cost;
    this.before[place] = this.at;
    this.keys[place] = keys;
    this.push(cost, place);
  }

  private push(cost: number, place: number): void {
    const { heap } = this;
    let i = heap.length;
    const item = cost * PLACES + place;
    heap.push(item);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (heap[up] <= item) break;
      heap[i] = heap[up];
      i = up;
    }
    heap[i] = item;
  }

  private pop(): number {
    const { heap } = this;
    const top = heap[0];
    const item = heap.pop() as number;
    const size = heap.length;
    if (size > 0) {
      let i = 0;
      for (;;) {
        let child = 2 * i + 1;
        if (child >= size) break;
        if (child + 1 < size && heap[child + 1] < heap[child]) child++;
        if (heap[child] >= item) break;
        heap[i] = heap[child];
        i = child;
      }
      heap[i] = item;
    }
    return top % PLACES;
  }
}

/** Plays keys and says where they end, or null when a command failed on the way. */
function play(state: VimState, keys: readonly VimKey[]): VimState | null {
  let now = state;
  for (const key of keys) {
    const pressed = press(now, key);
    if (pressed.events.some((e) => e.type === "command" && e.failed)) return null;
    now = pressed.state;
  }
  return now;
}

const exists = (lines: readonly string[], pos: Pos): boolean => pos.line >= 0 && pos.line < lines.length && pos.col >= 0 && (pos.col < len(lines[pos.line]) || pos.col === 0);

/**
 * The shortest keys from one place to another, or null when there are none among `limit` places tried. A longer text
 * than the window gets no H, M and L: what they reach depends on how somebody came there.
 */
export function shortestMove(lines: readonly string[], from: Pos, to: Pos, allowed: ReadonlySet<string>, limit = 5000): VimKey[] | null {
  if (!exists(lines, from) || !exists(lines, to)) return null;
  if (samePos(from, to)) return [];
  const keys = new Ways(lines, from, allowed, to, limit).keysTo(to);
  if (!keys) return null;
  const end = play(createVim({ lines, cursor: from }), keys);
  return end && end.pending === "" && end.mode === "normal" && samePos(end.cursor, to) ? keys : null;
}

/**
 * The same Vim with nothing left over that a way of `shortestMove` knows nothing about: the column that j and k would
 * keep, another half page, a window that was moved, an option. What was searched for, marked and copied stays.
 */
export function settled(state: VimState): VimState {
  const { want, wantOld, halfPage, options, top } = createVim(state) as Ed;
  return { ...state, want, wantOld, halfPage, options, top } as VimState;
}

// ---------------------------------------------------------------- one change

/** A command that changes the text, tried from one place. */
interface Edit {
  keys: readonly VimKey[];
  /** Keys and digits, typed text and the last Esc left out. */
  cost: number;
  types: boolean;
}

const DIGITS = "0123456789";
const THINGS = ["iw", "aw", 'i"', "i'", "i(", "i{", "i[", "i<", "it", "i`", 'a"', "a'", "a(", "a{", "a[", "a<", "at", "a`", "iW", "aW", "ip", "ap", "is", "as"] as const;
const THING_ODD: Readonly<Record<string, number>> = { iw: 10, aw: 12, iW: 20, aW: 22, is: 30, as: 30 };
/** Vim before 8.2.3255, VS Code and JetBrains find these pairs only from inside. */
const FROM_INSIDE = /^[ia][({[<t]$/;

/** Changes that must not leave a piece of a word standing beside what is typed: those that can end inside one. */
const KEEPS_WORDS: ReadonlySet<string> = new Set(["C", "t", "f", "T", "F", "/", "b", "B", "0", "^", "%"]);

/** The two texts and what is the same in them, as characters with "\n" between the lines. */
class Difference {
  readonly a: readonly string[];
  readonly b: readonly string[];
  /** Characters that are the same from the start, and from the end. The two may overlap. */
  readonly head: number;
  readonly tail: number;
  /** Where each line of the old text begins. */
  readonly starts: number[] = [];

  constructor(from: readonly string[], to: readonly string[]) {
    this.a = [...from.join("\n")];
    this.b = [...to.join("\n")];
    const { a, b } = this;
    const most = Math.min(a.length, b.length);
    let head = 0;
    while (head < most && a[head] === b[head]) head++;
    let tail = 0;
    while (tail < most && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
    this.head = head;
    this.tail = tail;
    let at = 0;
    for (const line of from) {
      this.starts.push(at);
      at += len(line) + 1;
    }
  }

  /** The first and the last place in the old text that cannot stay as it is. */
  get from(): number {
    return Math.min(this.head, this.a.length - this.tail);
  }
  get to(): number {
    return Math.max(this.head, this.a.length - this.tail);
  }
  lineOf(at: number): number {
    let line = this.starts.length - 1;
    while (line > 0 && this.starts[line] > at) line--;
    return line;
  }
}

/** The changes worth trying from one place. `least` is a lower bound of what has to be typed. */
function* editsAt(diff: Difference, lines: readonly string[], pos: Pos, allowed: ReadonlySet<string>): Generator<{ edit: Edit; least: number }> {
  const { a, b, head, tail } = diff;
  const grown = b.length - a.length;
  const at = diff.starts[pos.line] + pos.col;
  const line = lines[pos.line];
  const size = len(line);
  const lineEnd = diff.starts[pos.line] + size;
  const least = Math.max(0, b.length - Math.min(head + tail, a.length, b.length));
  // Without an empty line, { and } run to an end of the text: right, but nobody thinks of it so.
  const blocks = lines.includes("");
  const can = (name: string, operator: string | null = null, counted = false): boolean => allMet(needsOf({ name, operator, counted }), allowed);
  const make = (keys: readonly VimKey[], odd: number, types = false, digits = 0): Edit => ({ keys, cost: (keys.length + digits) * KEY + odd, types });

  // ---- changes that begin at the cursor: all before it is right already
  if (at <= head) {
    const right = at >= b.length - tail;
    const behind = Math.max(grown, b.length - tail - at, 0);
    if (grown < 0 && right && size > 0) {
      if (can("x") && -grown <= 3 && at - grown <= lineEnd) yield { edit: make(new Array<VimKey>(-grown).fill("x"), 10), least: 0 };
      if (can("x") && allowed.has("count-move") && -grown > 3 && -grown <= COUNTED && at - grown <= lineEnd) yield { edit: make([String(-grown), "x"], 40, false, 1), least: 0 };
      if (can("D") && at - grown === lineEnd) yield { edit: make(["D"], 10), least: 0 };
      for (const m of ["w", "e", "W", "E", "}", "%"]) if (can(m, "d") && (m !== "}" || blocks)) yield { edit: make(["d", m], 10 + (ODD[m] ?? 0)), least: 0 };
      if (can("w", "d", true)) for (let n = 2; n <= 5; n++) yield { edit: make(["d", String(n), "w"], 40, false, 1), least: 0 };
      yield* upTo("d", at - grown, 0);
    }
    if (grown === 0) {
      if (can("r") && at === head && b[at] !== "\n" && at + 1 >= a.length - tail) yield { edit: make(["r", b[at]], 10), least: 0 };
      if (can("~") && at === head) yield { edit: make(["~"], 10), least: 0 };
      if (can("p") && can("x")) yield { edit: make(["x", "p"], 12), least: 0 };
      if (can("R") && at === head) {
        // To the end of the word, unless it is only a letter or two that changed places.
        let end = b.length - tail;
        if (end - at > 2) while (end < b.length && charClass(b[end]) === 2) end++;
        const text = b.slice(at, end);
        if (!text.includes("\n")) yield { edit: make(["R", ...text, "<Esc>"], 30), least: 0 };
      }
      for (const op of ["gU", "gu"]) for (const m of ["w", "e", "$"]) if (can(m, op)) yield { edit: make([...op, m], 30), least: 0 };
    }
    if (size > 0) {
      if (can("s")) yield { edit: make(["s"], 14, true), least: behind };
      if (can("C")) yield { edit: make(["C"], 12, true), least: Math.max(behind, b.length - (a.length - lineEnd) - at) };
      // cw stops at the end of the word, so ce says nothing new.
      for (const m of ["w", "W", "}", "%"]) if (can(m, "c") && (m !== "}" || blocks)) yield { edit: make(["c", m], 10 + (ODD[m] ?? 0), true), least: behind };
      if (can("w", "c", true)) for (let n = 2; n <= 4; n++) yield { edit: make(["c", String(n), "w"], 40, true, 1), least: behind };
      yield* upTo("c", Math.max(at + 1, a.length - tail), behind);
    }
  }
  if (grown > 0 && at <= head && at >= a.length - tail && can("i")) yield { edit: make(["i"], 10, true), least: grown };
  if (grown > 0 && at + 1 <= head && at + 1 >= a.length - tail && size > 0 && can("a")) yield { edit: make(["a"], 11, true), least: grown };

  // ---- changes that end at the cursor: all from it on is right already
  if (at >= a.length - tail && grown <= 0) {
    if (grown < 0) for (const m of ["b", "0", "^", "B", "{"]) if (can(m, "d") && (m !== "{" || blocks)) yield { edit: make(["d", m], 16 + ODD[m]), least: 0 };
    if (grown < 0) yield* backTo("d", at + grown, 0);
  }
  if (at >= a.length - tail) {
    const behind = Math.max(0, grown + at - head);
    for (const m of ["b", "0", "^", "B"]) if (can(m, "c")) yield { edit: make(["c", m], 16 + ODD[m], true), least: behind };
    yield* backTo("c", Math.min(head, at - 1), behind);
  }

  // ---- things and lines: from anywhere inside
  for (const thing of THINGS) {
    const odd = THING_ODD[thing] ?? 14;
    if (grown < 0 && can(thing, "d")) yield { edit: make(["d", ...thing], odd), least: 0 };
    if (thing !== "aw" && thing !== "aW" && can(thing, "c")) yield { edit: make(["c", ...thing], odd, true), least };
    if (grown === 0) for (const op of ["gU", "gu", "g~"]) if (can(thing, op)) yield { edit: make([...op, ...thing], odd + (op === "g~" ? 20 : 0)), least: 0 };
    for (const op of [">", "<"]) if ((op === ">" ? grown > 0 : grown < 0) && can(thing, op)) yield { edit: make([op, ...thing], odd), least: 0 };
  }
  if (can("I")) yield { edit: make(["I"], 10, true), least: Math.max(0, grown) };
  if (can("A")) yield { edit: make(["A"], 10, true), least: Math.max(0, grown) };
  if (grown > 0) {
    for (const [name, near] of [["o", pos.line], ["O", pos.line]] as const) if (can(name)) yield { edit: make([name], name === "o" ? 10 : 11, true), least: Math.max(0, grown - 1 - indentLen(lines[near])) };
    if (can("line", ">")) {
      yield { edit: make([">", ">"], 10), least: 0 };
      if (can("line", ">", true)) for (let n = 2; n <= COUNTED && pos.line + n <= lines.length; n++) yield { edit: make([String(n), ">", ">"], 30, false, 1), least: 0 };
    }
    if (can("line", "y") && can("p")) yield { edit: make(["y", "y", "p"], 12), least: 0 };
    if (can("line", "y") && can("P")) yield { edit: make(["y", "y", "P"], 13), least: 0 };
  }
  if (can("line", "c")) yield { edit: make(["c", "c"], 12, true), least };
  if (grown < 0) {
    if (can("line", "d")) yield { edit: make(["d", "d"], 10), least: 0 };
    if (can("line", "d", true)) for (let n = 2; n <= COUNTED && pos.line + n <= lines.length; n++) yield { edit: make([String(n), "d", "d"], 20, false, 1), least: 0 };
    for (const m of ["j", "k", "G", "gg"]) if (can(m, "d")) yield { edit: make(["d", ...m], 25), least: 0 };
    if (can("line", "<")) {
      yield { edit: make(["<", "<"], 10), least: 0 };
      if (can("line", "<", true)) for (let n = 2; n <= COUNTED && pos.line + n <= lines.length; n++) yield { edit: make([String(n), "<", "<"], 30, false, 1), least: 0 };
    }
  }
  if (can("J")) {
    yield { edit: make(["J"], 10), least: 0 };
    yield { edit: make(["J", "J"], 12), least: 0 };
    for (let n = 4; n <= COUNTED && pos.line + n <= lines.length; n++) yield { edit: make([String(n), "J"], 40, false, 1), least: 0 };
  }
  if (grown === 0) {
    if (can("line", "d") && can("p")) yield { edit: make(["d", "d", "p"], 12), least: 0 };
    for (const op of ["gU", "gu"]) if (can("line", op)) yield { edit: make([...op, op[1]], 20), least: 0 };
  }
  if (can("<C-a>")) {
    const by = countedUp(line, b.join("").length === 0 ? "" : b.join("").split("\n")[pos.line] ?? "");
    if (by !== 0) {
      const digits = Math.abs(by) === 1 ? "" : String(Math.abs(by));
      yield { edit: make([...digits, by > 0 ? "<C-a>" : "<C-x>"], 15, false, digits.length), least: 0 };
    }
  }

  /** d and c with f or t (or a search), up to a place that is known. For c any place further on is right too. */
  function* upTo(op: "d" | "c", end: number, typed: number): Generator<{ edit: Edit; least: number }> {
    const last = op === "d" ? end : Math.min(lineEnd, end + 12);
    for (let e = end; e <= last; e++) {
      const more = typed + (op === "c" ? Math.max(0, e - end) : 0);
      if (e < lineEnd && isPlainChar(a[e]) && first(a[e], at + 1) === e && can("t", op)) yield { edit: make([op, "t", a[e]], 20, op === "c"), least: more };
      if (e - 1 > at && e <= lineEnd && isPlainChar(a[e - 1]) && first(a[e - 1], at + 1) === e - 1 && can("f", op)) yield { edit: make([op, "f", a[e - 1]], 24, op === "c"), least: more };
    }
    if (!can("/", op) || end <= at || end >= a.length) return;
    for (let n = 1; n <= 8; n++) {
      const text = a.slice(end, end + n);
      if (text.length < n || !text.every((ch) => isPlainChar(ch) && !isSpecial(ch, true))) return;
      let k = at + 1;
      while (k < end && !text.every((ch, i) => a[k + i] === ch)) k++;
      if (k === end) {
        yield { edit: make([op, ...search(text.join(""), true)], 60, op === "c"), least: typed };
        return;
      }
    }
  }

  function* backTo(op: "d" | "c", start: number, typed: number): Generator<{ edit: Edit; least: number }> {
    if (start < diff.starts[pos.line] || start >= at) return;
    if (isPlainChar(a[start]) && lastBefore(a[start]) === start && can("F", op)) yield { edit: make([op, "F", a[start]], 40, op === "c"), least: typed };
    if (start > diff.starts[pos.line] && isPlainChar(a[start - 1]) && lastBefore(a[start - 1]) === start - 1 && can("T", op)) yield { edit: make([op, "T", a[start - 1]], 44, op === "c"), least: typed };
  }

  function first(ch: string, from: number): number {
    for (let i = from; i < lineEnd; i++) if (a[i] === ch) return i;
    return -1;
  }
  function lastBefore(ch: string): number {
    for (let i = at - 1; i >= diff.starts[pos.line]; i--) if (a[i] === ch) return i;
    return -1;
  }
}

/** By how much the one number that differs between two lines grew, or 0. */
function countedUp(from: string, to: string): number {
  const before = from.match(/\d+/g) ?? [];
  const after = to.match(/\d+/g) ?? [];
  if (before.length !== after.length || from.replace(/\d+/g, DIGITS) !== to.replace(/\d+/g, DIGITS)) return 0;
  const other = before.flatMap((n, i) => (n === after[i] ? [] : [Number(after[i]) - Number(n)]));
  return other.length === 1 && Math.abs(other[0]) < 1000 ? other[0] : 0;
}

/** Types what the goal still lacks at the cursor, goes back to Normal mode, and gives the keys; null when that cannot lead there. */
function typeRest(state: VimState, goal: readonly string[]): { state: VimState; typed: VimKey[] } | null {
  const want = goal.join("\n");
  const line = state.lines[state.cursor.line];
  const cut = chars(line);
  const head = Array.from(cut).slice(0, state.cursor.col).join("");
  const before = [...state.lines.slice(0, state.cursor.line), head].join("\n");
  const after = [line.slice(head.length), ...state.lines.slice(state.cursor.line + 1)].join("\n");
  if (before.length + after.length > want.length || !want.startsWith(before) || !want.endsWith(after)) return null;
  const rest = want.slice(before.length, want.length - after.length).split("\n");
  const typed: VimKey[] = [];
  let now = state;
  for (const [i, text] of rest.entries()) {
    let part = text;
    if (i > 0) {
      typed.push("<CR>");
      now = press(now, "<CR>").state;
      // Vim has begun the line with the indent of the one before.
      const indent = now.cursor.col;
      if (part.slice(0, indent).trim() !== "" || part.length < indent) return null;
      part = part.slice(indent);
    }
    for (const ch of part) {
      if (ch === "\t") return null;
      typed.push(ch);
      now = press(now, ch).state;
    }
  }
  return { state: press(now, "<Esc>").state, typed };
}

const sameText = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((line, i) => line === b[i]);

/**
 * The shortest keys that turn one text into another with one change, wherever the cursor has to go first: an action with
 * a move or a thing, or a command like x r s D C J ~, or two that belong together (xp ddp yyp). What has to be typed is
 * read from the goal. The cursor counts only when the goal marks it. Null when none of `limit` tries got there.
 */
export function shortestEdit(start: string, goal: string, allowed: ReadonlySet<string>, limit = 5000): VimKey[] | null {
  const from = parseMarked(start);
  const to = parseMarked(goal);
  if (sameText(from.lines, to.lines)) return to.marked ? shortestMove(from.lines, from.cursor, to.cursor, allowed, limit) : [];
  const diff = new Difference(from.lines, to.lines);
  const ways = new Ways(from.lines, from.cursor, allowed, null, limit);

  // Every pair of a place and a change, in buckets by the least it can cost.
  const buckets: { pos: Pos; edit: Edit; way: number }[][] = [];
  const first = Math.max(0, diff.lineOf(diff.from) - 1);
  const last = Math.min(from.lines.length - 1, diff.lineOf(diff.to) + 1);
  for (let line = first; line <= last; line++) {
    for (let col = 0; col < Math.max(1, len(from.lines[line])); col++) {
      const pos = { line, col };
      const way = ways.costOf(pos);
      if (way === Infinity) continue;
      for (const { edit, least } of editsAt(diff, from.lines, pos, allowed)) {
        const bound = Math.floor((way + edit.cost) / KEY) + least + (edit.types ? 1 : 0);
        (buckets[bound] ??= []).push({ pos, edit, way });
      }
    }
  }

  let best: { cost: number; keys: VimKey[] } | null = null;
  let tried = 0;
  /** From where a change left the cursor to where the goal wants it. */
  const onwards = new Map<string, VimKey[] | null>();
  for (const [bound, tries] of buckets.entries()) {
    if (best && bound * KEY >= best.cost) break;
    for (const { pos, edit, way } of (tries ?? []).sort((x, y) => x.way + x.edit.cost - y.way - y.edit.cost)) {
      if (best && way + edit.cost >= best.cost) continue;
      if (++tried > limit) return best?.keys ?? null;
      const found = tryEdit(from.lines, pos, edit, to.lines);
      if (!found) continue;
      let cost = way + edit.cost + (edit.types ? (found.typed.length + 1) * KEY : 0);
      let keys = [...(ways.keysTo(pos) ?? []), ...edit.keys, ...found.typed, ...(edit.types ? ["<Esc>"] : [])];
      if (to.marked && !samePos(found.end.cursor, to.cursor)) {
        const { line, col } = found.end.cursor;
        let after = onwards.get(`${line},${col}`);
        if (after === undefined) onwards.set(`${line},${col}`, (after = shortestMove(to.lines, found.end.cursor, to.cursor, allowed, limit)));
        if (!after) continue;
        cost += after.length * KEY;
        keys = [...keys, ...after];
      }
      if (best && cost >= best.cost) continue;
      const end = play(createVim({ lines: from.lines, cursor: from.cursor }), keys);
      if (end && end.mode === "normal" && end.pending === "" && sameText(end.lines, to.lines) && (!to.marked || samePos(end.cursor, to.cursor))) best = { cost, keys };
    }
  }
  return best?.keys ?? null;
}

/** One change from one place: where it ends and what was typed, or null when the text is not the goal. */
function tryEdit(lines: readonly string[], cursor: Pos, edit: Edit, goal: readonly string[]): { end: VimState; typed: VimKey[] } | null {
  const end = play(createVim({ lines, cursor }), edit.keys);
  if (!end || end.pending !== "") return null;
  const thing = edit.keys.slice(-2).join("");
  if (edit.keys.length > 2 && FROM_INSIDE.test(thing) && !insidePair(lines, cursor, thing)) return null;
  if (!edit.types) return end.mode === "normal" && sameText(end.lines, goal) ? { end, typed: [] } : null;
  if (end.mode !== "insert") return null;
  const done = typeRest(end, goal);
  if (!done || done.state.mode !== "normal" || !sameText(done.state.lines, goal)) return null;
  if (KEEPS_WORDS.has(edit.keys[1] ?? edit.keys[0]) && done.typed.length > 0) {
    // "blue" typed as "blu" before an old "e" saves a key, and nobody thinks so.
    const line = end.lines[end.cursor.line];
    const joins = (a: string | undefined, b: string | undefined) => charClass(a ?? "") === 2 && charClass(b ?? "") === 2;
    if (joins(chars(line)[end.cursor.col - 1], done.typed[0]) || joins(done.typed.at(-1), chars(line)[end.cursor.col])) return null;
  }
  return { end: done.state, typed: done.typed };
}

/** Whether the cursor is in a pair or on one of its ends: what the pair with its ends takes away then begins at the cursor or before it. */
function insidePair(lines: readonly string[], cursor: Pos, thing: string): boolean {
  const end = play(createVim({ lines, cursor }), ["d", "a", thing[1]]);
  return end !== null && !after(end.cursor, cursor);
}
const after = (a: Pos, b: Pos): boolean => a.line > b.line || (a.line === b.line && a.col > b.col);

/** What keys cost when ways are compared: each one key, a digit of a count two. */
export function weigh(start: VimState, keys: readonly VimKey[]): number {
  let now = start;
  let cost = keys.length;
  for (const key of keys) {
    const { state, events } = press(now, key);
    now = state;
    for (const e of events) if (e.type === "command" && !e.replayed && e.count !== null) cost += countDigits(e.keys);
  }
  return cost;
}
