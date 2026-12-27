import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { newKnowledge, type KeyKnowledge } from "@/engine/mastery";
import type { Stats } from "@/engine/types";
import * as store from "@/store/db";
import { getValue, joinData, localDay, saveRun, saveScore, setValue, updateKnowledge, wipeData, type ResultRow } from "@/store/db";
import { getProgress, useProgress } from "@/store/progress";
import { useSettings } from "@/store/settings";
import { TOTALS_KEY, awardForRun, syncBadges, type AwardInput } from "./award";
import type { CourseFacts } from "./course";
import { useToday } from "./today";
import { EMPTY_TOTALS, type Totals } from "./totals";

// The course itself is not under test here: these tests decide how far the learner is.
const course = vi.hoisted(() => ({
  facts: {
    unitsCompleted: 0,
    stagesCompleted: [],
    coreComplete: false,
    courseComplete: false,
    finalExamPassed: false,
  } as CourseFacts,
}));
/** Something else that happens while an award waits for the course to load. */
const meanwhile = vi.hoisted(() => ({ do: null as null | (() => Promise<unknown>) }));
vi.mock("./courseData", () => ({
  loadCourse: async () => {
    const { do: job } = meanwhile;
    meanwhile.do = null;
    await job?.();
    return { facts: () => course.facts, checkpointIds: new Set<string>() };
  },
}));

const NOON = new Date(2026, 2, 10, 12).getTime(); // 10 March 2026, midday, local time
const DAY = 86_400_000;

function stats(over: Partial<Stats> = {}): Stats {
  return {
    wpm: 40,
    raw: 42,
    accuracy: 100,
    consistency: 80,
    durationMs: 60_000,
    chars: { correct: 200, incorrect: 0, extra: 0, missed: 0 },
    keystrokes: { correct: 200, incorrect: 0 },
    perSecond: [],
    words: [],
    ...over,
  };
}

const run = (over: Partial<AwardInput> = {}, s: Partial<Stats> = {}): AwardInput => ({
  kind: "test",
  mode: "time-60",
  stats: stats(s),
  failed: false,
  at: NOON,
  ...over,
});

beforeEach(async () => {
  await wipeData();
  useProgress.getState().reset();
  useProgress.setState({ hydrated: true });
  useSettings.getState().reset();
  useToday.setState({ day: null, activeMs: 0 });
  course.facts = {
    unitsCompleted: 0,
    stagesCompleted: [],
    coreComplete: false,
    courseComplete: false,
    finalExamPassed: false,
  };
  meanwhile.do = null;
  vi.restoreAllMocks();
});

describe("awardForRun: XP and level", () => {
  it("adds the run's XP to the learner's total", async () => {
    // 30 s × 2 XP = 60
    const award = await awardForRun(run({ mode: "time-30" }, { durationMs: 30_000 }));
    expect(award.xp).toBe(60);
    expect(getProgress().xp).toBe(60);
    expect(award.level).toBe(1);
    expect(award.leveledUp).toBe(false);
  });

  it("reports a level-up when the XP crosses into the next level", async () => {
    // 60 s × 2 = 120 XP; level 2 starts at 100
    const award = await awardForRun(run());
    expect(award.xp).toBe(120);
    expect(award.level).toBe(2);
    expect(award.leveledUp).toBe(true);
  });

  it("gives lessons their bonus and failed runs half", async () => {
    // 60 s × 2 × 1.2 = 144
    expect((await awardForRun(run({ kind: "lesson", mode: "home-fj.2" }))).xp).toBe(144);
    // 60 s × 2 × 0.5 = 60
    expect((await awardForRun(run({ failed: true }))).xp).toBe(60);
    expect(getProgress().xp).toBe(204);
  });

  it("gives no XP for a run at 70% accuracy or below, but still counts the day", async () => {
    const award = await awardForRun(run({}, { accuracy: 64 }));
    expect(award.xp).toBe(0);
    expect(award.streak.current).toBe(1);
  });
});

