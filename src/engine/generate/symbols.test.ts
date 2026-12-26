import { describe, expect, it } from "vitest";
import { createRng } from "../rng";
import {
  attachSymbol,
  bracketPairs,
  emails,
  EXAMPLE_DOMAINS,
  mathExpressions,
  shiftedPairs,
  symbolDrill,
  urls,
} from "./symbols";

/**
 * Works out a sum written with whole numbers, + - * / ^ and brackets, with the
 * usual order: brackets, then powers, then * and /, then + and -.
 */
function evaluate(src: string): number {
  const s = src.replace(/\s+/g, "");
  let i = 0;
  const atom = (): number => {
    if (s[i] === "(") {
      i++;
      const v = sum();
      i++; // the closing bracket
      return v;
    }
    const start = i;
    while (i < s.length && /\d/.test(s[i])) i++;
    if (start === i) throw new Error(`number expected at ${i} in "${src}"`);
    return Number(s.slice(start, i));
  };
  const power = (): number => {
    const base = atom();
    if (s[i] === "^") {
      i++;
      return base ** power();
    }
    return base;
  };
  const product = (): number => {
    let v = power();
    while (s[i] === "*" || s[i] === "/") {
      const op = s[i++];
      const r = power();
      v = op === "*" ? v * r : v / r;
    }
    return v;
  };
  const sum = (): number => {
    let v = product();
    while (s[i] === "+" || s[i] === "-") {
      const op = s[i++];
      const r = product();
      v = op === "+" ? v + r : v - r;
    }
    return v;
  };
  const v = sum();
  if (i !== s.length) throw new Error(`unexpected "${s[i]}" in "${src}"`);
  return v;
}

describe("the evaluator used by these tests", () => {
  it("follows the usual order of operations", () => {
    // 4 * 2 first, then 3 + 8.
    expect(evaluate("3 + 4 * 2")).toBe(11);
    expect(evaluate("(3 + 4) * 2")).toBe(14);
    expect(evaluate("20 / 4 - 3")).toBe(2);
    expect(evaluate("2 * 3^2")).toBe(18);
  });
});

describe("emails", () => {
  const out = emails(createRng(1), 300);

  it("gives the same addresses for the same seed", () => {
    expect(emails(createRng("e"), 30)).toEqual(emails(createRng("e"), 30));
    expect(emails(createRng("e"), 30)).not.toEqual(emails(createRng("f"), 30));
  });

  it("returns the requested number of addresses", () => {
    expect(out).toHaveLength(300);
    expect(emails(createRng(1), 0)).toEqual([]);
  });

  it("writes a made-up name at a reserved example domain", () => {
    for (const e of out) expect(e).toMatch(/^[a-z]+([._-]?[a-z]+)*\d{0,2}@example\.(com|org|net)$/);
  });

  it("uses all three reserved domains and many different names", () => {
    expect(new Set(out.map((e) => e.split("@")[1]))).toEqual(new Set(["example.com", "example.org", "example.net"]));
    expect(new Set(out.map((e) => e.split("@")[0])).size).toBeGreaterThan(100);
  });
});

describe("EXAMPLE_DOMAINS", () => {
  it("lists only domains reserved for examples", () => {
    expect([...EXAMPLE_DOMAINS].sort()).toEqual(["example.com", "example.net", "example.org"]);
  });
});

