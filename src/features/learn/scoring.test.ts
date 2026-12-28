import { describe, expect, it } from "vitest";
import { UNIT_LIST, unitsOfStage } from "@/content/curriculum";
import { TypingSession } from "@/engine/session";
import { computeStats } from "@/engine/stats";
import { session, type } from "@/engine/testing";
import type { Token } from "@/engine/types";
import type { UnitProgress } from "@/store/progress";
import {
  accuracyOf,
  accuracySoFar,
  afterAnswer,
  checkPassed,
  encouragementFor,
  lastAttempt,
  missedFirstTime,
  nextStarHint,
  restorePlace,
  reviewAnswers,
  showsSpeed,
  starsFor,
  STEP_MAX_MS,
  summarizeUnit,
  typedScore,
  typingPassed,
  unitPassed,
  unitRun,
  type StepResult,
} from "./scoring";
import { completedUnitIds, courseCounts, knownKeys, nextUnit, unitAfter } from "./useCourse";

function result(over: Partial<StepResult> & Pick<StepResult, "id">): StepResult {
  return { kind: "type", scored: false, correct: 0, total: 0, wpm: null, passed: true, ...over };
}

describe("starsFor", () => {
  it("gives no stars until the check is passed, however clean the typing", () => {
    expect(starsFor({ checkPassed: false, quizAccuracy: 100, wpm: 80, speedGoal: null })).toBe(0);
  });

  it("gives one star for passing, two from 95% and three from 98%", () => {
    const at = (quizAccuracy: number) => starsFor({ checkPassed: true, quizAccuracy, wpm: 0, speedGoal: null });
    expect(at(90)).toBe(1);
    expect(at(94.99)).toBe(1);
    expect(at(95)).toBe(2);
    expect(at(97.99)).toBe(2);
    expect(at(98)).toBe(3);
    expect(at(100)).toBe(3);
  });

  it("asks for the speed goal as well before the third star, once a unit has one", () => {
    expect(starsFor({ checkPassed: true, quizAccuracy: 99, wpm: 29.9, speedGoal: 30 })).toBe(2);
    expect(starsFor({ checkPassed: true, quizAccuracy: 99, wpm: 30, speedGoal: 30 })).toBe(3);
    // Speed never makes up for accuracy.
    expect(starsFor({ checkPassed: true, quizAccuracy: 94, wpm: 90, speedGoal: 30 })).toBe(1);
  });

  it("gives all three stars for a finished unit that has nothing to measure", () => {
    expect(starsFor({ checkPassed: true, quizAccuracy: null, wpm: 0, speedGoal: null })).toBe(3);
    expect(starsFor({ checkPassed: false, quizAccuracy: null, wpm: 0, speedGoal: null })).toBe(0);
  });
});

describe("accuracyOf", () => {
  it("is the share of right answers as a percentage, to two decimals", () => {
    // 143 / 150 = 0.95333… -> 95.33
    expect(accuracyOf(143, 150)).toBe(95.33);
    expect(accuracyOf(30, 30)).toBe(100);
  });

  it("is null when nothing was measured", () => {
    expect(accuracyOf(0, 0)).toBeNull();
  });
});

