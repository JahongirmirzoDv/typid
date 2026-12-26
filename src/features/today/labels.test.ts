import { describe, expect, it } from "vitest";
import { partDetail, partTitle, sessionLead } from "./labels";
import { freshDay, markDone, planSession, startReview, type DayState, type Part, type PlanInput, type PlanUnit } from "./plan";
import { answerReview } from "./review";

const TODAY = "2026-12-26";
const UNIT: PlanUnit = { id: "top-ei", title: "E and I", newKeys: ["e", "i"], minutes: 11 };

function plan(state: DayState = freshDay(TODAY), over: Partial<PlanInput> = {}) {
  return planSession({
    due: ["f", "j", "d"],
    nextUnit: UNIT,
    knownKeys: [..."fjdksla;gh", " "],
    profile: "new",
    minutesGoal: 10,
    doneToday: state,
    ...over,
  });
}

const part = (id: Part["id"], state?: DayState, over?: Partial<PlanInput>): Part =>
  plan(state, over).parts.find((p) => p.id === id) as Part;

describe("partTitle", () => {
  it("names each part of the session", () => {
    expect(plan().parts.map(partTitle)).toEqual(["Reviews", "New keys", "Weak keys", "Real text", "Recap"]);
  });

  it("does not promise new keys when the next unit teaches none", () => {
    const tour: PlanUnit = { id: "home-review", title: "Home row review", newKeys: [], minutes: 10 };
    expect(partTitle(part("new", freshDay(TODAY), { nextUnit: tour }))).toBe("Next unit");
  });

  it("calls the first unit of a new learner the start of the course", () => {
    expect(partTitle(part("new", freshDay(TODAY), { due: [], knownKeys: [" "] }))).toBe("Start the course");
  });
});

describe("partDetail", () => {
  it("says what each part holds before it is done", () => {
    const state = freshDay(TODAY);
    expect(partDetail(part("review"), state)).toBe("3 keys due");
    expect(partDetail(part("new"), state)).toBe("E and I");
    expect(partDetail(part("weak"), state)).toBe("2 minutes of real words");
    expect(partDetail(part("text"), state)).toBe("1 minute of short phrases");
    expect(partDetail(part("recap"), state)).toBe("How today went");
  });

  it("says when more keys are due than one session takes", () => {
    const due = [..."abcdefghijklmno"]; // 15 due, 12 in the round
    expect(partDetail(part("review", freshDay(TODAY), { due }), freshDay(TODAY))).toBe("12 keys due, 3 more another day");
    expect(partDetail(part("review", freshDay(TODAY), { due: ["f"] }), freshDay(TODAY))).toBe("1 key due");
  });

  it("counts a round that has been started", () => {
    let state = startReview(freshDay(TODAY), ["f", "j", "d"]);
    state = { ...state, review: answerReview(state.review!, "f", true) };
    expect(partDetail(part("review", state), state)).toBe("1 of 3 done");
  });

  it("says when only missed keys are left to look at again", () => {
    let state = startReview(freshDay(TODAY), ["f", "j", "d"]);
    let review = state.review!;
    review = answerReview(review, "f", false);
    review = answerReview(review, "j", false);
    review = answerReview(review, "d", true);
    state = { ...state, review };
    expect(partDetail(part("review", state), state)).toBe("2 keys to look at again");
    state = { ...state, review: answerReview(review, "f", true) };
    expect(partDetail(part("review", state), state)).toBe("1 key to look at again");
  });

  it("gives the result of a finished round", () => {
    let state = startReview(freshDay(TODAY), ["f", "j", "d"]);
    let review = state.review!;
    review = answerReview(review, "f", true);
    review = answerReview(review, "j", false);
    review = answerReview(review, "d", true);
    state = markDone({ ...state, review }, "review", { at: 1, skipped: false });
    expect(partDetail(part("review", state), state)).toBe("2 of 3 remembered");
  });

  it("gives speed and accuracy of a finished typed part, rounded the way results are", () => {
    const state = markDone(freshDay(TODAY), "weak", { at: 1, skipped: false, wpm: 31.6, accuracy: 96.9 });
    // Speed rounds to the nearest whole; accuracy rounds down, so 96.9% never reads as 97%.
    expect(partDetail(part("weak", state), state)).toBe("32 wpm, 96% accuracy");
  });

  it("says when a part was skipped, and when the unit was learned", () => {
    let state = markDone(freshDay(TODAY), "weak", { at: 1, skipped: true });
    expect(partDetail(part("weak", state), state)).toBe("Skipped today");
    state = markDone({ ...freshDay(TODAY), unit: UNIT }, "new", { at: 1, skipped: false });
    expect(partDetail(part("new", state), state)).toBe("E and I: learned today");
    state = markDone(freshDay(TODAY), "recap", { at: 1, skipped: false });
    expect(partDetail(part("recap", state), state)).toBe("Done");
  });

  it("calls sentences sentences", () => {
    const knownKeys = [..."abcdefghijklmnopqrstuvwxyz", " "];
    expect(partDetail(part("text", freshDay(TODAY), { knownKeys }), freshDay(TODAY))).toBe("1 minute of sentences");
  });
});

describe("sessionLead", () => {
  it("says about how long the session takes", () => {
    // reviews 2 + new keys 11 + weak keys 2 + real text 1
    expect(sessionLead(plan())).toBe("About 16 minutes. Follow the steps one by one: there is nothing to choose.");
  });

  it("says what is left when some of it is done", () => {
    const state = markDone(startReview(freshDay(TODAY), ["f", "j", "d"]), "review", { at: 1, skipped: false });
    expect(sessionLead(plan(state))).toBe("About 14 minutes left. Carry on where you stopped.");
  });

  it("carries on a review round that was left half-way, though no part is done yet", () => {
    let state = startReview(freshDay(TODAY), ["f", "j", "d"]);
    state = { ...state, review: answerReview(state.review!, "f", true) };
    expect(sessionLead(plan(state), true)).toBe("About 16 minutes left. Carry on where you stopped.");
  });

  it("does not promise minutes for a session with nothing timed left in it", () => {
    let state = freshDay(TODAY);
    for (const id of ["review", "new", "weak", "text"] as const) state = markDone(state, id, { at: 1, skipped: true });
    expect(sessionLead(plan(state))).toBe("Only the recap is left.");
  });

  it("says a one-minute session in the singular", () => {
    expect(sessionLead(plan(freshDay(TODAY), { due: ["f"], nextUnit: null, knownKeys: ["f", " "] }))).toBe(
      "About 1 minute. Follow the steps one by one: there is nothing to choose.",
    );
  });
});
