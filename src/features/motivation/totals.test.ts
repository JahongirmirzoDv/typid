import { describe, expect, it } from "vitest";
import { EMPTY_CONTEXT } from "@/content/achievements";
import {
  EMPTY_TOTALS,
  buildContext,
  countsForBadges,
  foldRun,
  isFillRound,
  sanitizeTotals,
  totalsFromRuns,
  type ContextParts,
  type RunFact,
} from "./totals";

const aTest = (over: Partial<RunFact> = {}): RunFact => ({
  kind: "test",
  mode: "time-30",
  wpm: 40,
  accuracy: 96,
  durationMs: 30_000,
  failed: false,
  ...over,
});

describe("countsForBadges", () => {
  it("accepts a finished test of 15 seconds or more", () => {
    expect(countsForBadges(aTest({ mode: "time-15", durationMs: 15_000 }))).toBe(true);
    expect(countsForBadges(aTest({ mode: "words-50", durationMs: 71_300 }))).toBe(true);
    expect(countsForBadges(aTest({ mode: "quote-medium", durationMs: 48_000 }))).toBe(true);
  });

  it("allows for a timer that stops a moment early", () => {
    expect(countsForBadges(aTest({ mode: "time-15", durationMs: 14_960 }))).toBe(true);
  });

  it("turns down a test that was over too quickly", () => {
    expect(countsForBadges(aTest({ mode: "words-10", durationMs: 6_000 }))).toBe(false);
  });

  it("turns down failed tests, free typing, the learner's own text, and anything that is not a test", () => {
    expect(countsForBadges(aTest({ failed: true }))).toBe(false);
    expect(countsForBadges(aTest({ mode: "zen" }))).toBe(false);
    expect(countsForBadges(aTest({ mode: "custom" }))).toBe(false);
    expect(countsForBadges(aTest({ kind: "practice", mode: "top-200" }))).toBe(false);
    expect(countsForBadges(aTest({ kind: "lesson", mode: "home-fj.3" }))).toBe(false);
  });
});

