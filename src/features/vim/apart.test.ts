/**
 * The Vim course stands beside the typing course and never counts in its numbers
 * (docs/VIM.md). A learner who has done all of Vim and none of the typing must look
 * like a beginner everywhere the typing course is counted. Whoever adds a new
 * place that counts units or lessons adds it here.
 */
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { STAGES, UNIT_LIST, firstUnitFor, nextUnitId, unitMeta } from "@/content/curriculum";
import { VIM_UNITS } from "@/content/vim/units";
import type { Stats } from "@/engine/types";
import { allowedFrom } from "@/features/games/allowed";
import { averageWpm, DEFAULT_WPM } from "@/features/games/models/botRace";
import { completedUnitIds, courseCounts, knownKeys, nextUnit } from "@/features/learn/useCourse";
import { awardForRun, syncBadges } from "@/features/motivation/award";
import { certificateLevels, certificateTests } from "@/features/motivation/certificate";
import { loadCourse } from "@/features/motivation/courseData";
import { showsEverything } from "@/features/practice/hub";
import { usualWpm } from "@/features/practice/history";
import { lessonsDone, summarizeBackup } from "@/features/settings/data";
import { personalBests } from "@/features/stats/bests";
import { stageRows } from "@/features/stats/course";
import { overview, trend } from "@/features/stats/series";
import { buildResults } from "@/features/teacher/results";
import { firstUnitAhead, hasCourseProgress } from "@/features/test/banner";
import { planSession, freshDay } from "@/features/today/plan";
import { localDay, saveRun, wipeData, type ResultRow } from "@/store/db";
import { getProgress, mergeUnit, useProgress, type Progress } from "@/store/progress";

const NOON = Date.UTC(2026, 11, 28, 12);

const pass = (ids: readonly string[]): Progress["units"] =>
  Object.fromEntries(ids.map((id) => [id, mergeUnit(undefined, { stars: 3, checkPassed: true, accuracy: 100, wpm: 0, at: NOON })]));
/** Every Vim unit with three stars, and not one of the typing course. */
const VIM = pass(VIM_UNITS.map((u) => u.id));
/** The same learner, who has also learned the first two units of typing. */
const BOTH = { ...VIM, ...pass(UNIT_LIST.slice(0, 2).map((u) => u.id)) };

const stats: Stats = {
  wpm: 0,
  raw: 0,
  accuracy: 100,
  consistency: null,
  durationMs: 400_000,
  chars: { correct: 0, incorrect: 0, extra: 0, missed: 0 },
  keystrokes: { correct: 0, incorrect: 0 },
  perSecond: [],
  words: [],
};
const vimRow = (mode: string, info: ResultRow["info"] = {}): ResultRow => ({
  id: mode,
  at: NOON,
  day: "2026-12-28",
  kind: "vim",
  mode,
  wpm: 0,
  raw: 0,
  accuracy: 100,
  consistency: null,
  durationMs: 400_000,
  chars: [0, 0, 0, 0],
  updatedAt: NOON,
  info,
});
const ROWS = [vimRow("vim-exam", { unit: "vim-exam" }), vimRow("vim-start-check", { unit: "vim-start-check" }), vimRow("vim-practice-hop")];

