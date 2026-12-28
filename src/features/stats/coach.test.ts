import { describe, expect, it } from "vitest";
import type { KeyStat } from "@/engine/adaptive";
import type { ResultRow } from "@/store/db";
import { coach, type CoachInput } from "./coach";
import { LINKS } from "./links";

const DAY = 86_400_000;
const MIN = 60_000;
const NOW = Date.UTC(2026, 11, 26, 12);
const TODAY = "2026-12-26";

type Row = CoachInput["results"][number];

function test(daysAgo: number, wpm: number, patch: Partial<ResultRow> = {}): Row {
  return {
    kind: "test",
    mode: "time-30",
    at: NOW - daysAgo * DAY,
    wpm,
    accuracy: 97,
    info: { tier: "1k", punctuation: true },
    ...patch,
  };
}

/** `count` tests spread over the days `from`…`to` ago (to < from), all at `wpm`. */
function spread(count: number, from: number, to: number, wpm: number, patch: Partial<ResultRow> = {}): Row[] {
  return Array.from({ length: count }, (_, i) => test(from - ((from - to) * i) / Math.max(1, count - 1), wpm, patch));
}

/** Eight tests three to four weeks ago and eight in the last two weeks. */
function fourWeeks(earlierWpm: number, recentWpm: number, patch: Partial<ResultRow> = {}): Row[] {
  return [...spread(8, 27, 15, earlierWpm, patch), ...spread(8, 13, 0.5, recentWpm, patch)];
}

function input(results: Row[], extra: Partial<CoachInput> = {}): CoachInput {
  return { now: NOW, today: TODAY, results, keyStats: {}, days: [], ...extra };
}

const stat = (n: number, emaMs: number): KeyStat => ({ n, emaMs, emaErr: 0.01, lastSeen: NOW });

describe("coach: before there is anything to compare", () => {
  it("asks a new visitor to take a test", () => {
    const advice = coach(input([]));
    expect(advice.state).toBe("start");
    expect(advice.action?.href).toBe(LINKS.test);
    expect(advice.tests).toBe(0);
  });

  it("ignores tests older than four weeks, failed tests and other kinds of run", () => {
    const advice = coach(
      input([
        ...spread(20, 60, 30, 40),
        test(3, 40, { failed: true }),
        test(2, 40, { kind: "practice" }),
        test(1, 40, { kind: "lesson" }),
      ]),
    );
    expect(advice.tests).toBe(0);
    expect(advice.state).toBe("start");
  });
});

