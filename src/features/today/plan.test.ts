import { describe, expect, it } from "vitest";
import type { TypistNumbers } from "./fast";
import {
  BACK_REVIEW_CAP,
  REVIEW_CAP,
  TEXT_SECONDS,
  WEAK_SECONDS,
  allowedKeys,
  dayStateFrom,
  freshDay,
  markDone,
  markLearned,
  pinPlan,
  planSession,
  skipUnits,
  startReview,
  stateKey,
  textKind,
  type DayState,
  type PlanInput,
  type PlanUnit,
} from "./plan";

const TODAY = "2026-12-26";
const YESTERDAY = "2026-12-25";

const HOME = [..."fjdksla;"];
const LETTERS = [..."abcdefghijklmnopqrstuvwxyz"];

const UNIT: PlanUnit = { id: "top-ei", title: "E and I", newKeys: ["e", "i"], minutes: 11 };
const AFTER: PlanUnit = { id: "top-ru", title: "R and U", newKeys: ["r", "u"], minutes: 11 };

/** A learner part-way through the home row, with three keys due. */
function input(over: Partial<PlanInput> = {}): PlanInput {
  return {
    due: ["f", "j", "d"],
    nextUnit: UNIT,
    knownKeys: [...HOME, "g", "h", " "],
    profile: "new",
    minutesGoal: 10,
    doneToday: freshDay(TODAY),
    ...over,
  };
}

const ids = (over: Partial<PlanInput> = {}) => planSession(input(over)).parts.map((p) => p.id);

/** A day as last week's version of the site left it: the unit it offered, and no plan. */
const offered = (unit: PlanUnit): DayState => ({ ...freshDay(TODAY), unit });
/** The day as this version leaves it when it is first opened. */
const opened = (over: Partial<PlanInput> = {}, at = 8): DayState => pinPlan(freshDay(TODAY), input(over), at);
/** Learned on this day, whatever unit is asked about. */
const learnedOn = (day: string, ...units: string[]) => (id: string) => (units.includes(id) ? { at: 99, day } : null);

describe("planSession: order", () => {
  it("runs reviews, new keys, weak keys, real text, then the recap", () => {
    expect(ids()).toEqual(["review", "new", "weak", "text", "recap"]);
  });

  it("starts at the first part that is not done", () => {
    const plan = planSession(input());
    expect(plan.current).toBe("review");
    expect(plan.start).toBe(false);
  });
});

describe("planSession: reviews", () => {
  it("reviews every key that is due, most overdue first", () => {
    const review = planSession(input()).parts[0];
    expect(review).toMatchObject({ id: "review", keys: ["f", "j", "d"], waiting: 0, done: false });
  });

  it("caps a session at 12 keys and leaves the rest for another day", () => {
    const due = [..."abcdefghijklmno"]; // 15 keys due
    const review = planSession(input({ due })).parts[0];
    expect(REVIEW_CAP).toBe(12);
    expect(review).toMatchObject({ id: "review", keys: [..."abcdefghijkl"], waiting: 3 });
    // 12 keys at half a minute each.
    expect(review.minutes).toBe(6);
  });

  it("rounds a short round up to a whole minute", () => {
    // 3 keys at half a minute each is 1.5 minutes.
    expect(planSession(input()).parts[0].minutes).toBe(2);
    expect(planSession(input({ due: ["f"] })).parts[0].minutes).toBe(1);
  });

  it("has no review part when nothing is due", () => {
    expect(ids({ due: [] })).toEqual(["new", "weak", "text", "recap"]);
  });

  it("keeps the round it started with, whatever is due later in the day", () => {
    const started = startReview(freshDay(TODAY), ["f", "j", "d"]);
    // After the round only the missed key is due again, plus one that came due meanwhile.
    const review = planSession(input({ due: ["j", "s"], doneToday: started })).parts[0];
    expect(review).toMatchObject({ id: "review", keys: ["f", "j", "d"], waiting: 1 });
  });

  it("still shows a finished round when nothing is due any more", () => {
    const done = markDone(startReview(freshDay(TODAY), ["f", "j"]), "review", { at: 1, skipped: false });
    const plan = planSession(input({ due: [], doneToday: done }));
    expect(plan.parts[0]).toMatchObject({ id: "review", keys: ["f", "j"], done: true });
    expect(plan.current).toBe("new");
  });
});

