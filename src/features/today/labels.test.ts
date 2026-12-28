import { describe, expect, it } from "vitest";
import { laterLines, partDetail, partTitle, sessionLead } from "./labels";
import { freshDay, markDone, pinPlan, planSession, startReview, type DayState, type Part, type PlanInput, type PlanUnit } from "./plan";
import { answerReview } from "./review";

const TODAY = "2026-12-26";
const UNIT: PlanUnit = { id: "top-ei", title: "E and I", newKeys: ["e", "i"], minutes: 11 };

const INPUT = (over: Partial<PlanInput> = {}): Omit<PlanInput, "doneToday"> => ({
  due: ["f", "j", "d"],
  nextUnit: UNIT,
  knownKeys: [..."fjdksla;gh", " "],
  profile: "new",
  minutesGoal: 10,
  ...over,
});

function plan(state: DayState = freshDay(TODAY), over: Partial<PlanInput> = {}) {
  return planSession({ ...INPUT(over), doneToday: state });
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
    expect(partDetail(part("weak"), state)).toBe("2 minutes of practice with the keys you know");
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

describe("the days that are not like the others", () => {
  const step = (id: string, title: string): PlanUnit => ({ id, title, newKeys: [], minutes: 3 });
  const numbers = { wpm: 64, accuracy: 97, slowPairs: [] };
  const fast: Partial<PlanInput> = { due: [], knownKeys: [" "], profile: "experienced", numbers };

  it("has a line for each unit of the first days", () => {
    const over = { due: [], knownKeys: [" "], started: true, nextUnit: step("a", "Fingers"), upcoming: [step("b", "Posture")] };
    const two = plan(freshDay(TODAY), over);
    expect(two.parts.map(partTitle)).toEqual(["Next unit", "One more unit", "Recap"]);
    expect(two.parts.map((p) => partDetail(p, freshDay(TODAY)))).toEqual(["Fingers", "Posture", "How today went"]);
    const state = markDone(freshDay(TODAY), "unit:b", { at: 1, skipped: false });
    expect(partDetail(two.parts[1], state)).toBe("Posture: learned today");
  });

  it("says on a day of drills what each part is and why it was chosen", () => {
    const parts = plan(freshDay(TODAY), fast).parts;
    expect(parts.map(partTitle)).toEqual(["Weak keys", "Speed drill", "Steady drill", "Real text", "Recap"]);
    // 26 December is 359 days after 1 January: 359 % 3 = 2 is the third speed drill, 359 % 2 = 1 the second steady one.
    expect(parts.map((p) => partDetail(p, freshDay(TODAY)))).toEqual([
      "2 minutes of real words that lean on your weakest keys",
      "Triples and endings. At about 64 WPM it helps to practise common endings and groups of three letters, such as ing.",
      "Slow and steady. At about 64 WPM it helps to keep an even beat, because steadier typing usually comes before faster typing.",
      "A passage from a book. Real text has capitals and punctuation, and they stay slow until you train them.",
      "How today went",
    ]);
    const state = markDone(freshDay(TODAY), "speed", { at: 1, skipped: false, wpm: 66.4, accuracy: 97.9 });
    expect(partDetail(parts[1], state)).toBe("66 wpm, 97% accuracy");
  });

  it("says after a break which words the drill will have", () => {
    const back = { daysAway: 10 };
    expect(partDetail(part("weak", freshDay(TODAY), back), freshDay(TODAY))).toBe("2 minutes of practice, with any keys you miss in the reviews");
    // With no reviews to miss a key in, it is the drill of any day.
    expect(partDetail(part("weak", freshDay(TODAY), { ...back, due: [] }), freshDay(TODAY))).toBe("2 minutes of practice with the keys you know");

    const pinned = pinPlan(freshDay(TODAY), INPUT(back), 1);
    const reviewed = (f: boolean) =>
      markDone({ ...pinned, review: { keys: ["f", "j"], first: { f, j: true }, again: [] } }, "review", { at: 1, skipped: false });
    expect(partDetail(part("weak", reviewed(false), back), reviewed(false))).toBe("2 minutes of words with the keys you missed");
    expect(partDetail(part("weak", reviewed(true), back), reviewed(true))).toBe("2 minutes of practice with the keys you know");
  });
});

describe("laterLines", () => {
  const unit: PlanUnit = { id: "top-qp", title: "Q and P", newKeys: ["q", "p"], minutes: 11 };
  const review: PlanUnit = { id: "home-review", title: "Home row review", newKeys: [], minutes: 10 };

  it("is kind about waiting, and offers the way round it", () => {
    expect(laterLines({ unit, why: "back" })).toEqual({
      text: "New keys can wait until the ones you know feel easy again. Next in the course: Q and P.",
      link: "Learn new keys anyway",
    });
    expect(laterLines({ unit, why: "forgot" })).toEqual({
      text: "Some keys slipped away today. That happens to everyone, so new keys can wait for another day. Next in the course: Q and P.",
      link: "Learn new keys anyway",
    });
  });

  it("does not speak of new keys where the next unit has none", () => {
    expect(laterLines({ unit: review, why: "back" })).toEqual({
      text: "The course can wait for a day. Next there: Home row review.",
      link: "Open the next unit anyway",
    });
  });

  it("reminds someone who does drills that the course goes on", () => {
    expect(laterLines({ unit, why: "fast" })).toEqual({ text: "You have begun the course too. Next there: Q and P.", link: "Open the next unit" });
  });
});

describe("sessionLead", () => {
  it("welcomes a learner back, says how long it was, and that forgetting is normal", () => {
    // 3 reviews round up to 2 minutes, + 2 + 1.
    expect(sessionLead(plan(freshDay(TODAY), { daysAway: 10 }))).toBe(
      "Welcome back! It has been 10 days, and forgetting a little is normal. So today is an easy day: about 5 minutes, and no new keys.",
    );
    const state = markDone(pinPlan(freshDay(TODAY), INPUT({ daysAway: 10 }), 1), "weak", { at: 1, skipped: false });
    expect(sessionLead(plan(state, { daysAway: 10 }))).toBe("About 3 minutes left. Carry on where you stopped.");
  });

  it("welcomes back a learner with nothing to forget, too", () => {
    const over = { due: [], knownKeys: [" "], started: true, daysAway: 12, nextUnit: { ...UNIT, newKeys: [], minutes: 12 } };
    expect(sessionLead(plan(freshDay(TODAY), over))).toBe("Welcome back! It has been 12 days. Today takes about 12 minutes: follow the steps one by one.");
  });

  it("calls a day of drills a suggestion", () => {
    expect(sessionLead(plan(freshDay(TODAY), { due: [], knownKeys: [" "], profile: "experienced", numbers: { wpm: 64, accuracy: 97, slowPairs: [] } }))).toBe(
      "About 10 minutes of drills. This is a suggestion: skip any part you do not want.",
    );
  });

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