describe("coach: plateau", () => {
  it("names a plateau when two weeks match the two before, within 2 wpm, over 15 tests", () => {
    const advice = coach(input(fourWeeks(45, 46)));
    expect(advice.state).toBe("plateau");
    expect(advice.tests).toBe(16);
    expect(advice.earlierWpm).toBe(45);
    expect(advice.recentWpm).toBe(46);
    expect(advice.title).toBe("You have reached a plateau");
    expect(advice.body).toContain("near 46 wpm");
  });

  it("counts exactly 2 wpm apart as a plateau, and a little more as progress", () => {
    expect(coach(input(fourWeeks(44, 46))).state).toBe("plateau");
    expect(coach(input(fourWeeks(44, 46.1))).state).toBe("improving");
    expect(coach(input(fourWeeks(46, 44))).state).toBe("plateau");
    expect(coach(input(fourWeeks(46.1, 44))).state).toBe("dip");
  });

  it("needs at least 15 tests", () => {
    // 7 + 7 = 14 tests at the same speed: not enough to call it a plateau.
    const advice = coach(input([...spread(7, 27, 15, 45), ...spread(7, 13, 1, 45)]));
    expect(advice.tests).toBe(14);
    expect(advice.state).toBe("steady");
  });

  it("needs tests in both halves", () => {
    // 15 tests, but only two of them in the earlier two weeks.
    const advice = coach(input([...spread(2, 27, 15, 45), ...spread(13, 13, 1, 45)]));
    expect(advice.state).toBe("steady");
  });

  it("first looks at accuracy: under 95% means slow down and correct every slip", () => {
    const advice = coach(input(fourWeeks(45, 46, { accuracy: 92 })));
    expect(advice.cause).toBe("accuracy");
    expect(advice.body).toContain("92%");
    expect(advice.body).toContain("Slow down");
    expect(advice.action).toEqual({ label: "Practise with must-correct", href: LINKS.mustCorrect });
  });

  it("judges accuracy on the last two weeks only", () => {
    const rows = [...spread(8, 27, 15, 45, { accuracy: 80 }), ...spread(8, 13, 0.5, 46, { accuracy: 97 })];
    expect(coach(input(rows)).cause).not.toBe("accuracy");
  });

  it("then at the word list: always the top 200 means move up", () => {
    const advice = coach(input(fourWeeks(45, 46, { info: { tier: "200", punctuation: true } })));
    expect(advice.cause).toBe("wordList");
    expect(advice.body).toContain("200 most common words");
    expect(advice.action?.href).toBe(LINKS.test);
  });

  it("does not blame the word list when a bigger one was used even once", () => {
    const rows = fourWeeks(45, 46, { info: { tier: "200", punctuation: true } });
    rows[3] = test(20, 45, { info: { tier: "5k", punctuation: true } });
    expect(coach(input(rows)).cause).not.toBe("wordList");
  });

  it("then at punctuation: none in four weeks means add punctuation and quotes", () => {
    const advice = coach(input(fourWeeks(45, 46, { info: { tier: "1k", punctuation: false } })));
    expect(advice.cause).toBe("punctuation");
    expect(advice.body).toContain("punctuation");
    expect(advice.body).toContain("quotes");
  });

  it("counts a quote, or a practice run on punctuation, as punctuation practice", () => {
    const plain = fourWeeks(45, 46, { info: { tier: "1k", punctuation: false } });
    expect(coach(input([...plain, test(2, 45, { mode: "quote-short", info: {} })])).cause).not.toBe("punctuation");
    expect(coach(input([...plain, test(2, 45, { kind: "practice", mode: "punctuation", info: {} })])).cause).not.toBe(
      "punctuation",
    );
  });

  it("does not take a Vim unit for punctuation practice: \"vim-quotes\" is about text inside quotes", () => {
    const plain = fourWeeks(45, 46, { info: { tier: "1k", punctuation: false } });
    const vim = test(2, 0, { kind: "vim", mode: "vim-quotes", info: { unit: "vim-quotes", right: 7, total: 8 } });
    expect(coach(input([...plain, vim])).cause).toBe("punctuation");
  });

  it("then at single keys: one or two far slower than the rest means the trainer", () => {
    // Ten keys at 200 ms and two at 320 ms and 400 ms. The median is 200 ms, so "very slow" starts at 300 ms.
    const keyStats: Record<string, KeyStat> = { q: stat(40, 400), z: stat(40, 320), x: stat(4, 900) };
    for (const ch of "asdfghjkl;") keyStats[ch] = stat(60, 200);
    const advice = coach(input(fourWeeks(45, 46), { keyStats }));
    expect(advice.cause).toBe("slowKeys");
    expect(advice.body).toContain("Two keys hold you back: q and z");
    expect(advice.action).toEqual({ label: "Open the trainer", href: LINKS.trainer });
  });

  it("names a single slow key", () => {
    const keyStats: Record<string, KeyStat> = { q: stat(40, 400) };
    for (const ch of "asdfghjkl;") keyStats[ch] = stat(60, 200);
    expect(coach(input(fourWeeks(45, 46), { keyStats })).body).toContain("One key holds you back: q");
  });

  it("then at the calendar: long sessions on few days means shorter daily ones", () => {
    // Three days in the last two weeks, 40 + 30 + 50 = 120 minutes: 40 minutes a day.
    const days = [
      { day: "2026-12-14", activeMs: 40 * MIN },
      { day: "2026-12-20", activeMs: 30 * MIN },
      { day: "2026-12-26", activeMs: 50 * MIN },
      { day: "2026-12-01", activeMs: 5 * MIN }, // more than two weeks ago
    ];
    const advice = coach(input(fourWeeks(45, 46), { days }));
    expect(advice.cause).toBe("longSessions");
    expect(advice.body).toContain("3 of the last 14 days");
    expect(advice.body).toContain("about 40 minutes");
    expect(advice.action?.href).toBe(LINKS.settings);
  });

  it("does not call short or frequent practice long sessions", () => {
    const short = [
      { day: "2026-12-20", activeMs: 10 * MIN },
      { day: "2026-12-26", activeMs: 12 * MIN },
    ];
    expect(coach(input(fourWeeks(45, 46), { days: short })).cause).toBe("variety");
    const often = Array.from({ length: 8 }, (_, i) => ({ day: `2026-12-${19 + i}`, activeMs: 45 * MIN }));
    expect(coach(input(fourWeeks(45, 46), { days: often })).cause).toBe("variety");
  });

  it("suggests a change of practice when nothing stands out", () => {
    const advice = coach(input(fourWeeks(45, 46)));
    expect(advice.cause).toBe("variety");
    expect(advice.action?.href).toBe(LINKS.practice);
  });
});

describe("coach: what is going well", () => {
  it("says so when speed went up", () => {
    const advice = coach(input(fourWeeks(44, 50)));
    expect(advice.state).toBe("improving");
    expect(advice.title).toBe("You are getting faster");
    expect(advice.body).toContain("from 44 to 50 wpm");
    expect(advice.cause).toBeUndefined();
  });

  it("is kind about a dip and still finds something good", () => {
    const advice = coach(input(fourWeeks(46, 40)));
    expect(advice.state).toBe("dip");
    expect(advice.body).toContain("from 46 to 40 wpm");
    expect(advice.body).toContain("97%");
  });

  it("praises accuracy when there are too few tests for a comparison", () => {
    const advice = coach(input(spread(4, 6, 1, 38, { accuracy: 98 })));
    expect(advice.state).toBe("steady");
    expect(advice.title).toBe("Your accuracy is strong");
    expect(advice.body).toContain("98%");
    expect(advice.recentWpm).toBe(38);
    expect(advice.earlierWpm).toBeNull();
  });

  it("praises regular practice when accuracy is not there yet", () => {
    const days = Array.from({ length: 6 }, (_, i) => ({ day: `2026-12-${20 + i}`, activeMs: 8 * MIN }));
    const advice = coach(input(spread(4, 6, 1, 38, { accuracy: 90 }), { days }));
    expect(advice.title).toBe("You are practising often");
    expect(advice.body).toContain("6 of the last 14 days");
  });

  it("otherwise just encourages", () => {
    const advice = coach(input(spread(2, 6, 1, 38, { accuracy: 90 })));
    expect(advice.state).toBe("steady");
    expect(advice.title).toBe("Keep going");
    expect(advice.action?.href).toBe(LINKS.test);
  });
});