describe("urls", () => {
  const out = urls(createRng(2), 300);

  it("gives the same addresses for the same seed", () => {
    expect(urls(createRng("u"), 30)).toEqual(urls(createRng("u"), 30));
    expect(urls(createRng("u"), 30)).not.toEqual(urls(createRng("v"), 30));
  });

  it("returns the requested number of addresses", () => {
    expect(out).toHaveLength(300);
    expect(urls(createRng(2), 0)).toEqual([]);
  });

  it("writes well-formed web addresses on the reserved example domains", () => {
    for (const u of out) {
      expect(u).toMatch(/^https?:\/\/[!-~]+$/);
      const parsed = new URL(u);
      expect(parsed.hostname).toMatch(/^(www\.)?example\.(com|org|net)$/);
      // Nothing needed escaping: the parser hands back what was written.
      expect([u, `${u}/`]).toContain(parsed.href);
    }
  });

  it("varies the shape: paths, pages, queries and fragments", () => {
    expect(out.some((u) => /example\.[a-z]+$/.test(u))).toBe(true);
    expect(out.some((u) => /example\.[a-z]+\/[a-z-]+\/[a-z-]+/.test(u))).toBe(true);
    expect(out.some((u) => u.includes(".html"))).toBe(true);
    expect(out.some((u) => u.includes("?") && u.includes("="))).toBe(true);
    expect(out.some((u) => u.includes("#"))).toBe(true);
    expect(out.some((u) => u.startsWith("http://"))).toBe(true);
    expect(out.some((u) => u.includes("www."))).toBe(true);
  });
});

describe("mathExpressions", () => {
  const out = mathExpressions(createRng(3), 600);

  it("gives the same sums for the same seed", () => {
    expect(mathExpressions(createRng("m"), 30)).toEqual(mathExpressions(createRng("m"), 30));
    expect(mathExpressions(createRng("m"), 30)).not.toEqual(mathExpressions(createRng("n"), 30));
  });

  it("returns the requested number of sums", () => {
    expect(out).toHaveLength(600);
    expect(mathExpressions(createRng(3), 0)).toEqual([]);
  });

  it("uses only digits, spaces and maths symbols", () => {
    for (const e of out) {
      expect(e).toMatch(/^[0-9 +\-*/^()=<>]+$/);
      expect(e).toBe(e.trim());
      expect(e).not.toMatch(/ {2}/);
    }
  });

  it("is always true", () => {
    for (const e of out) {
      const m = /^(.+) (=|<|>) (.+)$/.exec(e);
      expect(m, e).not.toBeNull();
      const [, left, op, right] = m!;
      const l = evaluate(left);
      const r = evaluate(right);
      if (op === "=") expect(l, e).toBe(r);
      if (op === "<") expect(l, e).toBeLessThan(r);
      if (op === ">") expect(l, e).toBeGreaterThan(r);
    }
  });

  it("sticks to whole numbers that are not negative", () => {
    for (const e of out) {
      const answer = evaluate(e.split(/ [=<>] /)[1]);
      expect(Number.isInteger(answer)).toBe(true);
      expect(answer).toBeGreaterThanOrEqual(0);
    }
  });

  it("uses every operator, brackets and comparisons", () => {
    for (const ch of ["+", "-", "*", "/", "^", "(", ")", "=", "<", ">"]) {
      expect(out.some((e) => e.includes(ch)), ch).toBe(true);
    }
    // The shape of the example in the brief: (3 + 4) * 2 = 14.
    expect(out.some((e) => /^\(\d+ \+ \d+\) \* \d+ = \d+$/.test(e))).toBe(true);
  });
});

