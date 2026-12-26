import { describe, expect, it } from "vitest";
import { createRng, type Rng } from "../rng";
import { dates, measures, numberOfDigits, numpadSequences, phoneLike, plainNumbers, prices, times } from "./numbers";

const ASCII = /^[\x20-\x7E]+$/;

const GENERATORS: Record<string, (rng: Rng, count: number) => string[]> = {
  plainNumbers,
  dates,
  times,
  prices,
  phoneLike,
  measures,
  numpadSequences,
};

describe.each(Object.entries(GENERATORS))("%s", (_name, generate) => {
  it("gives the same items for the same seed", () => {
    expect(generate(createRng("n"), 40)).toEqual(generate(createRng("n"), 40));
    expect(generate(createRng("n"), 40)).not.toEqual(generate(createRng("o"), 40));
  });

  it("returns the requested number of items", () => {
    expect(generate(createRng(1), 25)).toHaveLength(25);
    expect(generate(createRng(1), 0)).toEqual([]);
  });

  it("returns printable ASCII with no stray spaces", () => {
    for (const s of generate(createRng(2), 300)) {
      expect(s).toMatch(ASCII);
      expect(s).toBe(s.trim());
      expect(s).not.toMatch(/ {2}/);
    }
  });
});

describe("numberOfDigits", () => {
  it("returns exactly that many digits, with no leading zero", () => {
    const rng = createRng(1);
    for (let i = 0; i < 300; i++) {
      expect(numberOfDigits(rng, 2)).toMatch(/^[1-9]\d$/);
      expect(numberOfDigits(rng, 4)).toMatch(/^[1-9]\d{3}$/);
    }
  });

  it("lets a one-digit number be any digit, zero included", () => {
    const rng = createRng(2);
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) seen.add(numberOfDigits(rng, 1));
    expect([...seen].sort()).toEqual(["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"]);
  });
});

describe("plainNumbers", () => {
  const out = plainNumbers(createRng(3), 500);

  it("returns numbers of one to five digits", () => {
    for (const n of out) expect(n).toMatch(/^\d{1,5}$/);
    expect(new Set(out.map((n) => n.length))).toEqual(new Set([1, 2, 3, 4, 5]));
  });

  it("has no leading zero on numbers longer than one digit", () => {
    for (const n of out) if (n.length > 1) expect(n[0]).not.toBe("0");
  });
});

describe("dates", () => {
  const out = dates(createRng(4), 600);
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  /** Days in each month of a year that is not a leap year, so 29 February never appears. */
  const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const numeric = out.filter((d) => d.includes("/"));
  const written = out.filter((d) => !d.includes("/"));

  it("writes about half as 12/05/2024 and half as 3 March 1998", () => {
    for (const d of numeric) expect(d).toMatch(/^\d\d\/\d\d\/\d{4}$/);
    for (const d of written) expect(d).toMatch(/^[1-9]\d? [A-Z][a-z]+ \d{4}$/);
    // 600 dates, each form with probability 1/2: 300 each, deviation sqrt(600/4) = 12.
    expect(numeric.length).toBeGreaterThan(240);
    expect(numeric.length).toBeLessThan(360);
  });

  it("only writes days that exist, day first", () => {
    for (const d of numeric) {
      const [day, month, year] = d.split("/").map(Number);
      expect(month).toBeGreaterThanOrEqual(1);
      expect(month).toBeLessThanOrEqual(12);
      expect(day).toBeGreaterThanOrEqual(1);
      expect(day).toBeLessThanOrEqual(DAYS[month - 1]);
      expect(year).toBeGreaterThanOrEqual(1950);
      expect(year).toBeLessThanOrEqual(2039);
    }
    for (const d of written) {
      const [day, month, year] = d.split(" ");
      expect(MONTHS).toContain(month);
      expect(Number(day)).toBeGreaterThanOrEqual(1);
      expect(Number(day)).toBeLessThanOrEqual(DAYS[MONTHS.indexOf(month)]);
      expect(Number(year)).toBeGreaterThanOrEqual(1950);
      expect(Number(year)).toBeLessThanOrEqual(2039);
    }
  });

  it("uses every month", () => {
    expect(new Set(written.map((d) => d.split(" ")[1])).size).toBe(12);
    expect(new Set(numeric.map((d) => d.split("/")[1])).size).toBe(12);
  });
});