describe("planSession: new keys", () => {
  it("offers the next course unit", () => {
    const part = planSession(input()).parts[1];
    expect(part).toMatchObject({ id: "new", unit: UNIT, minutes: 11, first: false, done: false });
  });

  it("has no new-keys part when the course is finished", () => {
    expect(ids({ nextUnit: null })).toEqual(["review", "weak", "text", "recap"]);
  });

  it("keeps offering the unit it offered this morning, so it can show as done", () => {
    const pinned = offered(UNIT);
    const done = markDone(pinned, "new", { at: 1, skipped: false });
    const plan = planSession(input({ nextUnit: AFTER, doneToday: done }));
    expect(plan.parts[1]).toMatchObject({ id: "new", unit: UNIT, done: true });
  });

  it("can be skipped", () => {
    const skipped = markDone(offered(UNIT), "new", { at: 1, skipped: true });
    const plan = planSession(input({ due: [], doneToday: skipped }));
    expect(plan.parts[0]).toMatchObject({ id: "new", done: true });
    expect(plan.current).toBe("weak");
  });
});

describe("planSession: weak keys and real text", () => {
  it("drills weak keys for two minutes over the keys the learner knows", () => {
    const weak = planSession(input()).parts[2];
    expect(WEAK_SECONDS).toBe(120);
    expect(weak).toMatchObject({ id: "weak", seconds: 120, minutes: 2, keys: [...HOME, "g", "h"] });
  });

  it("needs two keys before there is anything to drill", () => {
    expect(ids({ due: [], knownKeys: ["f", " "] })).toEqual(["new", "recap"]);
    expect(ids({ due: [], knownKeys: ["f", "j", " "] })).toEqual(["new", "weak", "recap"]);
  });

  it("gives stage phrases for about a minute once the home keys are known", () => {
    const text = planSession(input({ knownKeys: [...HOME, " "] })).parts[3];
    expect(TEXT_SECONDS).toBe(60);
    expect(text).toMatchObject({ id: "text", source: "phrases", seconds: 60, minutes: 1 });
  });

  it("has no real text before the home keys are all known", () => {
    expect(ids({ knownKeys: [..."fjdksl", " "] })).toEqual(["review", "new", "weak", "recap"]);
  });

  it("moves on to sentences once the whole alphabet is known", () => {
    const text = planSession(input({ knownKeys: [...LETTERS, ";", ",", ".", "/", " "] })).parts[3];
    expect(text).toMatchObject({ id: "text", source: "sentences" });
  });
});

describe("planSession: who gets what", () => {
  it("offers a learner who has not started only the first unit, and flags them for the start page", () => {
    const plan = planSession(input({ due: [], knownKeys: [" "], profile: null }));
    expect(plan.start).toBe(true);
    expect(plan.parts.map((p) => p.id)).toEqual(["new", "recap"]);
    expect(plan.parts[0]).toMatchObject({ id: "new", first: true });
  });

  it("treats a learner who has only done the keyboard tour as started", () => {
    const plan = planSession(input({ due: [], knownKeys: [" "], started: true }));
    expect(plan.start).toBe(false);
    expect(plan.parts[0]).toMatchObject({ id: "new", first: false });
  });

  it("gives an experienced typist who is learning the letters again the course, like anybody else", () => {
    expect(ids({ due: [], knownKeys: [" "], profile: "experienced", started: true, learningLetters: true })).toEqual([
      "new",
      "weak",
      "text",
      "recap",
    ]);
  });
});

