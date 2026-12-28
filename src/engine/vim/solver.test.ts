import { describe, expect, it } from "vitest";
import { skillsUsed } from "@/content/vim/match";
import { VIM_SKILLS } from "@/content/vim/skills";
import { VIM_UNITS } from "@/content/vim/units";
import { createRng } from "@/engine/rng";
import { createVim, formatKeys, parseKeys, parseMarked, press, run, type Pos, type VimState } from "./index";
import { countDigits, needsOf } from "./needs";
import { shortestEdit, shortestMove, weigh } from "./solver";

const ALL: ReadonlySet<string> = new Set(VIM_SKILLS.map((s) => s.id));
const STAGE2: ReadonlySet<string> = new Set(VIM_UNITS.filter((u) => u.stage === "start" || u.stage === "move").flatMap((u) => u.teaches));

const CODE = [
  "function total(items, tax) {",
  "  let sum = 0;",
  "  for (const item of items) {",
  "    // each one, with its price and how many of them",
  "    sum += item.price * item.count;",
  "  }",
  "",
  "  if (sum > 100) {",
  '    console.log("a big order", sum, items.length);',
  "  }",
  "  return sum * (1 + tax);",
  "}",
];
const PROSE = [
  "Dear Mrs Okafor, the parcel (a small one) came today.",
  "It was wet, so I put it on the radiator, near the door.",
  "",
  "Could you pick it up this week? I am at home after five,",
  "but not on Thursday. The bell is broken: please knock.",
  "",
  "Best wishes, Tom",
];

/** "one ▮two three" and "one two ▮three" to the keys between them. */
const between = (from: string, to: string, allowed: ReadonlySet<string> = ALL) => {
  const a = parseMarked(from);
  const keys = shortestMove(a.lines, a.cursor, parseMarked(to).cursor, allowed);
  return keys && formatKeys(keys);
};
const only = (...ids: string[]) => new Set(ids);

describe("needsOf", () => {
  it("names the action, the move and the number", () => {
    expect(needsOf({ name: "w" })).toEqual(["word-forward"]);
    expect(needsOf({ name: "w", counted: true })).toEqual(["count-move", "word-forward"]);
    expect(needsOf({ name: "G", counted: true })).toEqual(["go-to-line"]);
    expect(needsOf({ operator: "d", name: "w" })).toEqual(["delete-move", "word-forward"]);
    expect(needsOf({ operator: "d", name: "j" })).toEqual(["delete-lines-move", "hjkl"]);
    expect(needsOf({ operator: "c", name: "iw" })).toEqual(["change-word"]);
    expect(needsOf({ operator: "d", name: "iw" })).toEqual(["inner-word", "delete-move"]);
    expect(needsOf({ operator: "c", name: "t" })).toEqual(["operate-find", "till", "change-move"]);
    expect(needsOf({ operator: "d", name: "line", counted: true })).toEqual(["count-operator", "delete-line"]);
    expect(needsOf({ operator: ">", name: "ip" })).toEqual(["indent-object", "paragraph-object"]);
    expect(needsOf({ name: "ZZ" })).toBeNull();
  });

  it("agrees with what counts as a use of a skill", () => {
    const start = createVim("one ▮two, (three four) five\nsix seven\n\neight");
    for (const keys of ["w", "3w", "dw", "d2w", "dd", "2dd", "dj", "dt,", "df,", "ci(x<Esc>", "ciwx<Esc>", "daw", "dap", "yy", "yiw", "gUiw", ">>", "x", "r,", "~", "J", "Ax<Esc>", "2G", "}", "f,"]) {
      const { events } = run(start, keys);
      const command = events.find((e) => e.type === "command");
      expect(command?.type).toBe("command");
      if (command?.type !== "command") continue;
      const needs = needsOf({ operator: command.operator, name: command.name, counted: command.count !== null });
      expect([keys, [...skillsUsed([command])].filter((id) => !needs?.includes(id))]).toEqual([keys, []]);
      expect([keys, skillsUsed([command]).has(needs![0])]).toEqual([keys, true]);
    }
  });

  it("counts the digits of a number and no others", () => {
    const digits = (keys: string) => countDigits(parseKeys(keys));
    expect([digits("w"), digits("0"), digits("d0"), digits("f3"), digits("3w"), digits("12G"), digits("d2w"), digits("2d3w"), digits("10j"), digits('"0p'), digits('"a2dd'), digits("5<C-a>")]).toEqual([0, 0, 0, 0, 1, 2, 1, 2, 2, 0, 1, 1]);
  });
});