describe("typedScore", () => {
  /** Numbers of last week's version, which had only the key presses. */
  const pressed = (correct: number, incorrect: number) => ({ keystrokes: { correct, incorrect } });

  it("counts each slip once, however many keys were refused after it", () => {
    // "the cat sat" with the h missing: "e cat" is refused key by key, then the rest is typed.
    const s = session("the cat sat", { onError: "stopLetter" });
    type(s, "te cathe cat sat");
    const stats = computeStats(s.record());
    expect(stats.keystrokes).toEqual({ correct: 11, incorrect: 5 });
    // 11 right presses and 1 slip, 11 / 12 = 91.67%: enough to pass. By the presses it was 11 / 16 = 68.75%.
    const score = typedScore(stats);
    expect(score).toEqual({ correct: 11, total: 12 });
    expect(accuracyOf(score.correct, score.total)).toBe(91.67);
  });

  it("counts a letter left out of a key check once, where the typing goes on", () => {
    const s = session("fade jaded faded");
    type(s, "fade jded faded");
    // 4 letters and Space, 4 letters (the a is missing) and Space, 5 letters: 15 right presses, 1 slip.
    expect(typedScore(computeStats(s.record()))).toEqual({ correct: 15, total: 16 });
  });

  it("counts keys pressed at random one by one", () => {
    const s = session("jade", { onError: "stopLetter" });
    type(s, "kldjfade");
    expect(typedScore(computeStats(s.record()))).toEqual({ correct: 4, total: 8 });
  });

  it("goes by the key presses of a run that was saved before slips were counted", () => {
    expect(typedScore(pressed(50, 2))).toEqual({ correct: 50, total: 52 });
    expect(typedScore(pressed(50, 2), 0)).toEqual({ correct: 50, total: 52 });
  });

  it("counts a capital typed with the wrong Shift key as a slip", () => {
    // The Left Shift quiz: 188 keys, all the right characters, 21 capitals with the right Shift held.
    // 188 - 21 = 167 right of 188 = 88.83%: under the 90% a unit needs, so no stars.
    const score = typedScore({ ...pressed(188, 0), slips: 0, rightPresses: 188 }, 21);
    expect(score).toEqual({ correct: 167, total: 188 });
    expect(accuracyOf(score.correct, score.total)).toBe(88.83);
    expect(typingPassed(score.correct, score.total)).toBe(false);

    // One slip in 150 keys: 149 / 150 = 99.33%, still three stars.
    const one = typedScore(pressed(150, 0), 1);
    expect(accuracyOf(one.correct, one.total)).toBe(99.33);
  });

  it("never takes away more than was typed right", () => {
    expect(typedScore(pressed(3, 1), 9)).toEqual({ correct: 0, total: 4 });
    expect(typedScore(pressed(3, 1), -2)).toEqual({ correct: 3, total: 4 });
  });
});

describe("accuracySoFar", () => {
  it("is what the score would be if the typing ended now", () => {
    const s = session("the cat sat", { onError: "stopLetter" });
    expect(accuracySoFar(s)).toBe(100);
    type(s, "te cat");
    // One right t and one slip: 1 / 2.
    expect(accuracySoFar(s)).toBe(50);
    type(s, "he cat sat", 600);
    // 11 / 12 = 91.67%, and one wrong Shift would make it 10 / 12 = 83.33%.
    expect(accuracySoFar(s)).toBe(91.67);
    expect(accuracySoFar(s, 1)).toBe(83.33);
  });
});

describe("missedFirstTime", () => {
  it("lists the keys answered wrong on the first try, each once, in the order asked", () => {
    const first = [
      { kind: "place", key: "f", correct: false },
      { kind: "place", key: "j", correct: true },
      { kind: "finger", key: "k", correct: false },
      { kind: "finger", key: "f", correct: false },
    ];
    expect(missedFirstTime(first)).toEqual(["f", "k"]);
  });

  it("is empty when every answer was right", () => {
    expect(missedFirstTime([{ key: "f", correct: true }])).toEqual([]);
    expect(missedFirstTime([])).toEqual([]);
  });
});