describe("foldRun", () => {
  it("counts every finished run under its section", () => {
    let t = EMPTY_TOTALS;
    t = foldRun(t, aTest());
    t = foldRun(t, aTest({ failed: true }));
    t = foldRun(t, aTest({ kind: "lesson", mode: "home-fj.1" }));
    t = foldRun(t, aTest({ kind: "practice", mode: "bigrams" }));
    t = foldRun(t, aTest({ kind: "recall", mode: "find" }));
    t = foldRun(t, aTest({ kind: "game", mode: "climber" }));
    t = foldRun(t, aTest({ kind: "vim", mode: "vim-words" }));
    expect(t.runs).toEqual({ test: 2, lesson: 1, practice: 1, recall: 1, game: 1, vim: 1 });
  });

  it("keeps the fastest and the most accurate test, each on its own", () => {
    let t = foldRun(EMPTY_TOTALS, aTest({ wpm: 52, accuracy: 93 }));
    t = foldRun(t, aTest({ wpm: 44, accuracy: 99 }));
    expect(t.bestTestWpm).toBe(52);
    expect(t.bestTestAccuracy).toBe(99);
  });

  it("ignores tests that do not count when looking for the best", () => {
    let t = foldRun(EMPTY_TOTALS, aTest({ wpm: 30, accuracy: 90 }));
    t = foldRun(t, aTest({ wpm: 140, accuracy: 100, mode: "words-10", durationMs: 4_000 }));
    t = foldRun(t, aTest({ wpm: 150, accuracy: 100, mode: "zen" }));
    t = foldRun(t, aTest({ wpm: 90, accuracy: 100, failed: true }));
    t = foldRun(t, aTest({ wpm: 80, accuracy: 100, kind: "practice", mode: "top-200" }));
    expect(t.bestTestWpm).toBe(30);
    expect(t.bestTestAccuracy).toBe(90);
  });

  it("counts tests in a row above 95% and remembers the longest run", () => {
    let t = EMPTY_TOTALS;
    for (const accuracy of [96, 97, 99]) t = foldRun(t, aTest({ accuracy }));
    expect(t.accurateRun).toBe(3);
    // exactly 95 is not above 95: the run ends
    t = foldRun(t, aTest({ accuracy: 95 }));
    expect(t.accurateRun).toBe(0);
    expect(t.bestAccurateRun).toBe(3);
    for (const accuracy of [98, 98]) t = foldRun(t, aTest({ accuracy }));
    expect(t.accurateRun).toBe(2);
    expect(t.bestAccurateRun).toBe(3);
  });

  it("does not let other runs break or lengthen the accurate run", () => {
    let t = foldRun(EMPTY_TOTALS, aTest({ accuracy: 98 }));
    t = foldRun(t, aTest({ kind: "practice", mode: "bigrams", accuracy: 60 }));
    t = foldRun(t, aTest({ mode: "zen", accuracy: 100 }));
    t = foldRun(t, aTest({ accuracy: 80, failed: true }));
    t = foldRun(t, aTest({ mode: "words-10", durationMs: 5_000, accuracy: 70 }));
    expect(t.accurateRun).toBe(1);
    t = foldRun(t, aTest({ accuracy: 98 }));
    expect(t.accurateRun).toBe(2);
  });

  it("counts rounds per game", () => {
    let t = foldRun(EMPTY_TOTALS, aTest({ kind: "game", mode: "word-rain" }));
    t = foldRun(t, aTest({ kind: "game", mode: "word-rain" }));
    t = foldRun(t, aTest({ kind: "game", mode: "bot-race" }));
    expect(t.games).toEqual({ "word-rain": 2, "bot-race": 1 });
  });

  it("knows a game by its id even when the run is saved with a section prefix", () => {
    let t = foldRun(EMPTY_TOTALS, aTest({ kind: "game", mode: "game-climber" }));
    t = foldRun(t, aTest({ kind: "game", mode: "climber" }));
    t = foldRun(t, aTest({ kind: "game", mode: "games/bot-race" }));
    expect(t.games).toEqual({ climber: 2, "bot-race": 1 });
  });

  it("notes a Fill the keyboard round with every key placed", () => {
    expect(foldRun(EMPTY_TOTALS, aTest({ kind: "recall", mode: "fill", accuracy: 100 })).keyboardFilled).toBe(true);
    expect(foldRun(EMPTY_TOTALS, aTest({ kind: "recall", mode: "fill", accuracy: 96 })).keyboardFilled).toBe(false);
    expect(foldRun(EMPTY_TOTALS, aTest({ kind: "recall", mode: "fill", accuracy: 100, failed: true })).keyboardFilled).toBe(
      false,
    );
    expect(foldRun(EMPTY_TOTALS, aTest({ kind: "recall", mode: "find", accuracy: 100 })).keyboardFilled).toBe(false);
  });

  it("never forgets a filled keyboard", () => {
    const filled = foldRun(EMPTY_TOTALS, aTest({ kind: "recall", mode: "fill", accuracy: 100 }));
    expect(foldRun(filled, aTest({ kind: "recall", mode: "fill", accuracy: 50 })).keyboardFilled).toBe(true);
  });

  it("leaves the totals it was given untouched", () => {
    const before = structuredClone(EMPTY_TOTALS);
    foldRun(EMPTY_TOTALS, aTest({ kind: "game", mode: "climber" }));
    expect(EMPTY_TOTALS).toEqual(before);
  });
});

describe("isFillRound", () => {
  it("knows the Fill the keyboard exercise by its id, with or without a prefix", () => {
    expect(isFillRound("fill")).toBe(true);
    expect(isFillRound("recall-fill")).toBe(true);
    expect(isFillRound("recall/fill")).toBe(true);
    // A Fill round over only some of the keys is saved under its own name and does not count.
    expect(isFillRound("recall-fill-part")).toBe(false);
    expect(isFillRound("find")).toBe(false);
    expect(isFillRound("refill")).toBe(false);
  });
});

