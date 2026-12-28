/**
 * Vim's search patterns turned into JavaScript's. What is special and what stands for
 * itself follows Vim's rules ("magic", \v \m \M \V), not JavaScript's.
 */
import { chars, colOf, unitOf } from "./text";

export interface Pattern {
  re: RegExp;
  /** It can match the end of a line, so it is tried on more than one line at a time. */
  overLines: boolean;
  /** How many lines it can reach over at most. */
  reach: number;
  /** \zs or \ze stand in it. */
  cut: boolean;
}

export interface Found {
  line: number;
  col: number;
  endLine: number;
  endCol: number;
  /** Where the match began before \zs moved its start. */
  realCol: number;
  /** All that matched, then what each \( \) held. */
  groups: string[];
}

export class PatternError extends Error {}

/** Letters of words, one text for each script that Vim keeps apart. */
const WORDS = ["\\w\\u00b5\\u00c0-\\u02ff\\u0370-\\u037d\\u037f-\\u0386\\u0388-\\u0559\\u0560-\\u0588\\u0590-\\u05bd\\u05d0-\\u05f2\\u0620-\\u0669\\u066e-\\u06d3\\u06d5-\\u0963\\u0966-\\u0e4e\\u0e50-\\u167f\\u1681-\\u1fff", "\\u3040-\\u309f", "\\u30a0-\\u30ff", "\\u3300-\\u9fff\\uf900-\\ufaff", "\\uac00-\\ud7a3"];
const WORD_START = `(?:${WORDS.map((w) => `(?<![${w}])(?=[${w}])`).join("|")})`;
const WORD_END = `(?:${WORDS.map((w) => `(?<=[${w}])(?![${w}])`).join("|")})`;
const KEYWORD = WORDS.join("");
const LETTERS = "A-Za-z\\u00b5\\u00c0-\\u00ff";

/** The classes after a backslash, as the inside of [ ]. A capital is the opposite, or the same without digits. */
const CLASSES: Readonly<Record<string, string>> = {
  s: " \\t", d: "0-9", x: "0-9A-Fa-f", o: "0-7", w: "0-9A-Za-z_", h: "A-Za-z_", a: "A-Za-z", l: "a-z", u: "A-Z",
  i: `0-9_${LETTERS}`, k: KEYWORD, f: `0-9_/.\\-+,#$%~=${LETTERS}`, p: "\\u0020-\\u007e\\u00a1-\\u{10ffff}",
};
const WITHOUT_DIGITS: Readonly<Record<string, string>> = {
  I: `_${LETTERS}`, K: `_${KEYWORD.replace("\\w", "A-Za-z_")}`, F: `_/.\\-+,#$%~=${LETTERS}`, P: "\\u0020-\\u002f\\u003a-\\u007e\\u00a1-\\u{10ffff}",
};
const NAMED: Readonly<Record<string, string>> = {
  alnum: "0-9A-Za-z", alpha: "A-Za-z", blank: " \\t", cntrl: "\\u0000-\\u001f\\u007f", digit: "0-9", graph: "!-~", lower: "a-z\\u00df-\\u00f6\\u00f8-\\u00ff",
  print: "\\u0020-\\u007e\\u00a1-\\u{10ffff}", punct: "!-\\/:-@\\[-`\\{-~", space: "\\u0009-\\u000d ", upper: "A-Z\\u00c0-\\u00d6\\u00d8-\\u00de", xdigit: "0-9A-Fa-f", tab: "\\t", return: "\\r", backspace: "\\u0008", escape: "\\u001b",
};
const SHORT: Readonly<Record<string, string>> = { e: "\u001b", t: "\t", r: "\r", b: "\b" };

const code = (ch: string): string => (/[A-Za-z0-9_ ]/.test(ch) ? ch : `\\u{${(ch.codePointAt(0) as number).toString(16)}}`);

function otherCase(ch: string): string | null {
  for (const other of [ch.toLowerCase(), ch.toUpperCase()]) if (other !== ch && [...other].length === 1) return other;
  return null;
}

/** How much is special without a backslash: \\V, \\M, \\m and \\v. */
const Magic = { None: 0, Off: 1, On: 2, All: 3 } as const;

interface Token {
  /** The character, or the letter after a backslash. */
  ch: string;
  special: boolean;
}

