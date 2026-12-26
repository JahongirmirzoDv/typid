import { describe, expect, it } from "vitest";
import { CODE, CODE_LANGUAGES, NAMING, OPERATORS, type CodeLanguage, type CodeSnippet } from "./index";

/** The ten language ids in display order, typed here a second time, independently of index.ts. */
const IDS: CodeLanguage[] = ["javascript", "typescript", "python", "html", "css", "sql", "go", "rust", "c", "bash"];

/** Spaces per indent level. Go is written with 4 spaces where gofmt would put a tab. */
const INDENT: Record<CodeLanguage, number> = {
  javascript: 2,
  typescript: 2,
  python: 4,
  html: 2,
  css: 2,
  sql: 2,
  go: 4,
  rust: 4,
  c: 4,
  bash: 2,
};

const MIN_SNIPPETS = 20;
const MIN_LINES = 4;
const MAX_LINES = 14;
const MAX_LINE_LENGTH = 72;

/** Number of leading spaces on a line. */
function indentOf(line: string): number {
  return /^ */.exec(line)![0].length;
}

/**
 * How punctuation-heavy a piece of code is: `symbols` counts the characters
 * that are not letters, digits or whitespace; `total` counts everything that
 * is not whitespace. The density is symbols / total.
 */
function symbolLoad(code: string): { symbols: number; total: number } {
  const visible = code.replace(/\s/g, "");
  return { symbols: visible.replace(/[A-Za-z0-9]/g, "").length, total: visible.length };
}

/** Symbol density of several snippets taken together: all their symbols / all their visible characters. */
function pooledDensity(snippets: readonly CodeSnippet[]): number {
  const loads = snippets.map((s) => symbolLoad(s.code));
  const symbols = loads.reduce((sum, load) => sum + load.symbols, 0);
  const total = loads.reduce((sum, load) => sum + load.total, 0);
  return symbols / total;
}

/** "title:line" for every line of every snippet that fails `ok`. Line numbers start at 1. */
function badLines(snippets: readonly CodeSnippet[], ok: (line: string, index: number) => boolean): string[] {
  return snippets.flatMap((s) =>
    s.code.split("\n").flatMap((line, i) => (ok(line, i) ? [] : [`${s.title}:${i + 1}`])),
  );
}

/** Titles of the snippets that fail `ok`. */
function badSnippets(snippets: readonly CodeSnippet[], ok: (snippet: CodeSnippet) => boolean): string[] {
  return snippets.filter((s) => !ok(s)).map((s) => s.title);
}

/** The values that appear more than once. */
function repeated(values: readonly string[]): string[] {
  return values.filter((v, i) => values.indexOf(v) !== i);
}

type NamingStyle = "camelCase" | "PascalCase" | "snake_case" | "SCREAMING_SNAKE_CASE" | "kebab-case";

/** One pattern per naming style; each needs at least two words so the style is unmistakable. */
const STYLES: Record<NamingStyle, RegExp> = {
  camelCase: /^[a-z][a-z0-9]*(?:[A-Z][a-z0-9]*)+$/,
  PascalCase: /^(?:[A-Z][a-z0-9]+){2,}$/,
  snake_case: /^[a-z][a-z0-9]*(?:_[a-z0-9]+)+$/,
  SCREAMING_SNAKE_CASE: /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+$/,
  "kebab-case": /^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/,
};

/** Every style an identifier matches (exactly one for a well-formed entry). */
function stylesOf(name: string): NamingStyle[] {
  return (Object.keys(STYLES) as NamingStyle[]).filter((style) => STYLES[style].test(name));
}