describe("times", () => {
  const out = times(createRng(5), 500);

  it("writes 24-hour times such as 7:45 and 18:30", () => {
    for (const t of out) expect(t).toMatch(/^(\d|1\d|2[0-3]):[0-5]\d$/);
  });

  it("covers mornings and evenings", () => {
    const hours = out.map((t) => Number(t.split(":")[0]));
    expect(Math.min(...hours)).toBe(0);
    expect(Math.max(...hours)).toBe(23);
  });
});

describe("prices", () => {
  const out = prices(createRng(6), 500);
  /** 1250 -> "1,250": a comma before every group of three digits. */
  const grouped = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

  it("writes dollars and two-digit cents", () => {
    for (const p of out) expect(p).toMatch(/^\$\d{1,3}(,\d{3})*\.\d\d$/);
  });

  it("groups thousands with commas and has no leading zero", () => {
    for (const p of out) {
      const dollars = p.slice(1, p.indexOf("."));
      const value = Number(dollars.replace(/,/g, ""));
      expect(value).toBeGreaterThanOrEqual(1);
      expect(dollars).toBe(grouped(value));
    }
  });

  it("mixes small prices with ones in the thousands", () => {
    expect(out.some((p) => p.includes(","))).toBe(true);
    expect(out.some((p) => /^\$\d\.\d\d$/.test(p))).toBe(true);
  });
});

describe("phoneLike", () => {
  it("uses the 555-01xx numbers set aside for stories and examples", () => {
    const out = phoneLike(createRng(7), 300);
    for (const p of out) expect(p).toMatch(/^555-01\d\d$/);
    expect(new Set(out).size).toBeGreaterThan(50);
  });
});

describe("measures", () => {
  const out = measures(createRng(8), 500);
  const percents = out.filter((m) => m.endsWith("%"));
  const units = out.filter((m) => !m.endsWith("%"));

  it("writes percentages from 0% to 100%", () => {
    expect(percents.length).toBeGreaterThan(150);
    for (const p of percents) {
      expect(p).toMatch(/^(\d|[1-9]\d|100)%$/);
    }
  });

  it("writes a number, a space and a unit", () => {
    expect(units.length).toBeGreaterThan(150);
    for (const m of units) expect(m).toMatch(/^(\d|[1-9]\d{1,2})(\.\d)? (kg|g|km|m|cm|mm|ml|mph|lb|oz|ft)$/);
    expect(units.some((m) => m.includes("."))).toBe(true);
    expect(units.some((m) => !m.includes("."))).toBe(true);
  });
});

describe("numpadSequences", () => {
  const out = numpadSequences(createRng(9), 600);

  it("uses only number-pad keys", () => {
    for (const s of out) expect(s).toMatch(/^[0-9.+\-*/]+$/);
  });

  it("uses every operator and the decimal point", () => {
    const all = out.join(" ");
    for (const ch of ["+", "-", "*", "/", "."]) expect(all).toContain(ch);
  });

  it("is made of whole or decimal numbers joined by single operators", () => {
    // A number is digits with at most one decimal part: 456, 7.25.
    for (const s of out) expect(s).toMatch(/^\d+(\.\d+)?([+\-*/]\d+(\.\d+)?)*$/);
  });

  it("never writes a leading zero or divides by zero", () => {
    for (const s of out) {
      for (const n of s.split(/[+\-*/]/)) {
        expect(n).not.toMatch(/^0\d/);
        expect(Number(n)).toBeGreaterThan(0);
      }
    }
  });

  it("includes plain numbers as well as sums", () => {
    expect(out.some((s) => /^\d+$/.test(s))).toBe(true);
    expect(out.some((s) => /[+\-*/].*[+\-*/]/.test(s))).toBe(true);
  });
});