describe("unitRun", () => {
  it("adds up the time on each step and the answers that were right first time", () => {
    const run = unitRun([
      result({ id: "u.1", kind: "read", ms: 20_000 }),
      result({ id: "u.2", kind: "press", ms: 15_000 }),
      result({ id: "u.3", kind: "place", correct: 7, total: 8, ms: 30_000 }),
      result({ id: "u.4", kind: "finger", correct: 8, total: 8, ms: 25_000 }),
    ]);
    // 20 + 15 + 30 + 25 = 90 s. 7 + 8 = 15 right of 16 = 93.75%.
    expect(run.stats.durationMs).toBe(90_000);
    expect(run.stats.accuracy).toBe(93.75);
    expect(run.stats.keystrokes).toEqual({ correct: 15, incorrect: 1 });
    expect(run.stats.chars).toEqual({ correct: 15, incorrect: 1, extra: 0, missed: 0 });
    // It is not a speed test, and there are no keystrokes to learn from.
    expect(run.stats.wpm).toBe(0);
    expect(run.stats.raw).toBe(0);
    expect(run.record.log).toEqual([]);
    expect(run.record.status).toBe("finished");
    expect(run.record.endedAt).toBe(90_000);
    expect(run.failed).toBe(false);
  });

  it("is fully accurate when nothing was asked", () => {
    const run = unitRun([result({ id: "u.1", kind: "read", ms: 5_000 }), result({ id: "u.2", kind: "press", ms: 7_000 })]);
    expect(run.stats.accuracy).toBe(100);
    expect(run.stats.durationMs).toBe(12_000);
  });

  it("counts no more than three minutes for one step, so a page left open is not practice", () => {
    expect(STEP_MAX_MS).toBe(180_000);
    const run = unitRun([result({ id: "u.1", kind: "read", ms: 600_000 }), result({ id: "u.2", kind: "press", ms: 10_000 })]);
    // 180 s (capped) + 10 s
    expect(run.stats.durationMs).toBe(190_000);
  });

  it("takes a step with no usable time as no time at all", () => {
    const odd = { ...result({ id: "u.3", kind: "read" }), ms: "long" } as unknown as StepResult;
    const run = unitRun([
      result({ id: "u.1", kind: "read" }),
      result({ id: "u.2", kind: "read", ms: -40 }),
      odd,
      result({ id: "u.4", kind: "read", ms: Number.NaN }),
    ]);
    expect(run.stats.durationMs).toBe(0);
    expect(unitRun([]).stats.durationMs).toBe(0);
  });
});

describe("summarizeUnit", () => {
  it("weighs scored steps by their keystrokes and keeps the best speed", () => {
    const summary = summarizeUnit([
      result({ id: "u.1", scored: true, correct: 48, total: 50, wpm: 22.5 }),
      result({ id: "u.2", scored: true, correct: 95, total: 100, wpm: 31 }),
    ]);
    // (48 + 95) / (50 + 100) = 143 / 150 = 95.33%
    expect(summary).toEqual({ accuracy: 95.33, wpm: 31 });
  });

  it("leaves unscored steps out", () => {
    const summary = summarizeUnit([
      result({ id: "u.1", correct: 10, total: 50, wpm: 60 }),
      result({ id: "u.2", kind: "place", correct: 1, total: 4 }),
      result({ id: "u.3", scored: true, correct: 49, total: 50, wpm: 18 }),
    ]);
    // Only u.3 counts: 49 / 50 = 98%
    expect(summary).toEqual({ accuracy: 98, wpm: 18 });
  });

  it("falls back to the typing of the key check when no step was scored", () => {
    const summary = summarizeUnit([
      result({ id: "u.1", correct: 20, total: 40, wpm: 12 }),
      result({ id: "u.9", kind: "check", correct: 27, total: 30, wpm: 15 }),
    ]);
    // 27 / 30 = 90%
    expect(summary).toEqual({ accuracy: 90, wpm: 15 });
  });

  it("has no accuracy when nothing was typed for a score", () => {
    expect(summarizeUnit([result({ id: "u.1", kind: "read" })])).toEqual({ accuracy: null, wpm: 0 });
    expect(summarizeUnit([])).toEqual({ accuracy: null, wpm: 0 });
  });
});

describe("unitPassed", () => {
  const keyUnit = [
    { id: "u.1", kind: "read" },
    { id: "u.2", kind: "type" },
    { id: "u.3", kind: "check" },
  ] as const;

  it("follows the key check when the unit has one", () => {
    expect(unitPassed(keyUnit, { "u.3": result({ id: "u.3", kind: "check", passed: true }) })).toBe(true);
    expect(unitPassed(keyUnit, { "u.3": result({ id: "u.3", kind: "check", passed: false }) })).toBe(false);
    expect(unitPassed(keyUnit, { "u.1": result({ id: "u.1", kind: "read" }) })).toBe(false);
  });

  it("needs every step finished when there is no check", () => {
    const intro = [
      { id: "i.1", kind: "read" },
      { id: "i.2", kind: "press" },
    ] as const;
    expect(unitPassed(intro, { "i.1": result({ id: "i.1", kind: "read" }) })).toBe(false);
    expect(
      unitPassed(intro, {
        "i.1": result({ id: "i.1", kind: "read" }),
        "i.2": result({ id: "i.2", kind: "press" }),
      }),
    ).toBe(true);
  });

  it("also needs 90% in the scored typing of a unit with no check", () => {
    const skill = [{ id: "s.1", kind: "type" }] as const;
    // 44 / 50 = 88%: not yet. 45 / 50 = 90%: passed.
    expect(unitPassed(skill, { "s.1": result({ id: "s.1", scored: true, correct: 44, total: 50 }) })).toBe(false);
    expect(unitPassed(skill, { "s.1": result({ id: "s.1", scored: true, correct: 45, total: 50 }) })).toBe(true);
  });

  it("is never passed for a unit with no steps", () => {
    expect(unitPassed([], {})).toBe(false);
  });
});