/** The five units of the introduction, as src/content/curriculum/units.ts has them, and what follows. */
const step = (id: string, minutes: number, newKeys = ""): PlanUnit => ({ id, title: id, newKeys: [...newKeys], minutes });
const INTRO = [step("tour", 5), step("home", 3), step("fingers", 4), step("space", 4), step("posture", 4), step("fj", 9, "fj"), step("dk", 10, "dk")];
/** The day of someone who has learned the first `n` of them and knows no letter yet. */
const introDay = (n: number, over: Partial<PlanInput> = {}) =>
  input({ due: [], knownKeys: [" "], started: n > 0, nextUnit: INTRO[n], upcoming: INTRO.slice(n + 1), ...over });
const unitsOf = (n: number, over: Partial<PlanInput> = {}) =>
  planSession(introDay(n, over)).parts.flatMap((p) => ("unit" in p ? [p.unit.id] : []));

describe("the first days", () => {
  it("fit the five units without letters into two days, and F and J into the third", () => {
    // 5, then 5 + 3 = 8 is still under 10, then 8 + 4 = 12 is enough.
    expect(unitsOf(0)).toEqual(["tour", "home", "fingers"]);
    expect(planSession(introDay(0)).minutes).toBe(12);
    // 4 + 4 = 8 is under 10, but the next one teaches keys.
    expect(unitsOf(3)).toEqual(["space", "posture"]);
    expect(planSession(introDay(3)).minutes).toBe(8);
    expect(unitsOf(5)).toEqual(["fj"]);
  });

  it("have a part for each unit, done one after the other", () => {
    const state = pinPlan(freshDay(TODAY), introDay(0), 8);
    expect(planSession({ ...introDay(0), doneToday: state }).parts.map((p) => p.id)).toEqual(["new", "unit:home", "unit:fingers", "recap"]);
    const one = markLearned(state, learnedOn(TODAY, "tour"));
    // The course has moved on by then. The plan has not.
    const plan = planSession({ ...introDay(1), doneToday: one });
    expect(plan.parts.map((p) => p.id)).toEqual(["new", "unit:home", "unit:fingers", "recap"]);
    expect(plan.current).toBe("unit:home");
    expect(plan.minutesLeft).toBe(7);
    const all = markLearned(one, learnedOn(TODAY, "tour", "home", "fingers"));
    expect(planSession({ ...introDay(3), doneToday: all }).current).toBe("recap");
  });

  it("never have two units with new keys", () => {
    const later = [step("sl", 4, "sl"), step("a", 4, "a;"), step("review", 4)];
    expect(unitsOf(5, { nextUnit: later[0], upcoming: later.slice(1) })).toEqual(["sl"]);
    // After the new keys of the day a short unit without any still fits.
    expect(unitsOf(5, { nextUnit: later[1], upcoming: [later[2], later[2]] })).toEqual(["a", "review", "review"]);
  });

  it("count the reviews and the drills: a day that is long enough gets one unit", () => {
    // Reviews 2 + unit 5 + weak keys 2 + text 1 = 10.
    const over = { nextUnit: step("caps-lock", 5), upcoming: [step("arrows", 6)] };
    expect(ids(over)).toEqual(["review", "new", "weak", "text", "recap"]);
    // Without the reviews it is 8, and the next one is added.
    expect(ids({ ...over, due: [] })).toEqual(["new", "unit:arrows", "weak", "text", "recap"]);
  });

  it("let a learner skip the units that are left, and leave the ones that are done", () => {
    const state = markLearned(pinPlan(freshDay(TODAY), introDay(0), 8), learnedOn(TODAY, "tour"));
    const skipped = skipUnits(state, 9);
    expect(skipped.done).toEqual({
      new: { at: 99, skipped: false },
      "unit:home": { at: 9, skipped: true },
      "unit:fingers": { at: 9, skipped: true },
    });
    expect(planSession({ ...introDay(1), doneToday: skipped }).current).toBe("recap");
  });
});