describe("awardForRun: streak", () => {
  it("starts the streak on the run's local day", async () => {
    const award = await awardForRun(run());
    expect(award.streak).toEqual({ current: 1, best: 1, lastDay: localDay(NOON), freezes: 0 });
    expect(getProgress().streak).toEqual(award.streak);
  });

  it("keeps it for a second run on the same day and grows it the day after", async () => {
    await awardForRun(run());
    expect((await awardForRun(run({ at: NOON + 60_000 }))).streak.current).toBe(1);
    expect((await awardForRun(run({ at: NOON + DAY }))).streak.current).toBe(2);
  });

  it("restarts after a gap", async () => {
    await awardForRun(run());
    await awardForRun(run({ at: NOON + DAY }));
    const award = await awardForRun(run({ at: NOON + 4 * DAY }));
    expect(award.streak).toMatchObject({ current: 1, best: 2 });
  });
});

describe("awardForRun: badges", () => {
  it("earns every badge the run reaches and saves when", async () => {
    const award = await awardForRun(run({}, { wpm: 45, accuracy: 96 }));
    expect(award.newBadges).toEqual(["speed-20", "speed-30", "speed-40"]);
    expect(getProgress().badges).toEqual({ "speed-20": NOON, "speed-30": NOON, "speed-40": NOON });
  });

  it("never hands out the same badge twice", async () => {
    await awardForRun(run({}, { wpm: 45, accuracy: 96 }));
    const again = await awardForRun(run({ at: NOON + 1000 }, { wpm: 52, accuracy: 96 }));
    expect(again.newBadges).toEqual(["speed-50"]);
    expect(getProgress().badges["speed-20"]).toBe(NOON);
  });

  it("does not count short tests, free typing or failed tests for speed", async () => {
    const fast = { wpm: 130, accuracy: 96 };
    expect((await awardForRun(run({ mode: "words-10" }, { ...fast, durationMs: 5_000 }))).newBadges).toEqual([]);
    expect((await awardForRun(run({ mode: "zen" }, fast))).newBadges).toEqual([]);
    expect((await awardForRun(run({ failed: true }, fast))).newBadges).toEqual([]);
    expect((await awardForRun(run({ kind: "practice", mode: "top-200" }, fast))).newBadges).toEqual([]);
  });

  it("gives the accuracy badges for a clean test", async () => {
    const award = await awardForRun(run({}, { wpm: 10, accuracy: 100 }));
    expect(award.newBadges).toEqual(["accuracy-98", "accuracy-100"]);
  });

  it("gives the run badge on the tenth accurate test in a row", async () => {
    for (let i = 0; i < 9; i++) {
      expect((await awardForRun(run({ at: NOON + i }, { wpm: 10, accuracy: 96 }))).newBadges).toEqual([]);
    }
    expect((await awardForRun(run({ at: NOON + 9 }, { wpm: 10, accuracy: 96 }))).newBadges).toEqual(["accuracy-run-10"]);
  });

  it("counts this run's time towards today's goal", async () => {
    useSettings.getState().set("dailyGoalMinutes", 1);
    // one minute typed, goal one minute
    const award = await awardForRun(run({}, { wpm: 10, accuracy: 90 }));
    expect(award.newBadges).toEqual(["goal-1"]);
  });

  it("adds this run to the time already saved", async () => {
    // 59 minutes saved on an earlier day + this 1-minute run = 1 hour
    await saveRun({ kind: "practice", mode: "bigrams", stats: stats({ durationMs: 59 * 60_000 }), at: NOON - 3 * DAY });
    const award = await awardForRun(run({ kind: "practice", mode: "bigrams" }, { accuracy: 90 }));
    expect(award.newBadges).toContain("time-1");
  });

  it("gives streak badges from the streak as it is after this run", async () => {
    useProgress.getState().setStreak({ current: 2, best: 2, lastDay: localDay(NOON - DAY), freezes: 0 });
    const award = await awardForRun(run({ kind: "practice", mode: "bigrams" }, { accuracy: 90 }));
    expect(award.newBadges).toContain("streak-3");
  });

  it("gives the first-lesson badge for a finished lesson run", async () => {
    const award = await awardForRun(run({ kind: "lesson", mode: "home-fj.1" }, { accuracy: 90 }));
    expect(award.newBadges).toContain("course-first-lesson");
  });

  it("gives course badges from the learner's place in the course", async () => {
    course.facts = { ...course.facts, unitsCompleted: 5, stagesCompleted: ["keyboard"] };
    const award = await awardForRun(run({ kind: "lesson", mode: "home-fj.1" }, { accuracy: 90 }));
    expect(award.newBadges).toEqual(["course-first-lesson", "stage-keyboard"]);
  });

  it("gives memory badges for keys with all three lights", async () => {
    const lit = (k: KeyKnowledge): KeyKnowledge => ({
      ...k,
      place: { streak: 3, lastDay: "2026-03-09", lit: true },
      finger: { streak: 2, lastDay: "2026-03-09", lit: true },
      fluency: { recent: [], days: ["2026-03-08", "2026-03-09"], lit: true },
    });
    await updateKnowledge("qwerty", "f", NOON, lit);
    // j has only two lights
    await updateKnowledge("qwerty", "j", NOON, (k) => ({ ...lit(k), finger: newKnowledge("j", NOON).finger }));
    // a key learned on another layout does not count
    await updateKnowledge("dvorak", "u", NOON, lit);
    const award = await awardForRun(run({ kind: "practice", mode: "bigrams" }, { accuracy: 90 }));
    expect(award.newBadges).toEqual(["memory-first"]);
  });

  it("gives the fill badge for a perfect Fill the keyboard round", async () => {
    const award = await awardForRun(run({ kind: "recall", mode: "fill" }, { wpm: 0, accuracy: 100, durationMs: 70_000 }));
    expect(award.newBadges).toContain("memory-fill");
  });

  it("gives the game badges from finished rounds and saved scores", async () => {
    for (const game of ["word-rain", "alphabet-sprint", "climber", "balloon-pop"]) await saveScore(game, 10, NOON);
    const award = await awardForRun(run({ kind: "game", mode: "bot-race" }, { accuracy: 90 }));
    expect(award.newBadges).toEqual(["explore-game", "explore-all-games"]);
  });
});