describe("totalsFromRuns", () => {
  it("gives the same answer as folding the runs one at a time, oldest first", () => {
    const runs = [aTest({ accuracy: 99 }), aTest({ accuracy: 90, wpm: 61 }), aTest({ kind: "game", mode: "climber" })];
    expect(totalsFromRuns(runs)).toEqual(runs.reduce(foldRun, EMPTY_TOTALS));
    expect(totalsFromRuns([])).toEqual(EMPTY_TOTALS);
  });
});

describe("Vim rounds", () => {
  const vim = (over: Partial<RunFact> = {}) => aTest({ kind: "vim", mode: "vim-words", wpm: 0, accuracy: 100, durationMs: 400_000, ...over });

  it("are counted by themselves, and touch nothing that typing badges read", () => {
    const before = totalsFromRuns([aTest(), aTest({ kind: "lesson", mode: "home-fj.2" })]);
    const after = [vim(), vim({ mode: "vim-practice-hop" })].reduce(foldRun, before);
    expect(after).toEqual({ ...before, runs: { ...before.runs, vim: 2 } });
  });

  it("do not break a row of accurate tests", () => {
    const row = [aTest({ accuracy: 97 }), vim({ accuracy: 20 }), aTest({ accuracy: 98 })];
    expect(totalsFromRuns(row).accurateRun).toBe(2);
  });

  it("start at none in totals that were kept before there was Vim", () => {
    const old = JSON.parse(JSON.stringify(foldRun(EMPTY_TOTALS, aTest())));
    delete old.runs.vim;
    const read = sanitizeTotals(old);
    expect(read?.runs).toEqual({ test: 1, lesson: 0, practice: 0, recall: 0, game: 0, vim: 0 });
    expect(foldRun(read!, vim()).runs.vim).toBe(1);
  });
});

describe("sanitizeTotals", () => {
  it("accepts totals it wrote itself", () => {
    const t = foldRun(foldRun(EMPTY_TOTALS, aTest()), aTest({ kind: "game", mode: "climber" }));
    expect(sanitizeTotals(JSON.parse(JSON.stringify(t)))).toEqual(t);
  });

  it("returns null for anything else, so the totals are counted again", () => {
    expect(sanitizeTotals(undefined)).toBeNull();
    expect(sanitizeTotals("totals")).toBeNull();
    expect(sanitizeTotals({ v: 99 })).toBeNull();
    expect(sanitizeTotals({ ...EMPTY_TOTALS, runs: null })).toBeNull();
  });

  it("repairs numbers that are missing or broken", () => {
    const t = sanitizeTotals({ ...EMPTY_TOTALS, bestTestWpm: "fast", runs: { test: 3 }, games: { climber: -2, rain: 4 } });
    expect(t?.bestTestWpm).toBe(0);
    expect(t?.runs).toEqual({ test: 3, lesson: 0, practice: 0, recall: 0, game: 0, vim: 0 });
    expect(t?.games).toEqual({ rain: 4 });
  });
});

const parts = (over: Partial<ContextParts> = {}): ContextParts => ({
  totals: EMPTY_TOTALS,
  days: [],
  goalMinutes: 10,
  bestStreak: 0,
  lessonsDone: 0,
  course: { unitsCompleted: 0, stagesCompleted: [], coreComplete: false, courseComplete: false },
  learnedKeys: [],
  homeChars: ["a", "s", "d", "f", "j", "k", "l", ";"],
  scores: [],
  vim: { units: 0, checks: 0, allChecks: false, commands: 0, exam: false },
  ...over,
});