describe("the key check", () => {
  it("passes typing at 90% and above", () => {
    // 27 / 30 = 90% exactly; 26 / 30 = 86.67%
    expect(typingPassed(27, 30)).toBe(true);
    expect(typingPassed(26, 30)).toBe(false);
  });

  it("passes only with every key placed, every finger named and the typing passed", () => {
    expect(checkPassed({ missed: [], typing: { correct: 30, total: 30 } })).toBe(true);
    expect(checkPassed({ missed: ["e"], typing: { correct: 30, total: 30 } })).toBe(false);
    expect(checkPassed({ missed: [], typing: { correct: 20, total: 30 } })).toBe(false);
  });

  it("does not ask for typing when the check has none", () => {
    expect(checkPassed({ missed: [], typing: null })).toBe(true);
    expect(checkPassed({ missed: ["f"], typing: null })).toBe(false);
  });

  it("reviews each key once, or as a miss then a pass when it took a second go", () => {
    expect(reviewAnswers(["e", "i"], new Set(), new Set(), true)).toEqual([
      { key: "e", correct: true },
      { key: "i", correct: true },
    ]);
    expect(reviewAnswers(["e", "i"], new Set(["e"]), new Set(), true)).toEqual([
      { key: "e", correct: false },
      { key: "e", correct: true },
      { key: "i", correct: true },
    ]);
    expect(reviewAnswers(["e", "i"], new Set(["e"]), new Set(["e"]), true)).toEqual([
      { key: "e", correct: false },
      { key: "i", correct: true },
    ]);
  });

  it("counts every key as missed when the typing part failed", () => {
    expect(reviewAnswers(["e"], new Set(), new Set(), false)).toEqual([{ key: "e", correct: false }]);
  });
});

describe("afterAnswer", () => {
  it("drops a key that was answered right", () => {
    expect(afterAnswer(["e", "i", "d"], true)).toEqual(["i", "d"]);
  });

  it("brings a missed key back two questions later", () => {
    expect(afterAnswer(["e", "i", "d", "k"], false)).toEqual(["i", "d", "e", "k"]);
  });

  it("asks again as late as it can when few keys are left", () => {
    expect(afterAnswer(["e", "i"], false)).toEqual(["i", "e"]);
    expect(afterAnswer(["e"], false)).toEqual(["e"]);
  });

  it("leaves the queue it was given untouched", () => {
    const queue = ["e", "i"];
    afterAnswer(queue, false);
    expect(queue).toEqual(["e", "i"]);
  });
});

describe("lastAttempt", () => {
  const tokens: Token[] = [
    { text: "ab", sep: " " },
    { text: "c", sep: "" },
  ];

  it("reports a rejected key as a first-try miss, and the fix after it as not a first try", () => {
    const s = new TypingSession(tokens, { onError: "stopLetter" });
    s.input("x", 0);
    expect(lastAttempt(s.log)).toEqual({ key: "a", correct: false, first: true });
    s.input("a", 10);
    expect(lastAttempt(s.log)).toEqual({ key: "a", correct: true, first: false });
    s.input("b", 20);
    expect(lastAttempt(s.log)).toEqual({ key: "b", correct: true, first: true });
  });

  it("reports the space that submits a word", () => {
    const s = new TypingSession(tokens);
    s.input("a", 0);
    s.input("b", 10);
    s.input(" ", 20);
    expect(lastAttempt(s.log)).toEqual({ key: " ", correct: true, first: true });
  });

  it("looks past the end-of-text marker to the last key", () => {
    const s = new TypingSession(tokens);
    for (const [i, ch] of [..."ab c"].entries()) s.input(ch, i * 10);
    expect(s.status).toBe("finished");
    expect(lastAttempt(s.log)).toEqual({ key: "c", correct: true, first: true });
  });

  it("does not count a retyped letter as a first try", () => {
    const s = new TypingSession(tokens);
    s.input("x", 0);
    expect(lastAttempt(s.log)).toEqual({ key: "a", correct: false, first: true });
    s.backspace(10);
    expect(lastAttempt(s.log)).toBeNull();
    s.input("a", 20);
    expect(lastAttempt(s.log)).toEqual({ key: "a", correct: true, first: false });
  });

  it("has no key for a letter typed past the end of a word", () => {
    const s = new TypingSession(tokens);
    for (const [i, ch] of [..."abz"].entries()) s.input(ch, i * 10);
    expect(lastAttempt(s.log)).toEqual({ key: null, correct: false, first: true });
  });

  it("is null for an empty log", () => {
    expect(lastAttempt([])).toBeNull();
  });
});