describe("a day after a break", () => {
  const fifteen = [..."fjdksla;ghnbvcm"];
  const back = (over: Partial<PlanInput> = {}) => planSession(input({ daysAway: 10, ...over }));

  it("is an easy day: fewer reviews, words, easy text, and nothing new", () => {
    const plan = back({ due: fifteen });
    expect(plan.kind).toBe("back");
    expect(plan.away).toBe(10);
    expect(plan.parts.map((p) => p.id)).toEqual(["review", "weak", "text", "recap"]);
    expect(BACK_REVIEW_CAP).toBe(8);
    expect(plan.parts[0]).toMatchObject({ keys: fifteen.slice(0, 8), waiting: 7, minutes: 4 });
    // 4 + 2 + 1. The same day without a break: 6 + 11 + 2 + 1 = 20.
    expect(plan.minutes).toBe(7);
    expect(planSession(input({ due: fifteen })).minutes).toBe(20);
  });

  it("begins at seven days, and not for someone who has never practised", () => {
    expect(back({ daysAway: 6 }).kind).toBe("usual");
    expect(back({ daysAway: 7 }).kind).toBe("back");
    expect(back({ daysAway: null }).kind).toBe("usual");
  });

  it("keeps the next unit at hand", () => {
    expect(back().later).toEqual({ unit: UNIT, why: "back" });
    expect(back({ nextUnit: null }).later).toBeNull();
  });

  it("shows the unit as done once the learner has learned it anyway", () => {
    const state = markLearned(opened({ daysAway: 10 }), learnedOn(TODAY, UNIT.id));
    const plan = back({ doneToday: state, nextUnit: AFTER });
    expect(plan.parts[1]).toMatchObject({ id: "new", unit: UNIT, done: true });
    expect(plan.later).toBeNull();
  });

  it("drills the keys missed in the reviews", () => {
    const state = { ...opened({ daysAway: 10 }), review: { keys: ["f", "j", "d"], first: { f: false, j: true, d: false }, again: ["f", "d"] } };
    expect(back({ doneToday: state }).parts.find((p) => p.id === "weak")).toMatchObject({ missed: ["f", "d"] });
    // On any other day the drill goes by the learner's figures, as always.
    expect(planSession(input({ doneToday: { ...state, plan: null } })).parts.find((p) => p.id === "weak")).toMatchObject({ missed: null });
    expect(back({ due: [] }).parts[0]).toMatchObject({ id: "weak", missed: null });
  });

  it("types phrases, which are easier than sentences, once the learner has the keys for them", () => {
    const text = (knownKeys: string[], profile: PlanInput["profile"] = "new") =>
      back({ knownKeys, profile }).parts.find((p) => p.id === "text");
    expect(text([...LETTERS, ";", ",", ".", "/", " "])).toMatchObject({ source: "phrases", minutes: 1 });
    // The phrases need the semicolon. Someone who never met it here types sentences in small letters.
    expect(text([" "], "experienced")).toMatchObject({ source: "sentences" });
  });

  it("goes on with the course for someone who has nothing to forget yet, and still says how long it was", () => {
    const plan = planSession(introDay(1, { daysAway: 12 }));
    expect(plan.kind).toBe("usual");
    expect(plan.away).toBe(12);
    // 3 + 4 = 7, then 11.
    expect(plan.parts.map((p) => p.id)).toEqual(["new", "unit:fingers", "unit:space", "recap"]);
    expect(plan.later).toBeNull();
  });
});