describe("buildContext", () => {
  it("hands on what is known about Vim, and counts none of it as typing", () => {
    const vim = { units: 7, checks: 2, allChecks: false, commands: 25, exam: false };
    const totals = totalsFromRuns([aTest({ kind: "vim", mode: "vim-words" })]);
    expect(buildContext(parts({ vim, totals }))).toEqual({ ...EMPTY_CONTEXT, vimUnits: 7, vimChecks: 2, vimCommands: 25 });
  });

  it("is the empty context for a learner with nothing stored", () => {
    expect(buildContext(parts())).toEqual(EMPTY_CONTEXT);
  });

  it("adds up practice time and counts the days the goal was reached", () => {
    const c = buildContext(parts({ days: [{ activeMs: 600_000 }, { activeMs: 300_000 }, { activeMs: 900_000 }] }));
    // 600 000 + 300 000 + 900 000 ms = 30 minutes
    expect(c.totalMinutes).toBe(30);
    // goal 10 min: the first and the third day
    expect(c.goalsMet).toBe(2);
  });

  it("copies the test totals", () => {
    let totals = EMPTY_TOTALS;
    for (const accuracy of [99, 97, 80]) totals = foldRun(totals, aTest({ accuracy, wpm: 48 }));
    const c = buildContext(parts({ totals }));
    expect(c.bestTestWpm).toBe(48);
    expect(c.bestTestAccuracy).toBe(99);
    // the run of two ended, but it is still the longest
    expect(c.accurateTestRun).toBe(2);
    expect(c.testsTaken).toBe(3);
  });

  it("takes the streak and the course from what it is given", () => {
    const c = buildContext(
      parts({
        bestStreak: 12,
        course: { unitsCompleted: 14, stagesCompleted: ["keyboard", "home"], coreComplete: false, courseComplete: false },
      }),
    );
    expect(c.streak).toBe(12);
    expect(c.unitsCompleted).toBe(14);
    expect(c.stagesCompleted).toEqual(["keyboard", "home"]);
  });

  it("counts a lesson from the saved progress or from a finished lesson run, whichever is more", () => {
    const one = foldRun(EMPTY_TOTALS, aTest({ kind: "lesson", mode: "home-fj.1" }));
    expect(buildContext(parts({ totals: one })).lessonsCompleted).toBe(1);
    expect(buildContext(parts({ totals: one, lessonsDone: 7 })).lessonsCompleted).toBe(7);
  });

  it("counts learned keys among the 94 characters, the letters and the home keys", () => {
    const c = buildContext(parts({ learnedKeys: ["f", "j", ";", "A", "7", "ShiftLeft", "Enter"] }));
    // f j ; A 7 are characters; the two special keys are not among the 94
    expect(c.charsLearned).toBe(5);
    // f j are lowercase letters (A is a capital)
    expect(c.lettersLearned).toBe(2);
    // f j ; are home keys
    expect(c.homeKeysLearned).toBe(3);
  });

  it("does not count a key twice", () => {
    expect(buildContext(parts({ learnedKeys: ["f", "f"] })).charsLearned).toBe(1);
  });

  it("takes the best score per game from the score table", () => {
    const c = buildContext(
      parts({
        scores: [
          { game: "climber", score: 12 },
          { game: "climber", score: 30 },
          { game: "word-rain", score: 7 },
        ],
      }),
    );
    expect(c.bestScores).toEqual({ climber: 30, "word-rain": 7 });
    expect(c.gamesPlayed).toBe(3);
  });

  it("also knows a game from its finished rounds when no score was saved yet", () => {
    const totals = foldRun(EMPTY_TOTALS, aTest({ kind: "game", mode: "bot-race" }));
    const c = buildContext(parts({ totals, scores: [{ game: "climber", score: 5 }] }));
    expect(c.bestScores).toEqual({ climber: 5, "bot-race": 0 });
    expect(c.gamesPlayed).toBe(1);
  });

  it("passes on the other counts", () => {
    let totals = foldRun(EMPTY_TOTALS, aTest({ kind: "recall", mode: "fill", accuracy: 100 }));
    totals = foldRun(totals, aTest({ kind: "practice", mode: "bigrams" }));
    const c = buildContext(parts({ totals }));
    expect(c.recallRounds).toBe(1);
    expect(c.practiceRuns).toBe(1);
    expect(c.keyboardFilled).toBe(true);
  });
});
