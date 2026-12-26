import { describe, expect, it } from "vitest";
import {
  REVIEW_CAP,
  TEXT_SECONDS,
  WEAK_SECONDS,
  allowedKeys,
  dayStateFrom,
  freshDay,
  markDone,
  markUnitLearned,
  pinUnit,
  planSession,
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
    const pinned = pinUnit(freshDay(TODAY), UNIT);
    const done = markDone(pinned, "new", { at: 1, skipped: false });
    const plan = planSession(input({ nextUnit: AFTER, doneToday: done }));
    expect(plan.parts[1]).toMatchObject({ id: "new", unit: UNIT, done: true });
  });

  it("can be skipped", () => {
    const skipped = markDone(pinUnit(freshDay(TODAY), UNIT), "new", { at: 1, skipped: true });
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

  it("gives an experienced typist with no course progress parts 3 to 5 over all letters", () => {
    const plan = planSession(input({ due: [], knownKeys: [" "], profile: "experienced" }));
    expect(plan.start).toBe(false);
    expect(plan.parts.map((p) => p.id)).toEqual(["weak", "text", "recap"]);
    expect(plan.parts[0]).toMatchObject({ id: "weak", keys: LETTERS });
    expect(plan.parts[1]).toMatchObject({ id: "text", source: "sentences" });
  });

  it("gives an experienced typist the course too once they have begun it", () => {
    expect(ids({ due: [], knownKeys: [" "], profile: "experienced", started: true })).toEqual([
      "new",
      "weak",
      "text",
      "recap",
    ]);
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
    state = markDone(pinUnit(state, UNIT), "new", { at: 2, skipped: true });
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
    const saved = markDone(startReview(pinUnit(freshDay(TODAY), UNIT), ["f", "j"]), "review", {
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
    const pinned = pinUnit(freshDay(TODAY), UNIT);
    const learned = markUnitLearned(pinned, { at: 99, day: TODAY });
    expect(learned.done.new).toEqual({ at: 99, skipped: false });
    expect(planSession(input({ due: [], doneToday: learned })).current).toBe("weak");
  });

  it("leaves the unit open when it was learned on another day, or not at all", () => {
    const pinned = pinUnit(freshDay(TODAY), UNIT);
    expect(markUnitLearned(pinned, { at: 99, day: YESTERDAY })).toBe(pinned);
    expect(markUnitLearned(pinned, null)).toBe(pinned);
    expect(markUnitLearned(freshDay(TODAY), { at: 99, day: TODAY })).toEqual(freshDay(TODAY));
  });

  it("does not overwrite a unit that was skipped or already marked", () => {
    const skipped = markDone(pinUnit(freshDay(TODAY), UNIT), "new", { at: 1, skipped: true });
    expect(markUnitLearned(skipped, { at: 99, day: TODAY })).toBe(skipped);
  });

  it("never changes the state it is given", () => {
    const before = freshDay(TODAY);
    markDone(before, "weak", { at: 1, skipped: false });
    startReview(before, ["f"]);
    pinUnit(before, UNIT);
    expect(before).toEqual(freshDay(TODAY));
  });
});