describe("a day with much forgotten", () => {
  const five = [..."fjdks"];
  /** The day after its reviews, with the first `right` of them remembered. */
  const after = (keys: string[], right: number, over: Partial<PlanInput> = {}) => {
    const first = Object.fromEntries(keys.map((key, i) => [key, i < right]));
    const state = markDone({ ...opened({ due: keys, ...over }), review: { keys, first, again: keys.slice(right) } }, "review", { at: 9, skipped: false });
    return planSession(input({ due: [], doneToday: state, ...over }));
  };

  it("holds the new keys back below 70%", () => {
    // 3 of 5 are 60%, 4 of 5 are 80%.
    expect(after(five, 3).parts.map((p) => p.id)).toEqual(["review", "weak", "text", "recap"]);
    expect(after(five, 3).later).toEqual({ unit: UNIT, why: "forgot" });
    expect(after(five, 4).later).toBeNull();
    // 7 of 10 are 70%, which is enough.
    expect(after([..."fjdksla;gh"], 7).later).toBeNull();
    expect(after([..."fjdksla;gh"], 6).later).not.toBeNull();
  });

  it("does not judge by fewer than five reviews", () => {
    expect(after([..."fjdk"], 0).later).toBeNull();
  });

  it("waits until the round is over", () => {
    const state = { ...opened({ due: five }), review: { keys: five, first: Object.fromEntries(five.map((k) => [k, false])), again: [] } };
    expect(planSession(input({ due: five, doneToday: state })).parts.map((p) => p.id)).toContain("new");
  });

  it("does not hold back a unit that teaches no new keys: it is just the thing", () => {
    expect(after(five, 0, { nextUnit: step("home-review", 10) }).later).toBeNull();
  });

  it("leaves a unit that is done or skipped already where it is", () => {
    const keys = five;
    const first = Object.fromEntries(keys.map((key) => [key, false]));
    let state = markDone({ ...opened({ due: keys }), review: { keys, first, again: keys } }, "review", { at: 9, skipped: false });
    state = markLearned(state, learnedOn(TODAY, UNIT.id));
    const plan = planSession(input({ due: [], doneToday: state }));
    expect(plan.parts.map((p) => p.id)).toEqual(["review", "new", "weak", "text", "recap"]);
    expect(plan.later).toBeNull();
  });
});

describe("a day for someone who types already", () => {
  const numbers: TypistNumbers = { wpm: 64, accuracy: 97, slowPairs: ["ed"] };
  const fast = (over: Partial<PlanInput> = {}) => planSession(input({ due: [], knownKeys: [" "], profile: "experienced", numbers, ...over }));

  it("is about ten minutes: weak keys, a speed drill, a steady drill, real text and the recap", () => {
    const plan = fast();
    expect(plan.kind).toBe("fast");
    expect(plan.start).toBe(false);
    expect(plan.parts.map((p) => p.id)).toEqual(["weak", "speed", "steady", "text", "recap"]);
    expect(plan.parts[0]).toMatchObject({ id: "weak", keys: LETTERS });
    // 2 + 3 + 3 + 2
    expect(plan.minutes).toBe(10);
    expect(plan.parts[3]).toMatchObject({ id: "text", source: "quote", drill: { mode: "quotes" } });
    // Nothing of the course is held out to someone who has not opened it.
    expect(plan.later).toBeNull();
  });

  it("keeps the course at hand for someone who has begun it after the letters, and their reviews", () => {
    const plan = fast({ started: true, due: ["?", ":"], nextUnit: step("numbers-47", 10, "47") });
    expect(plan.parts.map((p) => p.id)).toEqual(["review", "weak", "speed", "steady", "text", "recap"]);
    expect(plan.later).toMatchObject({ unit: { id: "numbers-47" }, why: "fast" });
  });

  it("is an easy day after a break, like everybody's", () => {
    const plan = fast({ daysAway: 9 });
    expect(plan.kind).toBe("back");
    expect(plan.parts.map((p) => p.id)).toEqual(["weak", "text", "recap"]);
  });

  it("is only for those who said they type already", () => {
    expect(planSession(input({ due: [], knownKeys: [...LETTERS, " "], nextUnit: null, numbers })).kind).toBe("usual");
  });
});