describe("the typing course does not count Vim", () => {
  it("in 'x of 81 units', stars and what comes next", () => {
    expect(completedUnitIds(VIM)).toEqual([]);
    expect(courseCounts(VIM)).toEqual(courseCounts({}));
    expect(courseCounts(BOTH)).toEqual(courseCounts(pass(UNIT_LIST.slice(0, 2).map((u) => u.id))));
    for (const profile of [null, "new", "relearner", "experienced"] as const) {
      expect(nextUnit(VIM, profile), String(profile)).toEqual(nextUnit({}, profile));
      const done = new Set(Object.keys(VIM));
      expect(firstUnitAhead(UNIT_LIST, done, firstUnitFor(profile))).toBe(firstUnitAhead(UNIT_LIST, new Set(), firstUnitFor(profile)));
    }
    expect(nextUnitId(new Set(Object.keys(VIM)))).toBe(UNIT_LIST[0].id);
    expect(nextUnit(BOTH)?.id).toBe(UNIT_LIST[2].id);
  });

  it("in the keys that were taught, which games and practice keep to", () => {
    expect(knownKeys(VIM)).toEqual(knownKeys({}));
    expect(allowedFrom(knownKeys(VIM))).toEqual(allowedFrom(knownKeys({})));
    expect(showsEverything({ completed: Object.keys(VIM), profile: "new", showAll: false })).toBe(false);
  });

  it("in today's session and the line above the test", () => {
    expect(hasCourseProgress({ units: VIM, lessons: {} })).toBe(false);
    const day = freshDay("2026-12-28");
    const plan = (units: Progress["units"]) => {
      const next = nextUnit(units, "new");
      return planSession({
        due: [],
        nextUnit: next && { id: next.id, title: next.title, newKeys: [...next.newKeys], minutes: next.minutes },
        knownKeys: knownKeys(units),
        profile: "new",
        minutesGoal: 10,
        doneToday: day,
        started: courseCounts(units).tried > 0,
      });
    };
    expect(plan(VIM)).toEqual(plan({}));
  });

  it("on the stats page", () => {
    expect(stageRows(STAGES, UNIT_LIST, VIM)).toEqual(stageRows(STAGES, UNIT_LIST, {}));
    const seen = overview({ results: ROWS, days: [{ activeMs: 1_200_000 }], streak: { current: 1, best: 1, lastDay: "2026-12-28", freezes: 0 }, today: "2026-12-28", xp: 800 });
    expect(seen).toMatchObject({ tests: 0, lessons: 0, avgWpm: null, avgAccuracy: null, bestWpm: null });
    // Time, points and the streak are the learner's own, whatever they practised.
    expect(seen).toMatchObject({ totalMs: 1_200_000, streak: 1, xp: 800, empty: false });
    expect(trend(ROWS, { range: "all", mode: "all", now: NOON })).toEqual([]);
    expect(personalBests(ROWS)).toEqual(personalBests([]));
  });

  it("in how fast somebody types", () => {
    expect(usualWpm(ROWS)).toBeNull();
    expect(averageWpm(ROWS)).toBe(DEFAULT_WPM);
  });

  it("for the certificates of typing", async () => {
    const { facts, checkpointIds } = await loadCourse();
    const course = facts(VIM);
    expect(course).toEqual(facts({}));
    const tests = certificateTests(ROWS, checkpointIds);
    expect(tests).toEqual([]);
    expect(certificateLevels({ ...course, tests }).filter((level) => level.earned)).toEqual([]);
  });

  it("in what a pupil hands in, and in what a backup says it holds", () => {
    const assignment = { id: "a1", title: "Week 1", stars: 1 as const, units: ["home-fj"] };
    const hand = (units: Progress["units"], rows: ResultRow[]) => buildResults({ assignment, name: "Ada", progress: { units, lessons: {} }, rows, at: NOON });
    expect(hand(VIM, ROWS)).toEqual(hand({}, []));
    expect(lessonsDone({})).toBe(0);
    expect(summarizeBackup({ app: "typid", version: 1, exportedAt: NOON, progress: { units: VIM, lessons: {} } }).lessons).toBe(0);
  });

  it("has no unit of the same name", () => {
    for (const unit of VIM_UNITS) expect(unitMeta(unit.id), unit.id).toBeUndefined();
  });
});

describe("badges", () => {
  beforeEach(async () => {
    await wipeData();
    useProgress.getState().reset();
    useProgress.setState({ hydrated: true });
  });

  it("for typing are not earned with Vim, and those for Vim are", async () => {
    useProgress.getState().patch({ units: VIM });
    const earned = await syncBadges(NOON);
    expect(earned).toEqual(["vim-first-unit", "vim-first-check", "vim-all-checks", "vim-exam"]);
  });

  it("for typing do not come with a Vim round either, though its time, points and day count", async () => {
    await saveRun({ kind: "vim", mode: "vim-words", stats, at: NOON });
    const award = await awardForRun({ kind: "vim", mode: "vim-words", stats, failed: false, at: NOON, saved: true });
    // 400 s count as 300: 300 × 2 = 600 points, with no bonus for a course.
    expect(award.xp).toBe(600);
    expect(getProgress().streak).toMatchObject({ current: 1, lastDay: localDay(NOON) });
    expect(award.newBadges).toEqual([]);
  });
});