describe("awardForRun: the running totals", () => {
  it("saves them after every run", async () => {
    await awardForRun(run({}, { wpm: 45, accuracy: 96 }));
    await awardForRun(run({ kind: "game", mode: "climber" }));
    const totals = await getValue<Totals>(TOTALS_KEY);
    expect(totals).toMatchObject({
      runs: { test: 1, game: 1 },
      bestTestWpm: 45,
      bestTestAccuracy: 96,
      accurateRun: 1,
      games: { climber: 1 },
    });
  });

  it("counts them again from the saved results when they are missing", async () => {
    // Results saved before the totals existed: a 62 WPM test, then a slower one.
    await saveRun({ kind: "test", mode: "time-60", stats: stats({ wpm: 62, accuracy: 99 }), at: NOON - 2 * DAY });
    await saveRun({ kind: "test", mode: "time-60", stats: stats({ wpm: 31, accuracy: 90 }), at: NOON - DAY });
    const award = await awardForRun(run({ kind: "practice", mode: "bigrams" }, { accuracy: 90 }));
    expect(award.newBadges).toEqual(expect.arrayContaining(["speed-60", "accuracy-98"]));
    expect(award.newBadges).not.toContain("speed-70");
    expect(await getValue<Totals>(TOTALS_KEY)).toMatchObject({ runs: { test: 2, practice: 1 }, bestTestWpm: 62 });
  });

  it("counts them again when what is stored is not usable", async () => {
    await setValue(TOTALS_KEY, { v: 0, junk: true }, NOON);
    await awardForRun(run());
    expect(await getValue<Totals>(TOTALS_KEY)).toMatchObject({ v: EMPTY_TOTALS.v, runs: { test: 1 } });
  });

  it("keeps every run when two finish at the same moment", async () => {
    await Promise.all([awardForRun(run()), awardForRun(run({ at: NOON + 1 }))]);
    expect((await getValue<Totals>(TOTALS_KEY))?.runs.test).toBe(2);
    // 120 + 120
    expect(getProgress().xp).toBe(240);
  });
});

describe("awardForRun: today's practice time", () => {
  it("tells the header how much has been practised today, this run included", async () => {
    await saveRun({ kind: "practice", mode: "bigrams", stats: stats({ durationMs: 90_000 }), at: NOON - 3_600_000 });
    await awardForRun(run());
    // 90 s saved + 60 s now
    expect(useToday.getState()).toMatchObject({ day: localDay(NOON), activeMs: 150_000 });
  });
});