describe("weigh", () => {
  it("takes a digit for two keys", () => {
    const start = createVim("one two three four five six");
    expect(weigh(start, parseKeys("www"))).toBe(3);
    expect(weigh(start, parseKeys("3w"))).toBe(3);
    // d 2 w, and the 2 once more.
    expect(weigh(start, parseKeys("d2w"))).toBe(4);
    // Digits that are typed or looked for are keys like any other: c i w 1 2 Esc, f 1.
    expect(weigh(start, parseKeys("ciw12<Esc>"))).toBe(6);
    expect(weigh(createVim("room 12"), parseKeys("f1"))).toBe(2);
  });
});

describe("shortestMove", () => {
  it("takes the move an ordinary person would find", () => {
    // Both w and ft and /t get there.
    expect(between("▮one two", "one ▮two")).toBe("w");
    expect(between("▮one two", "on▮e two")).toBe("e");
    expect(between("one two ▮three", "one ▮two three")).toBe("b");
    expect(between("▮one two three", "one two thre▮e")).toBe("$");
    expect(between("  one tw▮o", "  ▮one two")).toBe("^");
    // Two keys: ww is as short as f and a letter, and easier to find.
    expect(between("▮one two three four", "one two ▮three four")).toBe("ww");
    expect(between("▮one two (six) four", "one two (▮six) four")).toBe("fs");
    expect(between("▮one two(six six) four", "one two(six si▮x) four")).toBe("t)");
    expect(between("a = b(▮c, d); // and so on", "a = b(c, d▮); // and so on")).toBe("f)");
    expect(between("a = b▮(c, d);", "a = b(c, d▮);")).toBe("%");
  });

  it("makes a number earn its place", () => {
    const words = "▮one two three four five six seven";
    // www and 3w cost the same; 4w costs three keys, wwww four.
    expect(between(words, "one two three ▮four five six seven", only("word-forward", "count-move"))).toBe("www");
    expect(between(words, "one two three four ▮five six seven", only("word-forward", "count-move"))).toBe("4w");
    expect(between(words, "one two three four ▮five six seven", only("word-forward"))).toBe("wwww");
    expect(between("▮a\nb\nc\nd", "a\nb\nc\n▮d", only("hjkl", "count-move"))).toBe("jjj");
    expect(between("▮a\nb\nc\nd\ne", "a\nb\nc\nd\n▮e", only("hjkl", "count-move"))).toBe("4j");
    // Four keys for 12j's place would be jjjj…: a number of two digits costs five.
    const lines = Array.from({ length: 14 }, () => "x");
    expect(shortestMove(lines, { line: 0, col: 0 }, { line: 12, col: 0 }, only("hjkl", "count-move"))?.join("")).toBe("12j");
  });

  it("uses the jumps over lines", () => {
    const at = (line: number, col: number): Pos => ({ line, col });
    const keys = (from: Pos, to: Pos, allowed = ALL) => shortestMove(PROSE, from, to, allowed)?.join("");
    expect(keys(at(0, 5), at(6, 0))).toBe("G");
    expect(keys(at(5, 0), at(0, 0), only("file-ends", "hjkl"))).toBe("gg");
    expect(keys(at(0, 5), at(2, 0))).toBe("}");
    expect(keys(at(4, 5), at(2, 0))).toBe("{");
    expect(keys(at(0, 5), at(4, 0), only("go-to-line"))).toBe("5G");
    expect(keys(at(3, 0), at(6, 0), only("half-page"))).toBe("<C-d>");
    expect(keys(at(3, 0), at(0, 0), only("screen-lines"))).toBe("H");
  });

  it("searches with as little as finds the place first", () => {
    const keys = (from: Pos, to: Pos, allowed = STAGE2) => shortestMove(PROSE, from, to, allowed)?.join("");
    // "k" stands in "Okafor", "pick" and "week" too; "kn" only in "knock".
    expect(keys({ line: 0, col: 0 }, { line: 4, col: PROSE[4].indexOf("knock") }, only("search"))).toBe("/kn<CR>");
    // Round the end of the text to a place above.
    expect(keys({ line: 6, col: 0 }, { line: 0, col: PROSE[0].indexOf("parcel") }, only("search"))).toBe("/p<CR>");
    // The dot would have to be written \. and is left to those who know patterns.
    expect(shortestMove(["a b.c d", "x"], { line: 1, col: 0 }, { line: 0, col: 3 }, only("search"))).toBeNull();
    expect(shortestMove(["a b.c d", "x"], { line: 1, col: 0 }, { line: 0, col: 3 }, only("search", "search-patterns"))?.join("")).toBe("/\\.<CR>");
    expect(keys({ line: 6, col: 0 }, { line: 0, col: PROSE[0].indexOf("parcel") }, only("search-back"))).toBe("?pa<CR>");
  });

  it("repeats a jump, and comes back with a comma when F is not known", () => {
    expect(between("▮a, b, c, d", "a, b, c▮, d", only("find", "find-repeat"))).toBe("f,;;");
    expect(between("a, b▮ c", "a▮, b c, d", only("find", "find-repeat"))).toBeNull();
    expect(between("a, b▮ c, d", "a▮, b c, d", only("find", "find-repeat"))).toBe("f,,");
    expect(between("a, b▮ c, d", "a▮, b c, d", only("find", "find-repeat", "find-back"))).toBe("F,");
    expect(between("▮sum = a; b = sum;", "sum = a; b = ▮sum;", only("star"))).toBe("*");
  });

  it("has nothing to say where nothing leads", () => {
    expect(between("▮one two", "one ▮two", only("line-end"))).toBeNull();
    expect(between("one ▮two", "one ▮two")).toBe("");
    expect(shortestMove(["one"], { line: 0, col: 0 }, { line: 4, col: 0 }, ALL)).toBeNull();
    expect(shortestMove(["one"], { line: 0, col: 0 }, { line: 0, col: 3 }, ALL)).toBeNull();
    expect(shortestMove(CODE, { line: 0, col: 0 }, { line: 8, col: 30 }, only("hjkl"), 20)).toBeNull();
    // In a text longer than the window nobody knows what H would reach.
    const long = Array.from({ length: 40 }, (_, i) => `line ${i}`);
    expect(shortestMove(long, { line: 30, col: 0 }, { line: 21, col: 0 }, only("screen-lines"))).toBeNull();
  });

  const spots = (lines: readonly string[]): Pos[] => lines.flatMap((l, line) => Array.from({ length: Math.max(1, l.length) }, (_, col) => ({ line, col })));

  it.each([["stage 2", STAGE2], ["everything", ALL], ["steps only", only("hjkl")]] as const)("always lands, with commands that were met: %s", (_, allowed) => {
    const rng = createRng("lands");
    for (const lines of [CODE, PROSE]) {
      const places = spots(lines);
      for (let i = 0; i < 300; i++) {
        const from = rng.pick(places);
        const to = rng.pick(places);
        const keys = shortestMove(lines, from, to, allowed);
        expect(keys).not.toBeNull();
        const { state, events } = run(createVim({ lines, cursor: from }), formatKeys(keys!));
        expect(state.cursor).toEqual(to);
        expect([...skillsUsed(events)].filter((id) => !allowed.has(id))).toEqual([]);
      }
    }
  }, 60_000);

  it("finds nothing longer than trying every command does", () => {
    const lines = ["let a = (b, c);", "", "  sum(a, 12); b"];
    const letters = [...new Set(lines.join(""))];
    const singles = ["h", "j", "k", "l", "w", "b", "e", "W", "B", "E", "ge", "0", "^", "$", "gg", "G", "{", "}", "%", "*", "#", "H", "M", "L", "<C-d>", "<C-u>", "1G", "2G", "3G"];
    const commands = [
      ...singles.map((keys) => ({ keys, cost: keys.startsWith("<") ? 1 : /^\d/.test(keys) ? 3 : keys.length })),
      ...letters.flatMap((ch) => ["f", "t", "F", "T"].map((f) => ({ keys: f + ch, cost: 2 }))),
      ...letters.filter((ch) => !".*[~\\^$/".includes(ch)).map((ch) => ({ keys: `/${ch}<CR>`, cost: 3 })),
    ].map((c) => ({ ...c, parsed: parseKeys(c.keys) }));
    // Patterns and * are tried from the start only, and * only on a word, as the solver does.
    const fitting = (keys: string, state: VimState, first: boolean) => (first || !keys.startsWith("/")) && (!/^[*#]$/.test(keys) || /\w/.test(state.lines[state.cursor.line][state.cursor.col] ?? ""));
    for (const from of [{ line: 0, col: 4 }, { line: 2, col: 9 }, { line: 1, col: 0 }]) {
      const best = new Map<string, number>();
      const name = (s: VimState) => `${s.cursor.line},${s.cursor.col}`;
      const go = (state: VimState, spent: number) => {
        for (const c of commands) {
          if (spent + c.cost > 3 || !fitting(c.keys, state, spent === 0)) continue;
          let next = state;
          let failed = false;
          for (const key of c.parsed) {
            const pressed = press(next, key);
            next = pressed.state;
            failed ||= pressed.events.some((e) => e.type === "command" && e.failed);
          }
          if (failed || (best.get(name(next)) ?? 9) < spent + c.cost) continue;
          best.set(name(next), spent + c.cost);
          go(next, spent + c.cost);
        }
      };
      go(createVim({ lines, cursor: from }), 0);
      for (const [place, cost] of best) {
        const [line, col] = place.split(",").map(Number);
        const keys = shortestMove(lines, from, { line, col }, ALL);
        const mine = keys && (keys.length === 0 ? 0 : weigh(createVim({ lines, cursor: from }), keys));
        expect(`${JSON.stringify(from)} to ${place}: ${mine !== null && mine <= cost ? "as short" : `${keys?.join("")} costs ${mine}, not ${cost}`}`).toBe(`${JSON.stringify(from)} to ${place}: as short`);
      }
    }
  });

  it("answers in time for a text of 12 lines of 60 characters", () => {
    const line = "The quick (brown) fox jumps, over the lazy dog; twice a day.";
    const lines = Array.from({ length: 12 }, (_, i) => `${line.slice(i)}${line.slice(0, i)}`);
    const rng = createRng("time");
    const places = spots(lines);
    const times = Array.from({ length: 60 }, () => {
      const [from, to] = [rng.pick(places), rng.pick(places)];
      // The best of three: on a busy computer any one of them may have to wait for its turn.
      const tries = Array.from({ length: 3 }, () => {
        const begin = performance.now();
        shortestMove(lines, from, to, ALL);
        return performance.now() - begin;
      });
      return Math.min(...tries);
    }).sort((a, b) => a - b);
    expect(times[30]).toBeLessThan(20);
  }, 60_000);
});

describe("shortestEdit", () => {
  const edit = (from: string, to: string, allowed: ReadonlySet<string> = ALL, limit?: number) => {
    const keys = shortestEdit(from, to, allowed, limit);
    return keys && formatKeys(keys);
  };

  it("finds the change for a word, a letter, a line and the end of a line", () => {
    expect(edit("a re▮d car", "a blue car")).toBe("ciwblue<Esc>");
    expect(edit("a ▮red car", "a blue car", only("change-word"))).toBe("ciwblue<Esc>");
    expect(edit("a ▮red car", "a blue car")).toBe("cwblue<Esc>");
    expect(edit("a ▮very small car", "a small car")).toBe("dw");
    expect(edit("a ve▮ry small car", "a small car")).toBe("daw");
    expect(edit("▮hallo", "hello", only("replace-char", "hjkl"))).toBe("lre");
    expect(edit("▮helllo", "hello", only("delete-char", "hjkl"))).toBe("llx");
    expect(edit("one\n▮two\nthree", "one\nthree")).toBe("dd");
    expect(edit("▮a\nb\nc\nd\ne", "e")).toBe("4dd");
    expect(edit("two bags▮ or three", "two bags")).toBe("D");
    expect(edit("The end▮ is near", "The end of it")).toBe("C of it<Esc>");
    expect(edit("▮let a = 1", "let a = 1;")).toBe("A;<Esc>");
    expect(edit("▮milk\neggs", "milk\nbread\neggs")).toBe("obread<Esc>");
    expect(edit("mil▮k\neggs", "bread\nmilk\neggs")).toBe("Obread<Esc>");
  });

  it("finds things with names, and pairs only from inside", () => {
    expect(edit('say("he▮llo there")', 'say("bye")')).toBe('ci"bye<Esc>');
    expect(edit('▮say("hello there")', 'say("bye")')).toBe('ci"bye<Esc>');
    expect(edit("add(on▮e, two)", "add()")).toBe("di(");
    expect(edit("▮add(one, two)", "add()", only("inner-parens", "delete-move"))).toBeNull();
    expect(edit("<b>o▮ld</b>", "<b>new</b>", only("tag-object", "change-move"))).toBe("citnew<Esc>");
    expect(edit("if (a) {\n  one();\n  t▮wo();\n  three();\n}", "if (a) {\n}")).toBe("di{");
  });

  it("does not save a key with a letter that happens to stand there", () => {
    // cteblu<Esc> would leave the old e.
    expect(edit("color: ▮white;", "color: blue;", only("operate-find", "till", "change-move"))).toBe("ct;blue<Esc>");
    expect(edit("room 1▮0 to 16", "room 14 to 26", only("replace-mode"))).toBe("R4 to 26<Esc>");
    expect(edit("rec▮ieve", "receive", only("replace-mode"))).toBe("Rei<Esc>");
  });

  it("knows two commands that belong together, capitals, numbers and joining", () => {
    expect(edit("▮hte cat", "the cat")).toBe("xp");
    expect(edit("▮two\none", "one\ntwo")).toBe("ddp");
    expect(edit("▮la la\nend", "la la\nla la\nend")).toBe("yyp");
    expect(edit("▮anna is here", "Anna is here")).toBe("~");
    expect(edit("a wa▮rning", "a WARNING")).toBe("gUiw");
    expect(edit("▮width: 7px;", "width: 12px;")).toBe("5<C-a>");
    expect(edit("▮one\ntwo", "one two")).toBe("J");
    expect(edit("if (a) {\n▮go();\n}", "if (a) {\n  go();\n}")).toBe(">>");
  });

  it("types over more than one line, with the indent that Vim gives", () => {
    expect(edit("if (a) {\n  o▮ne();\n}", "if (a) {\n  one();\n  two();\n}")).toBe("otwo();<Esc>");
    expect(edit("▮a", "a\n  b\n  c", only("open-below"))).toBe("o  b<CR>c<Esc>");
  });

  it("reaches the place the goal marks", () => {
    expect(edit("▮one two three", "one ▮two three")).toBe("w");
    expect(edit("▮one two three", "two ▮three")).toBe("dww");
  });

  it("keeps to what was met, and gives up at its limit", () => {
    expect(edit("a re▮d car", "a blue car", only("delete-char"))).toBeNull();
    expect(edit("▮one two three four", "one two 3 four", ALL, 1)).toBeNull();
    // Two changes far from each other are not one.
    expect(edit("▮red cat\nsame\nred cat", "blue cat\nsame\nblue cat", only("change-word", "hjkl", "word-forward"))).toBeNull();
  });
});