describe("restorePlace", () => {
  const ids = ["u.1", "u.2", "u.3"];
  const done = result({ id: "u.1", kind: "read" });

  it("starts at the first step when nothing was saved", () => {
    expect(restorePlace(null, ids)).toEqual({ index: 0, results: {}, runs: {} });
  });

  it("returns to the saved step with the results so far", () => {
    const raw = JSON.stringify({ v: 1, index: 1, results: { "u.1": done }, runs: {} });
    expect(restorePlace(raw, ids)).toEqual({ index: 1, results: { "u.1": done }, runs: {} });
  });

  it("starts again when the saved data is not usable", () => {
    const fresh = { index: 0, results: {}, runs: {} };
    expect(restorePlace("not json", ids)).toEqual(fresh);
    expect(restorePlace(JSON.stringify({ v: 2, index: 1 }), ids)).toEqual(fresh);
    expect(restorePlace(JSON.stringify({ v: 1, index: 3, results: {}, runs: {} }), ids)).toEqual(fresh);
    expect(restorePlace(JSON.stringify({ v: 1, index: -1, results: {}, runs: {} }), ids)).toEqual(fresh);
    expect(restorePlace(JSON.stringify({ v: 1, index: 1.5, results: {}, runs: {} }), ids)).toEqual(fresh);
    expect(restorePlace(JSON.stringify([1, 2]), ids)).toEqual(fresh);
  });

  it("drops results for steps the unit does not have, and results of the wrong shape", () => {
    const raw = JSON.stringify({
      v: 1,
      index: 2,
      results: { "u.1": done, "old.7": result({ id: "old.7" }), "u.2": { id: "u.2", correct: "many" } },
      runs: { "old.7": {}, "u.1": { stats: {}, record: {}, failed: false } },
    });
    expect(restorePlace(raw, ids)).toEqual({
      index: 2,
      results: { "u.1": done },
      runs: { "u.1": { stats: {}, record: {}, failed: false } },
    });
  });
});

describe("showsSpeed", () => {
  it("is off until the fluency stage and on from there", () => {
    expect(showsSpeed("keyboard")).toBe(false);
    expect(showsSpeed("home")).toBe(false);
    expect(showsSpeed("capitals")).toBe(false);
    expect(showsSpeed("editing")).toBe(false);
    expect(showsSpeed("fluency")).toBe(true);
    expect(showsSpeed("numbers")).toBe(true);
    expect(showsSpeed("mastery")).toBe(true);
  });
});

describe("encouragementFor", () => {
  it("has one different sentence for each number of stars", () => {
    const lines = ([0, 1, 2, 3] as const).map((stars) => encouragementFor(stars));
    expect(new Set(lines).size).toBe(4);
    for (const line of lines) expect(line.length).toBeGreaterThan(10);
  });
});