describe("awardForRun: a run that was saved first", () => {
  /** Saves the run the way completeRun does, then awards it with `saved: true`. */
  async function savedThenAwarded(input: AwardInput) {
    await saveRun({ kind: input.kind, mode: input.mode, stats: input.stats, at: input.at });
    return awardForRun({ ...input, saved: true });
  }

  it("does not add its time to the day a second time", async () => {
    await saveRun({ kind: "practice", mode: "bigrams", stats: stats({ durationMs: 90_000 }), at: NOON - 3_600_000 });
    await savedThenAwarded(run());
    // 90 s saved earlier + the 60 s of this run, which is saved too
    expect(useToday.getState()).toMatchObject({ day: localDay(NOON), activeMs: 150_000 });
  });

  it("does not reach the daily goal one run early", async () => {
    useSettings.getState().set("dailyGoalMinutes", 2);
    // one minute typed and saved, goal two minutes
    expect((await savedThenAwarded(run({}, { wpm: 10, accuracy: 90 }))).newBadges).not.toContain("goal-1");
    // the second minute fills it
    expect((await savedThenAwarded(run({ at: NOON + 90_000 }, { wpm: 10, accuracy: 90 }))).newBadges).toContain("goal-1");
  });

  it("is counted once when the totals are counted again from the saved results", async () => {
    const award = await savedThenAwarded(run({}, { wpm: 62, accuracy: 99 }));
    expect(await getValue<Totals>(TOTALS_KEY)).toMatchObject({ runs: { test: 1 }, bestTestWpm: 62 });
    // the badges still come from totals that hold this run
    expect(award.newBadges).toEqual(expect.arrayContaining(["speed-60", "accuracy-98"]));
  });

  it("is added to totals that are already kept", async () => {
    await savedThenAwarded(run({ at: NOON - 1000 }));
    await savedThenAwarded(run());
    expect((await getValue<Totals>(TOTALS_KEY))?.runs.test).toBe(2);
  });
});

describe("awardForRun: a round of syncing at the same moment", () => {
  const testRow = (id: string, at: number): ResultRow => ({
    id,
    at,
    kind: "test",
    mode: "time-60",
    wpm: 40,
    raw: 42,
    accuracy: 90,
    consistency: 80,
    durationMs: 60_000,
    chars: [200, 0, 0, 0],
    updatedAt: at,
  });
  const totalsOf = (tests: number): Totals => ({ ...EMPTY_TOTALS, runs: { ...EMPTY_TOTALS.runs, test: tests } });
  const noteOf = (tests: number) => ({ key: TOTALS_KEY, value: totalsOf(tests), updatedAt: NOON });
  const testsCounted = async () => (await getValue<Totals>(TOTALS_KEY))?.runs.test;

  /** Both devices had met at 2 tests. The other one has done 3 more since. */
  const met = async () => {
    await joinData(() => ({
      put: { results: [testRow("a", NOON - 9000), testRow("b", NOON - 8000)], kv: [noteOf(2)] },
      drop: {},
      past: null,
      result: null,
    }));
  };

  /** What a round does with those 3: totals changed on one side only are taken over, and left out when both changed them. */
  const round = () =>
    joinData((mine) => {
      const note = (mine.kv as { key: string; value: Totals }[]).find((row) => row.key === TOTALS_KEY);
      const changedHere = note?.value.runs.test !== 2;
      return {
        put: { results: ["c", "d", "e"].map((id, i) => testRow(id, NOON - 7000 + i)), ...(changedHere ? {} : { kv: [noteOf(5)] }) },
        drop: changedHere ? { kv: [TOTALS_KEY] } : {},
        past: null,
        result: null,
      };
    });

  it("adds the run to the totals as they are then, not to those read earlier", async () => {
    await met();
    // The round begins and ends while the award is still reading what it needs.
    meanwhile.do = round;
    await awardForRun(run({}, { accuracy: 90 }));
    // 5 tests on the other device + this one
    expect(await testsCounted()).toBe(6);
  });

  it("counts the totals afresh when the round left them out meanwhile, and this run once", async () => {
    await met();
    await setValue(TOTALS_KEY, totalsOf(3), NOON);
    await saveRun({ kind: "test", mode: "time-60", stats: stats({ accuracy: 90 }), at: NOON - 5000 });
    await saveRun({ kind: "test", mode: "time-60", stats: stats({ accuracy: 90 }), at: NOON });
    meanwhile.do = round;
    await awardForRun({ ...run({}, { accuracy: 90 }), saved: true });
    // a and b, one more done here, 3 from the other device, and this run
    expect(await testsCounted()).toBe(7);
  });

  it("loses nothing and counts nothing twice, whenever in between the round comes", async () => {
    for (let turns = 0; turns < 24; turns++) {
      await wipeData();
      useProgress.getState().reset();
      await met();
      await saveRun({ kind: "test", mode: "time-60", stats: stats({ accuracy: 90 }), at: NOON });
      const awarded = awardForRun({ ...run({}, { accuracy: 90 }), saved: true });
      for (let i = 0; i < turns; i++) await new Promise((resolve) => setImmediate(resolve));
      await round();
      expect((await awarded).xp, `round after ${turns} turns`).toBeGreaterThan(0);
      // Left out by the round, they are counted again the next time they are needed.
      await syncBadges(NOON + 1);
      expect(await testsCounted(), `round after ${turns} turns`).toBe(6);
    }
  });

  it("does not touch the totals when it only looks for badges", async () => {
    await met();
    const put = vi.fn();
    store.db().kv.hook("updating", put);
    store.db().kv.hook("creating", put);
    await syncBadges(NOON);
    store.db().kv.hook("updating").unsubscribe(put);
    store.db().kv.hook("creating").unsubscribe(put);
    expect(put).not.toHaveBeenCalled();
    expect(await testsCounted()).toBe(2);
  });
});