const ALWAYS_ESCAPED = "acdfhiklmnopsuvwxzACDFHIKLMNOPSUVWXZ_";

class Reader {
  private at = 0;
  private magic: number = Magic.On;
  private c: ArrayLike<string>;
  groups = 0;
  marks = 0;
  /** How many ends of lines it can match at most. */
  ends = 0;
  cut = false;
  /** Nothing but \v and the like was read yet, or a branch has just begun: here ^ is special and * is not. */
  private fresh = true;

  private readonly anyCase: boolean;
  private readonly tilde: string;

  constructor(source: string, anyCase: boolean, tilde: string) {
    this.c = chars(source);
    this.anyCase = anyCase;
    this.tilde = tilde;
  }

  /** The next piece without taking it, and how many characters it is long. */
  private look(): (Token & { size: number }) | null {
    const { c, at, magic } = this;
    if (at >= c.length) return null;
    const ch = c[at];
    if (ch === "\\") {
      const next = c[at + 1];
      if (next === undefined) return { ch: "\\", special: false, size: 1 };
      if (ALWAYS_ESCAPED.includes(next) || /[1-9]/.test(next)) return { ch: next, special: true, size: 2 };
      if (SHORT[next]) return { ch: SHORT[next], special: false, size: 2 };
      if (next === "*" && magic >= Magic.On) return { ch: "*", special: false, size: 2 };
      if (".[~*".includes(next)) return { ch: next, special: magic < Magic.On, size: 2 };
      if ("(){}%+=?@&|<>".includes(next)) return { ch: next, special: next !== "}" && magic !== Magic.All, size: 2 };
      if ("^$".includes(next)) return { ch: next, special: magic === Magic.None, size: 2 };
      return { ch: next, special: false, size: 2 };
    }
    if (".[~".includes(ch)) return { ch, special: magic >= Magic.On, size: 1 };
    if ("(){%+=?@&|<>".includes(ch)) return { ch, special: magic === Magic.All, size: 1 };
    if (ch === "*") return { ch, special: magic >= Magic.On && !this.fresh, size: 1 };
    if (ch === "^") return { ch, special: magic >= Magic.Off && (this.fresh || magic === Magic.All), size: 1 };
    if (ch === "$") return { ch, special: magic >= Magic.Off && this.endsHere(at + 1), size: 1 };
    return { ch, special: false, size: 1 };
  }