describe("bracketPairs", () => {
  const CLOSER: Record<string, string> = { "(": ")", "[": "]", "{": "}", "<": ">" };

  /** True when every bracket is closed by its partner, in the right order. */
  function balanced(s: string): boolean {
    const stack: string[] = [];
    for (const ch of s) {
      if (CLOSER[ch]) stack.push(CLOSER[ch]);
      else if (Object.values(CLOSER).includes(ch) && stack.pop() !== ch) return false;
    }
    return stack.length === 0;
  }

  const out = bracketPairs(createRng(4), 400);

  it("gives the same pairs for the same seed", () => {
    expect(bracketPairs(createRng("b"), 30)).toEqual(bracketPairs(createRng("b"), 30));
    expect(bracketPairs(createRng("b"), 30)).not.toEqual(bracketPairs(createRng("c"), 30));
  });

  it("returns the requested number of pairs", () => {
    expect(out).toHaveLength(400);
    expect(bracketPairs(createRng(4), 0)).toEqual([]);
  });

  it("wraps something short in round, square or curly brackets", () => {
    for (const p of out) {
      expect(p).toMatch(/^[([{][a-z0-9()[\]{}]*[)\]}]$/);
      expect(p.length).toBeLessThanOrEqual(8);
      expect(balanced(p)).toBe(true);
      expect(CLOSER[p[0]]).toBe(p[p.length - 1]);
    }
  });

  it("uses all three kinds, about equally", () => {
    // 400 pairs over three kinds: 133 each on average, deviation sqrt(400 * 1/3 * 2/3) = 9.
    for (const open of ["(", "[", "{"]) {
      const n = out.filter((p) => p[0] === open).length;
      expect(n).toBeGreaterThan(90);
      expect(n).toBeLessThan(180);
    }
  });

  it("includes single letters, empty pairs and nested pairs", () => {
    expect(out.some((p) => /^.[a-z].$/.test(p))).toBe(true);
    expect(out.some((p) => p.length === 2)).toBe(true);
    expect(out.some((p) => /^[([{][([{]/.test(p))).toBe(true);
  });

  it("can be limited to the brackets learned so far", () => {
    const angle = bracketPairs(createRng(5), 100, ["<>", "[]"]);
    for (const p of angle) {
      expect(p).toMatch(/^[<[][a-z0-9<>[\]]*[>\]]$/);
      expect(balanced(p)).toBe(true);
    }
    for (const p of bracketPairs(createRng(5), 50, ["()"])) expect(p).toMatch(/^\([a-z0-9]*\)$/);
    expect(bracketPairs(createRng(5), 5, [])).toEqual([]);
  });
});

describe("symbolDrill", () => {
  const symbols = ["@", "#", "$"];
  const out = symbolDrill(symbols, createRng(6), 300);

  it("gives the same groups for the same seed", () => {
    expect(symbolDrill(symbols, createRng("s"), 30)).toEqual(symbolDrill(symbols, createRng("s"), 30));
    expect(symbolDrill(symbols, createRng("s"), 30)).not.toEqual(symbolDrill(symbols, createRng("t"), 30));
  });

  it("returns the requested number of short groups", () => {
    expect(out).toHaveLength(300);
    for (const g of out) {
      expect(g.length).toBeGreaterThanOrEqual(3);
      expect(g.length).toBeLessThanOrEqual(4);
    }
    expect(symbolDrill(symbols, createRng(6), 0)).toEqual([]);
  });

  it("mixes the given symbols with lower-case letters", () => {
    for (const g of out) {
      expect(g).toMatch(/^[a-z@#$]+$/);
      expect(g).toMatch(/[@#$]/);
      expect(g).toMatch(/[a-z]/);
    }
  });

  it("gives every symbol an equal share of the groups", () => {
    // Each group is built round one symbol, taken in turn: 300 / 3 = 100 each at least.
    for (const s of symbols) expect(out.filter((g) => g.includes(s)).length).toBeGreaterThanOrEqual(100);
  });

  it("can be limited to the letters learned so far", () => {
    for (const g of symbolDrill(symbols, createRng(7), 100, { letters: ["f", "j"] })) expect(g).toMatch(/^[fj@#$]+$/);
  });

  it("works with a single symbol", () => {
    for (const g of symbolDrill(["%"], createRng(8), 50)) {
      expect(g).toMatch(/^[a-z%]{3,4}$/);
      expect(g).toContain("%");
    }
  });

  it("returns nothing without symbols", () => {
    expect(symbolDrill([], createRng(1), 5)).toEqual([]);
  });
});

describe("shiftedPairs", () => {
  const pairs: [string, string][] = [["1", "!"], ["2", "@"], ["3", "#"]];
  const out = shiftedPairs(pairs, createRng(9), 300);

  it("gives the same groups for the same seed", () => {
    expect(shiftedPairs(pairs, createRng("p"), 30)).toEqual(shiftedPairs(pairs, createRng("p"), 30));
    expect(shiftedPairs(pairs, createRng("p"), 30)).not.toEqual(shiftedPairs(pairs, createRng("q"), 30));
  });

  it("returns the requested number of groups", () => {
    expect(out).toHaveLength(300);
    expect(shiftedPairs(pairs, createRng(9), 0)).toEqual([]);
    expect(shiftedPairs([], createRng(9), 5)).toEqual([]);
  });

  it("builds each group from both characters of one key", () => {
    for (const g of out) {
      expect(g.length).toBeGreaterThanOrEqual(2);
      expect(g.length).toBeLessThanOrEqual(4);
      const pair = pairs.find(([plain]) => g.includes(plain));
      expect(pair, g).toBeDefined();
      const [plain, shifted] = pair!;
      expect(g).toContain(shifted);
      for (const ch of g) expect([plain, shifted]).toContain(ch);
    }
  });

  it("gives every key an equal share", () => {
    // 300 groups over three keys, taken in turn: exactly 100 each.
    for (const [plain] of pairs) expect(out.filter((g) => g.includes(plain))).toHaveLength(100);
  });

  it("starts with the plain character about as often as with the shifted one", () => {
    // Half of 300 = 150, deviation sqrt(300 / 4) = 9.
    const plainFirst = out.filter((g) => pairs.some(([plain]) => g[0] === plain)).length;
    expect(plainFirst).toBeGreaterThan(110);
    expect(plainFirst).toBeLessThan(190);
  });
});

describe("attachSymbol", () => {
  it("puts sentence punctuation after the word", () => {
    for (const mark of [",", ".", ";", ":", "?", "!", "%"]) expect(attachSymbol("sad", mark)).toBe(`sad${mark}`);
  });

  it("wraps the word in quotes", () => {
    expect(attachSymbol("sad", '"')).toBe('"sad"');
    expect(attachSymbol("sad", "'")).toBe("'sad'");
    expect(attachSymbol("sad", "`")).toBe("`sad`");
  });

  it("wraps the word in a bracket and its partner, whichever one is given", () => {
    expect(attachSymbol("sad", "(")).toBe("(sad)");
    expect(attachSymbol("sad", ")")).toBe("(sad)");
    expect(attachSymbol("sad", "[")).toBe("[sad]");
    expect(attachSymbol("sad", "}")).toBe("{sad}");
    expect(attachSymbol("sad", "<")).toBe("<sad>");
  });

  it("leaves the partner bracket off when it has not been learned", () => {
    expect(attachSymbol("sad", "(", { allowed: new Set("asd(") })).toBe("(sad");
    expect(attachSymbol("sad", ")", { allowed: new Set("asd)") })).toBe("sad)");
    expect(attachSymbol("sad", "(", { allowed: new Set("asd()") })).toBe("(sad)");
  });

  it("joins two words with a hyphen, slash or underscore", () => {
    expect(attachSymbol("well", "-", { partner: "made" })).toBe("well-made");
    expect(attachSymbol("and", "/", { partner: "or" })).toBe("and/or");
    expect(attachSymbol("my", "_", { partner: "file" })).toBe("my_file");
    // With no second word the first is used twice.
    expect(attachSymbol("so", "-")).toBe("so-so");
  });

  it("puts @, # and $ in front", () => {
    expect(attachSymbol("sad", "@")).toBe("@sad");
    expect(attachSymbol("sad", "#")).toBe("#sad");
    expect(attachSymbol("sad", "$")).toBe("$sad");
  });

  it("puts anything else after the word", () => {
    expect(attachSymbol("sad", "7")).toBe("sad7");
  });
});