describe("the checks themselves", () => {
  const sample = (title: string, code: string): CodeSnippet => ({ title, code });

  it("measures indentation in spaces", () => {
    expect(indentOf("return x;")).toBe(0);
    expect(indentOf("    return x;")).toBe(4);
    // Only spaces count: a tab is not indentation here, so the tab rule catches it instead.
    expect(indentOf("\treturn x;")).toBe(0);
  });

  it("counts symbols against visible characters", () => {
    // "a = b;" -> visible characters a = b ; (4); symbols = and ; (2).
    expect(symbolLoad("a = b;")).toEqual({ symbols: 2, total: 4 });
    // Line 1 "if (x) {" -> i f ( x ) {  = 6 visible, symbols ( ) { = 3.
    // Line 2 "    y();" -> y ( ) ;      = 4 visible, symbols ( ) ; = 3.
    // Line 3 "}"        -> }            = 1 visible, symbols }     = 1.
    // Together: 11 visible, 7 symbols.
    expect(symbolLoad("if (x) {\n    y();\n}")).toEqual({ symbols: 7, total: 11 });
  });

  it("pools density over several snippets", () => {
    // "ab = cd" has 1 symbol in 5 visible characters, "a = b;" has 2 in 4.
    // Together: (1 + 2) / (5 + 4) = 3 / 9.
    expect(pooledDensity([sample("one", "ab = cd"), sample("two", "a = b;")])).toBeCloseTo(3 / 9, 10);
    // On its own "a = b;" is 2 / 4 = 0.5.
    expect(pooledDensity([sample("two", "a = b;")])).toBe(0.5);
  });

  it("names the snippet and line that break a rule", () => {
    const snippets = [sample("fine", "a\nb"), sample("long", "a\nbbbb\nc")];
    // Only line 2 of "long" is more than 3 characters.
    expect(badLines(snippets, (line) => line.length <= 3)).toEqual(["long:2"]);
    expect(badSnippets(snippets, (s) => s.code.split("\n").length === 2)).toEqual(["long"]);
  });

  it("finds repeated values", () => {
    expect(repeated(["a", "b", "a", "c", "b"])).toEqual(["a", "b"]);
    expect(repeated(["a", "b", "c"])).toEqual([]);
  });

  it("tells the five naming styles apart", () => {
    expect(stylesOf("userName")).toEqual(["camelCase"]);
    expect(stylesOf("UserName")).toEqual(["PascalCase"]);
    expect(stylesOf("user_name")).toEqual(["snake_case"]);
    expect(stylesOf("USER_NAME")).toEqual(["SCREAMING_SNAKE_CASE"]);
    expect(stylesOf("user-name")).toEqual(["kebab-case"]);
    // One word has no visible style, and mixed separators belong to none.
    expect(stylesOf("user")).toEqual([]);
    expect(stylesOf("user_Name-x")).toEqual([]);
  });
});

describe("CODE", () => {
  it("lists the ten languages in display order", () => {
    expect(CODE_LANGUAGES).toEqual(IDS);
    expect(Object.keys(CODE).sort()).toEqual([...IDS].sort());
  });

  it("gives every language its usual name", () => {
    expect(IDS.map((id) => CODE[id].name)).toEqual([
      "JavaScript",
      "TypeScript",
      "Python",
      "HTML",
      "CSS",
      "SQL",
      "Go",
      "Rust",
      "C",
      "Bash",
    ]);
  });

  it("holds at least 200 snippets in all", () => {
    // 10 languages x at least 20 snippets each = at least 200.
    const total = IDS.reduce((sum, id) => sum + CODE[id].snippets.length, 0);
    expect(total).toBeGreaterThanOrEqual(200);
  });
});