describe("the plan of a day", () => {
  it("stays as it was when the day was first opened, whatever happens later", () => {
    const state = opened({ due: [], nextUnit: step("caps-lock", 3), upcoming: [step("arrows", 6)], knownKeys: [..."fj", " "] });
    expect(state.unit).toEqual(step("caps-lock", 3));
    const morning = planSession(input({ due: [], doneToday: state, knownKeys: [..."fj", " "] }));
    // By the evening more keys are known, the course is further, and the learner looks like one who types already.
    const evening = planSession(
      input({ due: [], doneToday: state, knownKeys: [...LETTERS, " "], nextUnit: AFTER, upcoming: [UNIT], profile: "experienced", daysAway: 30 }),
    );
    expect(evening.parts.map((p) => p.id)).toEqual(morning.parts.map((p) => p.id));
    expect(evening.parts.map((p) => p.id)).toEqual(["new", "unit:arrows", "weak", "recap"]);
    expect(evening.kind).toBe("usual");
    expect(pinPlan(state, input({ daysAway: 30 }), 99)).toBe(state);
  });

  it("comes back whole from the database", () => {
    for (const over of [
      { due: [], nextUnit: step("caps-lock", 3), upcoming: [step("arrows", 6)] },
      { daysAway: 10 },
      { due: [], knownKeys: [" "], profile: "experienced" as const },
    ]) {
      const state = markDone(opened(over), "speed", { at: 5, skipped: false, wpm: 60, accuracy: 97 });
      expect(state.plan).not.toBeNull();
      expect(dayStateFrom(JSON.parse(JSON.stringify(state)), TODAY)).toEqual(state);
    }
  });

  it("leaves a day that last week's version has begun as that version shows it", () => {
    const old = { day: TODAY, review: null, unit: UNIT, done: { weak: { at: 5, skipped: false, wpm: 20, accuracy: 95 } } };
    const state = pinPlan(dayStateFrom(old, TODAY), input({ due: [], upcoming: [step("review", 4)], daysAway: 10, profile: "experienced" }), 9);
    const plan = planSession(input({ due: [], doneToday: state, daysAway: 10, profile: "experienced" }));
    expect(plan.kind).toBe("usual");
    expect(plan.parts.map((p) => p.id)).toEqual(["new", "weak", "text", "recap"]);
    expect(plan.parts[0]).toMatchObject({ unit: UNIT });
    expect(state.done).toEqual(old.done);
  });

  it("is worked out again when what was saved of it makes no sense", () => {
    const state = JSON.parse(JSON.stringify(opened({ due: [], knownKeys: [" "], profile: "experienced" })));
    for (const plan of [5, {}, { ...state.plan, at: "x" }, { ...state.plan, units: [{ id: 3 }] }, { ...state.plan, drills: { speed: {} } }]) {
      expect(dayStateFrom({ ...state, plan }, TODAY).plan, JSON.stringify(plan)).toBeNull();
    }
    const strange = { ...state.plan, drills: { ...state.plan.drills, speed: { ...state.plan.drills.speed, mode: "dance" } } };
    expect(dayStateFrom({ ...state, plan: strange }, TODAY).plan).toBeNull();
  });
});

describe("planSession: minutes", () => {
  it("adds up the estimates of the parts", () => {
    const plan = planSession(input());
    // reviews 2 + new keys 11 + weak keys 2 + real text 1 + recap 0
    expect(plan.minutes).toBe(16);
    expect(plan.minutesLeft).toBe(16);
    expect(plan.goalMinutes).toBe(10);
    expect(plan.coversGoal).toBe(true);
  });

  it("counts only what is left once parts are done", () => {
    let state = markDone(startReview(freshDay(TODAY), ["f", "j", "d"]), "review", { at: 1, skipped: false });
    state = markDone({ ...state, unit: UNIT }, "new", { at: 2, skipped: true });
    const plan = planSession(input({ doneToday: state }));
    // weak keys 2 + real text 1
    expect(plan.minutesLeft).toBe(3);
    expect(plan.minutes).toBe(16);
    expect(plan.current).toBe("weak");
  });

  it("says when the session alone falls short of the daily goal", () => {
    // weak keys 2 + real text 1 = 3 minutes against a goal of 10
    const plan = planSession(input({ due: [], nextUnit: null }));
    expect(plan.minutes).toBe(3);
    expect(plan.coversGoal).toBe(false);
  });

  it("has nothing current once every part is done", () => {
    let state = freshDay(TODAY);
    for (const id of ["weak", "text", "recap"] as const) state = markDone(state, id, { at: 1, skipped: false });
    const plan = planSession(input({ due: [], nextUnit: null, doneToday: state }));
    expect(plan.current).toBeNull();
    expect(plan.minutesLeft).toBe(0);
  });
});