  private endsHere(from: number): boolean {
    let all = this.magic === Magic.All;
    if (all) return true;
    let p = from;
    while (this.c[p] === "\\" && /[cCmMvVZ]/.test(this.c[p + 1] ?? "")) {
      if (this.c[p + 1] === "v") all = true;
      else if (/[mMV]/.test(this.c[p + 1])) all = false;
      p += 2;
    }
    if (p >= this.c.length) return true;
    if (this.c[p] === "\\" && /[|&)n]/.test(this.c[p + 1] ?? "")) return true;
    return all && /[|&)]/.test(this.c[p]);
  }

  read(): string {
    const out = this.alternatives(0);
    if (this.look()) throw new PatternError("E55: Unmatched \\)");
    return out;
  }

  private is(ch: string): boolean {
    const t = this.look();
    return t !== null && t.special && t.ch === ch;
  }

  private take(): void {
    this.at += this.look()?.size ?? 0;
  }

  private alternatives(depth: number): string {
    const all: string[] = [];
    for (;;) {
      const parts: string[] = [];
      for (;;) {
        this.fresh = true;
        parts.push(this.sequence());
        if (!this.is("&")) break;
        this.take();
      }
      const last = parts.pop() as string;
      all.push(parts.map((p) => `(?=${p})`).join("") + last);
      if (!this.is("|")) break;
      this.take();
    }
    if (depth > 0) {
      if (!this.is(")")) throw new PatternError("E54: Unmatched \\(");
      this.take();
    }
    return all.join("|");
  }

  private sequence(): string {
    let out = "";
    for (;;) {
      const t = this.look();
      if (!t || (t.special && "|&)".includes(t.ch))) return out;
      const { ends } = this;
      const atom = this.atom(t);
      const whole = atom === null ? "" : this.repeat(atom);
      if (this.ends > ends && whole !== atom) this.ends = Infinity;
      out += whole;
    }
  }

  private atom(t: Token): string | null {
    const wasFresh = this.fresh;
    this.take();
    if (!t.special) {
      this.fresh = false;
      return this.letter(t.ch);
    }
    const { ch } = t;
    // Settings inside a pattern count from here on and match nothing.
    if ("vmMV".includes(ch)) {
      this.magic = { v: Magic.All, m: Magic.On, M: Magic.Off, V: Magic.None }[ch as "v"];
      return null;
    }
    if (ch === "c" || ch === "C" || ch === "Z") return null;
    this.fresh = false;
    switch (ch) {
      case "^":
        this.fresh = true;
        return "(?<![^\\n])";
      case "$":
        return "(?![^\\n])";
      case "<":
        return WORD_START;
      case ">":
        return WORD_END;
      case ".":
        return "[^\\n]";
      case "~":
        return `(?:${[...this.tilde].map((x) => this.letter(x)).join("")})`;
      case "n":
        this.ends += 1;
        this.fresh = true;
        return "\\n";
      case "[":
        return this.collection(false) ?? this.letter("[");
      case "(": {
        this.groups += 1;
        return `(?<g${this.groups}>${this.alternatives(1)})`;
      }
      case "z":
        return this.afterZ();
      case "%":
        return this.afterPercent();
      case "_":
        return this.orLine();
      default:
        if (/[1-9]/.test(ch)) {
          if (this.ends > 0) this.ends = Infinity;
          if (Number(ch) > this.groups) throw new PatternError("E65: Illegal back reference");
          return `\\k<g${ch}>`;
        }
        if (CLASSES[ch]) return `[${CLASSES[ch]}]`;
        if (WITHOUT_DIGITS[ch]) return `[${WITHOUT_DIGITS[ch]}]`;
        if (CLASSES[ch.toLowerCase()]) return `[^\\n${CLASSES[ch.toLowerCase()]}]`;
        // A * or \+ with nothing before it.
        if (ch === "*" && wasFresh) return this.letter("*");
        throw new PatternError(`E64: ${ch === "*" ? "*" : `\\${ch}`} follows nothing`);
    }
  }

  private letter(ch: string): string {
    const other = this.anyCase ? otherCase(ch) : null;
    return other ? `[${code(ch)}${code(other)}]` : code(ch);
  }

  private afterZ(): string {
    const ch = this.c[this.at];
    this.at += 1;
    if (ch !== "s" && ch !== "e") throw new PatternError("E68: Invalid character after \\z");
    this.cut = true;
    this.marks += 1;
    return `(?<${ch}${this.marks}>)`;
  }

  private afterPercent(): string {
    const ch = this.c[this.at];
    this.at += 1;
    if (ch === "(") return `(?:${this.alternatives(1)})`;
    if (ch === "^") return "(?<![^])";
    if (ch === "$") return "(?![^])";
    const kind = { d: /^\d+/, x: /^[\da-f]{1,2}/i, u: /^[\da-f]{1,4}/i, o: /^[0-7]{1,4}/ }[ch as "d"];
    const digits = kind?.exec(Array.from(this.c).slice(this.at, this.at + 8).join(""))?.[0];
    if (!digits) throw new PatternError("E71: Invalid character after \\%");
    this.at += digits.length;
    return this.letter(String.fromCodePoint(parseInt(digits, ch === "d" ? 10 : ch === "o" ? 8 : 16)));
  }

  /** \_x: the same as \x or x, or the end of a line. */
  private orLine(): string {
    const ch = this.c[this.at];
    this.at += 1;
    if (ch === "^") return "(?<![^\\n])";
    if (ch === "$") return "(?![^\\n])";
    this.ends += 1;
    if (ch === ".") return "[^]";
    if (ch === "[") {
      const set = this.collection(true);
      if (set) return set;
      throw new PatternError("E769: Missing ] after \\_[");
    }
    const small = CLASSES[ch ?? ""];
    if (small) return `[\\n${small}]`;
    if (WITHOUT_DIGITS[ch]) return `[\\n${WITHOUT_DIGITS[ch]}]`;
    const opposite = CLASSES[(ch ?? "").toLowerCase()];
    if (opposite) return `[^${opposite}]`;
    throw new PatternError("E63: Invalid use of \\_");
  }

  /** What stands in [ ], or null when it is never closed and the [ is only a character. */
  private collection(withLine: boolean): string | null {
    const { c } = this;
    let p = this.at;
    const not = c[p] === "^";
    if (not) p += 1;
    const begin = p;
    let set = "";
    let from: string | null = null;
    const add = (ch: string) => {
      if (ch === "\n") this.ends += 1;
      set += code(ch);
      const other = this.anyCase ? otherCase(ch) : null;
      if (other) set += code(other);
    };
    for (; ; p++) {
      if (p >= c.length) return null;
      let ch = c[p];
      if (ch === "]" && p > begin) break;
      if (ch === "[" && ":.=".includes(c[p + 1] ?? "?")) {
        const rest = Array.from(c).slice(p, p + 16).join("");
        const name = /^\[:([a-z]+):\]/.exec(rest)?.[1];
        const one = /^\[([.=])(.)\1\]/u.exec(rest);
        if (name && NAMED[name] !== undefined) {
          set += this.anyCase && (name === "upper" || name === "lower") ? NAMED.alpha : NAMED[name];
          p += name.length + 3;
          from = null;
          continue;
        }
        if (one) {
          add(one[2]);
          p += 4;
          continue;
        }
      }
      if (ch === "\\" && p + 1 < c.length) {
        const next = c[p + 1];
        if ("]^-\\".includes(next)) {
          ch = next;
          p += 1;
        } else if (next === "n") {
          ch = "\n";
          p += 1;
        } else if (SHORT[next]) {
          ch = SHORT[next];
          p += 1;
        } else {
          const number = /^\\(?:d(\d+)|o(0?[0-7]{1,3})|x([\da-f]{1,2})|u([\da-f]{1,4}))/i.exec(Array.from(c).slice(p, p + 8).join(""));
          if (number) {
            const [all, d, o, x, u] = number;
            ch = String.fromCodePoint(d ? parseInt(d, 10) : o ? parseInt(o, 8) : parseInt(x ?? u, 16));
            p += all.length - 1;
          }
        }
      }
      if (ch === "-" && from !== null && p + 1 < c.length && c[p + 1] !== "]") {
        p += 1;
        let to = c[p];
        if (to === "\\" && "]^-\\".includes(c[p + 1] ?? "?")) {
          p += 1;
          to = c[p];
        }
        const [a, b] = [from.codePointAt(0) as number, to.codePointAt(0) as number];
        if (a > b) throw new PatternError("E944: Reverse range in character class");
        set += `${code(from)}-${code(to)}`;
        if (this.anyCase) for (let k = a; k <= b && k < a + 1000; k++) set += code(otherCase(String.fromCodePoint(k)) ?? from);
        from = null;
        continue;
      }
      add(ch);
      from = ch;
    }
    this.at = p + 1;
    if (withLine) return not ? `[^${set}]` : `[\\n${set}]`;
    return not ? `[^\\n${set}]` : `[${set}]`;
  }

  /** What stands behind an atom: * \+ \= \{ } or \@ and what follows it. */
  private repeat(atom: string): string {
    let out = atom;
    for (let times = 0; ; times++) {
      const t = this.look();
      if (!t || !t.special || !"*+=?{@".includes(t.ch)) return out;
      if (times > 0 && t.ch !== "@") throw new PatternError(`E61: Nested ${t.ch === "*" ? "*" : `\\${t.ch}`}`);
      this.take();
      this.fresh = false;
      if (t.ch === "@") out = this.around(out);
      else out = `(?:${out})${this.amount(t.ch)}`;
    }
  }

  private amount(ch: string): string {
    if (ch === "*") return "*";
    if (ch === "+") return "+";
    if (ch !== "{") return "?";
    const rest = Array.from(this.c).slice(this.at).join("");
    const m = /^(-?)(\d*)(,?)(\d*)\\?\}/.exec(rest);
    if (!m) throw new PatternError("E554: Syntax error in \\{...}");
    this.at += m[0].length;
    const lazy = m[1] ? "?" : "";
    let low = m[2] === "" ? 0 : Number(m[2]);
    let high = m[3] ? (m[4] === "" ? Infinity : Number(m[4])) : m[2] === "" ? Infinity : low;
    if (low > high) [low, high] = [high, low];
    return `{${low},${high === Infinity ? "" : high}}${lazy}`;
  }

  private around(atom: string): string {
    const rest = Array.from(this.c).slice(this.at, this.at + 8).join("");
    const m = /^(?:(\d*)<([=!])|([=!>]))/.exec(rest);
    if (!m) throw new PatternError("E59: Invalid character after \\@");
    this.at += m[0].length;
    if (m[2]) return `(?<${m[2]}${atom})`;
    if (m[3] === ">") {
      this.marks += 1;
      return `(?=(?<a${this.marks}>${atom}))\\k<a${this.marks}>`;
    }
    return `(?${m[3]}${atom})`;
  }
}