describe("nextStarHint", () => {
  it("says nothing when there is no star to add: not passed yet, or all three earned", () => {
    expect(nextStarHint({ stars: 0, quizAccuracy: 80, wpm: 0, speedGoal: null })).toBeNull();
    expect(nextStarHint({ stars: 3, quizAccuracy: 99, wpm: 0, speedGoal: null })).toBeNull();
  });

  it("points one star at 95% accuracy", () => {
    expect(nextStarHint({ stars: 1, quizAccuracy: 91, wpm: 0, speedGoal: null })).toContain("95%");
  });

  it("points two stars at 98% accuracy, at the speed goal, or at both", () => {
    expect(nextStarHint({ stars: 2, quizAccuracy: 96, wpm: 0, speedGoal: null })).toBe("Three stars need 98% accuracy.");
    expect(nextStarHint({ stars: 2, quizAccuracy: 99, wpm: 20, speedGoal: 25 })).toBe(
      "Three stars need 25 WPM. Your accuracy is already there.",
    );
    expect(nextStarHint({ stars: 2, quizAccuracy: 96, wpm: 20, speedGoal: 25 })).toBe(
      "Three stars need 98% accuracy at 25 WPM.",
    );
    // Fast enough already: only accuracy is missing.
    expect(nextStarHint({ stars: 2, quizAccuracy: 96, wpm: 30, speedGoal: 25 })).toBe("Three stars need 98% accuracy.");
  });
});

describe("the learner's place in the course (useCourse)", () => {
  const unit = (stars: 0 | 1 | 2 | 3): UnitProgress => ({
    stars,
    checkPassed: stars > 0,
    bestAccuracy: 90,
    bestWpm: 0,
    attempts: 1,
    completedAt: stars > 0 ? 1 : null,
  });
  const all = Object.fromEntries(UNIT_LIST.map((u) => [u.id, unit(3)]));
  const last = UNIT_LIST[UNIT_LIST.length - 1].id;
  const fluency = unitsOfStage("fluency")[0].id;

  it("lists learned units in course order and leaves out units only tried", () => {
    const units = { "home-dk": unit(1), "keyboard-tour": unit(3), "home-fj": unit(0) };
    expect(completedUnitIds(units)).toEqual(["keyboard-tour", "home-dk"]);
  });

  it("continues with the first unit that is not learned", () => {
    expect(nextUnit({})?.id).toBe("keyboard-tour");
    expect(nextUnit({ "keyboard-tour": unit(2) })?.id).toBe("keyboard-home-position");
    // A unit that was tried but not passed is still next.
    expect(nextUnit({ "keyboard-tour": unit(0) })?.id).toBe("keyboard-tour");
    expect(nextUnit(all)).toBeNull();
  });

  it("starts someone who already types further into the course", () => {
    expect(nextUnit({}, "new")?.id).toBe("keyboard-tour");
    expect(nextUnit({}, "relearner")?.id).toBe("keyboard-home-position");
    expect(nextUnit({}, "experienced")?.id).toBe(fluency);
    expect(nextUnit({ [fluency]: unit(3) }, "experienced")?.id).toBe(unitsOfStage("fluency")[1].id);
  });

  it("offers the skipped early units once everything after the starting point is learned", () => {
    const fromFluency = Object.fromEntries(
      UNIT_LIST.slice(UNIT_LIST.findIndex((u) => u.id === fluency)).map((u) => [u.id, unit(3)]),
    );
    expect(nextUnit(fromFluency, "experienced")?.id).toBe("keyboard-tour");
  });

  it("goes on to the following unit after a lesson, or to wherever Continue points", () => {
    expect(unitAfter("home-fj", {})?.id).toBe("home-dk");
    // The following unit is already learned: fall back to the first one that is not.
    expect(unitAfter("home-fj", { "home-dk": unit(3) })?.id).toBe("keyboard-tour");
    expect(unitAfter(last, {})?.id).toBe("keyboard-tour");
    expect(unitAfter(last, all)).toBeNull();
  });

  it("knows the keys of the learned units", () => {
    expect(knownKeys({ "home-fj": unit(1), "home-dk": unit(0) })).toEqual(["f", "j", " "]);
  });

  it("counts units, tries and stars", () => {
    const counts = courseCounts({ "keyboard-tour": unit(3), "home-fj": unit(2), "home-dk": unit(0), "not-a-unit": unit(3) });
    // 2 learned of 81; 3 opened; 3 + 2 + 0 = 5 stars of 81 * 3 = 243.
    expect(counts).toEqual({ units: 81, learned: 2, tried: 3, stars: 5, maxStars: 243, fraction: 2 / 81 });
  });
});