describe("allowedKeys and textKind", () => {
  it("drops the space and keeps course order", () => {
    expect(allowedKeys(["f", "j", " "], "new")).toEqual(["f", "j"]);
  });

  it("gives an experienced typist every letter, plus whatever else the course has covered", () => {
    expect(allowedKeys([" "], "experienced")).toEqual(LETTERS);
    expect(allowedKeys(["f", "?", " "], "experienced")).toEqual([...LETTERS, "?"]);
  });

  it("picks phrases, sentences or nothing", () => {
    expect(textKind(["f", "j"])).toBeNull();
    expect(textKind(HOME)).toBe("phrases");
    expect(textKind(LETTERS)).toBe("sentences");
  });
});

describe("the day's saved state", () => {
  it("is stored under a key that names the day", () => {
    expect(stateKey(TODAY)).toBe("today.2026-12-26");
  });

  it("carries on from what was saved earlier the same day", () => {
    const saved = markDone(startReview(offered(UNIT), ["f", "j"]), "review", {
      at: 5,
      skipped: false,
    });
    // What comes back from the database is plain JSON.
    const restored = dayStateFrom(JSON.parse(JSON.stringify(saved)), TODAY);
    expect(restored).toEqual(saved);
    expect(planSession(input({ doneToday: restored })).current).toBe("new");
  });

  it("starts fresh on a new day", () => {
    const yesterday: DayState = markDone(startReview(freshDay(YESTERDAY), ["f"]), "review", { at: 5, skipped: false });
    const state = dayStateFrom(yesterday, TODAY);
    expect(state).toEqual(freshDay(TODAY));
    const plan = planSession(input({ doneToday: state }));
    expect(plan.parts.every((p) => !p.done)).toBe(true);
    expect(plan.current).toBe("review");
  });

  it("starts fresh when nothing usable was saved", () => {
    expect(dayStateFrom(undefined, TODAY)).toEqual(freshDay(TODAY));
    expect(dayStateFrom("nonsense", TODAY)).toEqual(freshDay(TODAY));
    expect(dayStateFrom({ day: TODAY, review: { keys: "f" }, unit: 3, done: [] }, TODAY)).toEqual(freshDay(TODAY));
  });

  it("drops parts it does not know and results that are not numbers", () => {
    const state = dayStateFrom(
      { day: TODAY, review: null, unit: null, done: { weak: { at: 7, skipped: false, wpm: "fast" }, dance: { at: 1 } } },
      TODAY,
    );
    expect(state.done).toEqual({ weak: { at: 7, skipped: false } });
  });

  it("marks today's unit as done once it has been learned today", () => {
    const pinned = offered(UNIT);
    const learned = markLearned(pinned, learnedOn(TODAY, UNIT.id));
    expect(learned.done.new).toEqual({ at: 99, skipped: false });
    expect(planSession(input({ due: [], doneToday: learned })).current).toBe("weak");
  });

  it("leaves the unit open when it was learned on another day, or not at all", () => {
    const pinned = offered(UNIT);
    expect(markLearned(pinned, learnedOn(YESTERDAY, UNIT.id))).toBe(pinned);
    expect(markLearned(pinned, learnedOn(TODAY))).toBe(pinned);
    expect(markLearned(freshDay(TODAY), learnedOn(TODAY, UNIT.id))).toEqual(freshDay(TODAY));
  });

  it("does not overwrite a unit that was skipped or already marked", () => {
    const skipped = markDone(offered(UNIT), "new", { at: 1, skipped: true });
    expect(markLearned(skipped, learnedOn(TODAY, UNIT.id))).toBe(skipped);
  });

  it("never changes the state it is given", () => {
    const before = freshDay(TODAY);
    markDone(before, "weak", { at: 1, skipped: false });
    startReview(before, ["f"]);
    pinPlan(before, input(), 8);
    skipUnits(before, 8);
    expect(before).toEqual(freshDay(TODAY));
  });
});