function hasCapital(source: string): boolean {
  const c = chars(source);
  for (let i = 0; i < c.length; i++) {
    if (c[i] === "\\") i += c[i + 1] === "_" || c[i + 1] === "%" ? 2 : 1;
    else if (c[i] !== c[i].toLowerCase()) return true;
  }
  return false;
}

export interface CaseRules {
  ignorecase: boolean;
  smartcase: boolean;
}

const cache = new Map<string, Pattern | PatternError>();

/** Reads a pattern. Throws a PatternError with Vim's words when it makes no sense. */
export function compile(source: string, rules: CaseRules, tilde = "", force?: "i" | "I"): Pattern {
  let anyCase = rules.ignorecase && !(rules.smartcase && hasCapital(source));
  if (force) anyCase = force === "i";
  const own = /(?:^|[^\\])(?:\\\\)*\\([cC])/.exec(source);
  if (own) anyCase = own[1] === "c";
  const key = `${anyCase ? "i" : "-"}${source.includes("~") ? tilde : ""}\0${source}`;
  let made = cache.get(key);
  if (!made) {
    made = build(source, anyCase, tilde);
    if (cache.size > 200) cache.clear();
    cache.set(key, made);
  }
  if (made instanceof PatternError) throw made;
  return made;
}

function build(source: string, anyCase: boolean, tilde: string): Pattern | PatternError {
  try {
    const reader = new Reader(source, anyCase, tilde);
    const text = reader.read();
    return { re: new RegExp(text, reader.cut ? "dgu" : "gu"), overLines: reader.ends > 0, reach: reader.ends, cut: reader.cut };
  } catch (e) {
    return e instanceof PatternError ? e : new PatternError("E383: Invalid search string");
  }
}