describe("awardForRun: when something goes wrong", () => {
  it("counts the run in no total when it could not earn anything", async () => {
    await setValue(TOTALS_KEY, { ...EMPTY_TOTALS, runs: { ...EMPTY_TOTALS.runs, test: 4 } }, NOON);
    meanwhile.do = () => Promise.reject(new Error("the course could not be loaded"));
    expect((await awardForRun(run())).xp).toBe(0);
    expect((await getValue<Totals>(TOTALS_KEY))?.runs.test).toBe(4);
  });

  it("does not throw, earns nothing and reports the learner's standing", async () => {
    useProgress.getState().addXp(350); // level 3
    useProgress.getState().setStreak({ current: 4, best: 6, lastDay: "2026-03-09", freezes: 1 });
    vi.spyOn(store, "db").mockImplementation(() => {
      throw new Error("no database");
    });
    const award = await awardForRun(run({}, { wpm: 90 }));
    expect(award).toEqual({
      xp: 0,
      level: 3,
      leveledUp: false,
      streak: { current: 4, best: 6, lastDay: "2026-03-09", freezes: 1 },
      newBadges: [],
    });
    expect(getProgress().xp).toBe(350);
    expect(getProgress().badges).toEqual({});
  });

  it("works again on the next run", async () => {
    vi.spyOn(store, "db").mockImplementationOnce(() => {
      throw new Error("no database");
    });
    expect((await awardForRun(run())).xp).toBe(0);
    expect((await awardForRun(run())).xp).toBe(120);
  });
});

describe("syncBadges", () => {
  it("earns badges for progress made outside a typing run, and gives no XP", async () => {
    course.facts = { ...course.facts, unitsCompleted: 5, stagesCompleted: ["keyboard"] };
    expect(await syncBadges(NOON)).toEqual(["course-first-lesson", "stage-keyboard"]);
    expect(getProgress().badges).toEqual({ "course-first-lesson": NOON, "stage-keyboard": NOON });
    expect(getProgress().xp).toBe(0);
    expect(getProgress().streak.current).toBe(0);
  });

  it("waits until saved progress has loaded, so badges already earned are not announced again", async () => {
    course.facts = { ...course.facts, stagesCompleted: ["keyboard"] };
    useProgress.setState({ hydrated: false });
    expect(await syncBadges(NOON)).toEqual([]);
    expect(getProgress().badges).toEqual({});
    useProgress.setState({ hydrated: true });
    expect(await syncBadges(NOON)).toEqual(["stage-keyboard"]);
  });

  it("finds nothing new the second time", async () => {
    course.facts = { ...course.facts, stagesCompleted: ["keyboard"] };
    await syncBadges(NOON);
    expect(await syncBadges(NOON + 1)).toEqual([]);
  });

  it("does not count a run that was not finished through it", async () => {
    await syncBadges(NOON);
    expect((await getValue<Totals>(TOTALS_KEY))?.runs).toEqual(EMPTY_TOTALS.runs);
  });

  it("returns an empty list when the database cannot be read", async () => {
    vi.spyOn(store, "db").mockImplementation(() => {
      throw new Error("no database");
    });
    expect(await syncBadges(NOON)).toEqual([]);
  });
});