describe.each(IDS)("%s snippets", (id) => {
  const snippets = CODE[id].snippets;
  const width = INDENT[id];

  it(`has at least ${MIN_SNIPPETS} snippets`, () => {
    expect(snippets.length).toBeGreaterThanOrEqual(MIN_SNIPPETS);
  });

  it("has unique, tidy titles", () => {
    const titles = snippets.map((s) => s.title);
    expect(repeated(titles)).toEqual([]);
    // A title is a short label: plain text, starts with a capital, no full stop.
    expect(titles.filter((t) => !/^[A-Z][A-Za-z0-9 ,'-]{2,39}$/.test(t) || / {2}| $/.test(t))).toEqual([]);
  });

  it("never repeats a snippet", () => {
    expect(repeated(snippets.map((s) => s.code))).toEqual([]);
  });

  it(`keeps every snippet between ${MIN_LINES} and ${MAX_LINES} lines`, () => {
    expect(
      badSnippets(snippets, (s) => {
        const count = s.code.split("\n").length;
        return count >= MIN_LINES && count <= MAX_LINES;
      }),
    ).toEqual([]);
  });

  it(`keeps every line within ${MAX_LINE_LENGTH} characters`, () => {
    expect(badLines(snippets, (line) => line.length <= MAX_LINE_LENGTH)).toEqual([]);
  });

  it("uses only printable ASCII, spaces and newlines", () => {
    // 0x20 (space) to 0x7E (~) is the printable ASCII range; split("\n") removed the newlines.
    expect(badLines(snippets, (line) => /^[\x20-\x7E]*$/.test(line))).toEqual([]);
  });

  it("has no tabs", () => {
    expect(badLines(snippets, (line) => !line.includes("\t"))).toEqual([]);
  });

  it("has no trailing spaces", () => {
    expect(badLines(snippets, (line) => !line.endsWith(" "))).toEqual([]);
  });

  it("has no blank lines, so none at the start or end either", () => {
    expect(badLines(snippets, (line) => line.trim() !== "")).toEqual([]);
  });

  it("separates words with single spaces after the indentation", () => {
    // Lets a snippet be split into words on " " with no empty words.
    expect(badLines(snippets, (line) => !line.trimStart().includes("  "))).toEqual([]);
  });

  it(`indents by multiples of ${width} spaces and starts at the left edge`, () => {
    expect(badLines(snippets, (line) => indentOf(line) % width === 0)).toEqual([]);
    expect(badSnippets(snippets, (s) => indentOf(s.code) === 0)).toEqual([]);
  });

  it("runs from few symbols to dense punctuation", () => {
    // Easier means fewer symbols to type: the count never goes down along the list.
    const counts = snippets.map((s) => symbolLoad(s.code).symbols);
    expect(snippets.filter((_, i) => i > 0 && counts[i] < counts[i - 1]).map((s) => s.title)).toEqual([]);
    // Harder also means denser: the last five snippets beat the first five.
    expect(pooledDensity(snippets.slice(-5))).toBeGreaterThan(pooledDensity(snippets.slice(0, 5)));
  });
});

describe("OPERATORS", () => {
  it("has about 60 groups, none repeated", () => {
    expect(OPERATORS.length).toBeGreaterThanOrEqual(55);
    expect(OPERATORS.length).toBeLessThanOrEqual(65);
    expect(repeated(OPERATORS)).toEqual([]);
  });

  it("includes the groups programmers type most", () => {
    const expected = ["=>", "===", "!=", "&&", "||", "++", "->", "::", "{}", "[]", "()", "</>", "/* */"];
    expect(expected.filter((op) => !OPERATORS.includes(op))).toEqual([]);
  });

  it("is made of short runs of symbols only", () => {
    // 1 to 8 characters, starting and ending with a symbol; inside, symbols and single spaces.
    // The symbol ranges are !-/ (0x21-0x2F), :-@ (0x3A-0x40), [-` (0x5B-0x60) and {-~ (0x7B-0x7E).
    const symbol = "[!-/:-@\\[-`{-~]";
    const shape = new RegExp(`^${symbol}(?:(?: |${symbol})*${symbol})?$`);
    expect(OPERATORS.filter((op) => op.length > 8 || !shape.test(op) || op.includes("  "))).toEqual([]);
  });
});

describe("NAMING", () => {
  it("has about 60 identifiers, none repeated", () => {
    expect(NAMING.length).toBeGreaterThanOrEqual(55);
    expect(NAMING.length).toBeLessThanOrEqual(65);
    expect(repeated(NAMING)).toEqual([]);
  });

  it("writes every identifier in exactly one style", () => {
    expect(NAMING.filter((name) => stylesOf(name).length !== 1)).toEqual([]);
  });

  it("covers all five styles with at least 10 identifiers each", () => {
    const counts = Object.fromEntries((Object.keys(STYLES) as NamingStyle[]).map((style) => [style, 0]));
    for (const name of NAMING) {
      for (const style of stylesOf(name)) counts[style] += 1;
    }
    expect(Object.entries(counts).filter(([, count]) => count < 10)).toEqual([]);
  });
});