/** The first match that begins on a line, from a column on. */
export function matchLine(lines: readonly string[], line: number, col: number, pattern: Pattern): Found | null {
  // The last line has an end too, and a match may stand behind it.
  const until = line + pattern.reach + 1;
  const text = pattern.overLines ? lines.slice(line, until).join("\n") + (until > lines.length ? "\n" : "") : lines[line];
  const { re } = pattern;
  re.lastIndex = unitOf(lines[line], col);
  const m = re.exec(text);
  if (!m || m.index > lines[line].length) return null;
  let start = m.index;
  let end = m.index + m[0].length;
  const groups = [m[0]];
  if (m.groups) {
    for (let k = 1; k < 10 && `g${k}` in m.groups; k++) groups.push(m.groups[`g${k}`] ?? "");
    if (pattern.cut && m.indices?.groups) {
      for (const [name, at] of Object.entries(m.indices.groups)) {
        if (!at) continue;
        if (name[0] === "s") start = at[0];
        else if (name[0] === "e") end = at[0];
      }
      if (end < start) end = start;
      groups[0] = text.slice(start, end);
    }
  }
  const from = place(lines, line, text, start);
  const to = place(lines, line, text, end);
  return { line: from.line, col: from.col, endLine: to.line, endCol: to.col, realCol: colOf(lines[line], m.index), groups };
}

function place(lines: readonly string[], first: number, text: string, unit: number): { line: number; col: number } {
  let line = first;
  let rest = unit;
  while (line < lines.length && rest > lines[line].length) {
    rest -= lines[line].length + 1;
    line += 1;
  }
  return line < lines.length ? { line, col: colOf(lines[line], rest) } : { line, col: 0 };
}
