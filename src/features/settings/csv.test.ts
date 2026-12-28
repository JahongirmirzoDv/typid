import { describe, expect, it } from "vitest";
import { CSV_COLUMNS, csvCell, localStamp, resultsFileName, resultsToCsv, type CsvResult } from "./csv";

const row = (patch: Partial<CsvResult> = {}): CsvResult => ({
  at: 0,
  kind: "test",
  mode: "time-30",
  wpm: 52.4,
  raw: 55,
  accuracy: 96.67,
  consistency: 71.2,
  durationMs: 30_000,
  ...patch,
});
const stamp = (at: number) => `T${at}`;

describe("csvCell", () => {
  it("leaves plain text and numbers alone", () => {
    expect(csvCell("time-30")).toBe("time-30");
    expect(csvCell(52.4)).toBe("52.4");
    expect(csvCell(0)).toBe("0");
  });

  it("rounds numbers to two decimals", () => {
    // 52.456 -> 52.46; 96.6666 -> 96.67; 40.004 -> 40
    expect(csvCell(52.456)).toBe("52.46");
    expect(csvCell(96.6666)).toBe("96.67");
    expect(csvCell(40.004)).toBe("40");
  });

  it("writes nothing for a missing or impossible number", () => {
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
    expect(csvCell(Number.NaN)).toBe("");
    expect(csvCell(Number.POSITIVE_INFINITY)).toBe("");
  });

  it("quotes text holding a comma, a quote or a line break, doubling the quotes", () => {
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("two\nlines")).toBe('"two\nlines"');
    expect(csvCell("two\r\nlines")).toBe('"two\r\nlines"');
  });

  it("keeps leading and trailing spaces by quoting", () => {
    expect(csvCell(" padded ")).toBe('" padded "');
  });

  it("stops a spreadsheet from running text as a formula", () => {
    expect(csvCell("=SUM(A1:A9)")).toBe("'=SUM(A1:A9)");
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell("-1")).toBe("'-1");
    expect(csvCell("@cmd")).toBe("'@cmd");
    expect(csvCell('=1,"x"')).toBe('"\'=1,""x"""');
  });
});

describe("localStamp", () => {
  it("writes local date and time with leading zeros", () => {
    expect(localStamp(new Date(2026, 0, 5, 9, 7, 3).getTime())).toBe("2026-01-05 09:07:03");
    expect(localStamp(new Date(2026, 11, 26, 23, 59, 59).getTime())).toBe("2026-12-26 23:59:59");
  });
});

describe("resultsToCsv", () => {
  it("starts with the column names", () => {
    expect(CSV_COLUMNS).toEqual(["date", "kind", "mode", "wpm", "raw", "accuracy", "consistency", "seconds"]);
    expect(resultsToCsv([], stamp)).toBe("date,kind,mode,wpm,raw,accuracy,consistency,seconds\r\n");
  });

  it("writes one line per result, each ending in CRLF", () => {
    const csv = resultsToCsv([row({ at: 1 }), row({ at: 2, kind: "lesson", mode: "home-row-1", wpm: 18, raw: 20.5 })], stamp);
    expect(csv.split("\r\n")).toEqual([
      "date,kind,mode,wpm,raw,accuracy,consistency,seconds",
      "T1,test,time-30,52.4,55,96.67,71.2,30",
      "T2,lesson,home-row-1,18,20.5,96.67,71.2,30",
      "",
    ]);
  });

  it("turns the length into seconds", () => {
    // 12 340 ms = 12.34 s; 61 500 ms = 61.5 s
    expect(resultsToCsv([row({ durationMs: 12_340 })], stamp)).toContain(",12.34\r\n");
    expect(resultsToCsv([row({ durationMs: 61_500 })], stamp)).toContain(",61.5\r\n");
  });

  it("leaves consistency empty when a run was too short to have one", () => {
    expect(resultsToCsv([row({ consistency: null })], stamp)).toContain("T0,test,time-30,52.4,55,96.67,,30\r\n");
  });

  it("leaves accuracy empty for free writing, which has no text to check", () => {
    expect(resultsToCsv([row({ mode: "zen", accuracy: 100 })], stamp)).toContain("T0,test,zen,52.4,55,,71.2,30\r\n");
    expect(resultsToCsv([row({ kind: "practice", mode: "practice-your-words", accuracy: 100 })], stamp)).toContain(",55,,71.2,");
  });

  it("quotes a mode name that would break the columns", () => {
    const csv = resultsToCsv([row({ mode: 'my "own", text' })], stamp);
    expect(csv).toContain('T0,test,"my ""own"", text",52.4,');
  });

  it("uses local time when no clock is given", () => {
    const at = new Date(2026, 5, 1, 8, 0, 0).getTime();
    expect(resultsToCsv([row({ at })])).toContain("2026-06-01 08:00:00,test,");
  });
});

describe("resultsFileName", () => {
  it("names the file after the day", () => {
    expect(resultsFileName("2026-12-26")).toBe("typid-results-2026-12-26.csv");
  });
});
