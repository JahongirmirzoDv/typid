import { describe, expect, it } from "vitest";
import { qwerty } from "@/content/layouts";
import { WORDS_200 } from "@/content/words";
import { newKnowledge, type KeyKnowledge } from "@/engine/mastery";
import { DAY_MS, applyReview } from "@/engine/review";
import { createRng } from "@/engine/rng";
import { TypingSession } from "@/engine/session";
import { endOfDay } from "@/store/db";
import type { ReviewProgress } from "./plan";
import { dueByTomorrow } from "./recap";
import {
  DRILL_WORDS,
  answerReview,
  canDrill,
  drillMissed,
  drillPassed,
  drillTokens,
  inReviews,
  isSecondGo,
  remembered,
  reviewAsks,
  reviewQueue,
  reviewTally,
  reviewable,
  sessionDue,
} from "./review";

const round = (keys: string): ReviewProgress => ({ keys: [...keys], first: {}, again: [] });

describe("reviewQueue", () => {
  it("starts with every key of the round, in order", () => {
    expect(reviewQueue(round("fjd"))).toEqual(["f", "j", "d"]);
  });

  it("shows a missed key again at the end of the round", () => {
    let p = round("fjd");
    p = answerReview(p, "f", true);
    p = answerReview(p, "j", false);
    expect(reviewQueue(p)).toEqual(["d", "j"]);
    expect(isSecondGo(p, "j")).toBe(true);
    expect(isSecondGo(p, "d")).toBe(false);

    p = answerReview(p, "d", true);
    expect(reviewQueue(p)).toEqual(["j"]);
  });

  it("shows a missed key again once, whatever happens the second time", () => {
    let p = round("fj");
    p = answerReview(p, "f", false);
    p = answerReview(p, "j", true);
    p = answerReview(p, "f", false);
    expect(reviewQueue(p)).toEqual([]);
    expect(p.again).toEqual(["f"]);
  });

  it("ignores a key that is not in the round, and never changes what it is given", () => {
    const before = round("fj");
    expect(answerReview(before, "x", true)).toEqual(before);
    answerReview(before, "f", false);
    expect(before).toEqual(round("fj"));
  });
});

describe("reviewTally", () => {
  it("counts first goes only: a key got right the second time was still not remembered", () => {
    let p = round("fjd");
    p = answerReview(p, "f", true);
    p = answerReview(p, "j", false);
    p = answerReview(p, "d", true);
    p = answerReview(p, "j", true);
    // 3 keys reviewed; f and d were remembered, j was not.
    expect(reviewTally(p)).toEqual({ reviewed: 3, remembered: 2, missed: ["j"] });
  });

  it("counts nothing before the round starts", () => {
    expect(reviewTally(round("fj"))).toEqual({ reviewed: 0, remembered: 0, missed: [] });
    expect(reviewTally(null)).toEqual({ reviewed: 0, remembered: 0, missed: [] });
  });
});

describe("remembered", () => {
  it("takes all three: the place, the finger and clean typing", () => {
    expect(remembered({ place: true, finger: true, typed: true })).toBe(true);
    expect(remembered({ place: false, finger: true, typed: true })).toBe(false);
    expect(remembered({ place: true, finger: false, typed: true })).toBe(false);
    expect(remembered({ place: true, finger: true, typed: false })).toBe(false);
  });

  it("goes by place and finger for a key that cannot be typed in a drill", () => {
    expect(remembered({ place: true, finger: true, typed: null })).toBe(true);
  });
});

describe("which keys can be reviewed and drilled", () => {
  it("drills the 94 characters and nothing else", () => {
    expect(canDrill("e")).toBe(true);
    expect(canDrill("?")).toBe(true);
    expect(canDrill("ShiftLeft")).toBe(false);
    expect(canDrill(" ")).toBe(false);
  });

  it("reviews characters the layout has, and special keys by their code", () => {
    expect(reviewable(qwerty, "e")).toBe(true);
    expect(reviewable(qwerty, "ShiftLeft")).toBe(true);
    expect(reviewable(qwerty, "ArrowUp")).toBe(true);
    expect(reviewable(qwerty, "é")).toBe(false);
    expect(reviewable(qwerty, "NotAKey")).toBe(false);
  });
});

describe("drillTokens", () => {
  const allowed = [..."fjdksla;gh"];

  it("is a short run of words that all contain the key, using only known keys", () => {
    const tokens = drillTokens("a", allowed, WORDS_200, createRng("drill"));
    expect(tokens).toHaveLength(DRILL_WORDS);
    const ok = new Set(allowed);
    for (const token of tokens) {
      expect(token.text).toContain("a");
      expect([...token.text].every((ch) => ok.has(ch))).toBe(true);
    }
    expect(tokens.at(-1)?.sep).toBe("");
    expect(tokens[0].sep).toBe(" ");
  });

  it("drills a capital and a symbol with the key itself", () => {
    const capital = drillTokens("J", allowed, WORDS_200, createRng(1));
    const symbol = drillTokens(";", allowed, WORDS_200, createRng(1));
    expect(capital.every((t) => t.text.includes("J"))).toBe(true);
    expect(symbol.every((t) => t.text.includes(";"))).toBe(true);
  });

  it("gives the same drill for the same seed", () => {
    expect(drillTokens("s", allowed, WORDS_200, createRng("x"))).toEqual(drillTokens("s", allowed, WORDS_200, createRng("x")));
  });
});

describe("drillMissed", () => {
  function type(text: string, typed: string): TypingSession {
    const session = new TypingSession([{ text, sep: "" }], { onError: "stopLetter" });
    let t = 0;
    for (const ch of typed) session.input(ch, (t += 100));
    return session;
  }

  it("is a miss when the first try at the key was wrong", () => {
    // "s" is wanted first; "d" is pressed, then the right keys.
    expect(drillMissed(type("sad", "dsad").log, "s")).toBe(true);
  });

  it("is not a miss when the slip was on another letter", () => {
    expect(drillMissed(type("sad", "dsad").log, "a")).toBe(false);
    expect(drillMissed(type("sad", "sad").log, "s")).toBe(false);
  });
});

describe("drillPassed", () => {
  function type(text: string, typed: string): TypingSession {
    const session = new TypingSession([{ text, sep: "" }], { onError: "stopLetter" });
    let t = 0;
    for (const ch of typed) session.input(ch, (t += 100));
    return session;
  }

  it("takes clean typing of the key", () => {
    expect(drillPassed(type("Had", "Had").log, "H")).toBe(true);
    expect(drillPassed(type("Had", "hHad").log, "H")).toBe(false);
  });

  it("is not passed when Shift was held by the wrong hand, however clean the letters", () => {
    expect(drillPassed(type("Had", "Had").log, "H", 1)).toBe(false);
    expect(drillPassed(type("Had", "Had").log, "H", 0)).toBe(true);
  });
});

describe("reviewAsks", () => {
  it("asks for the place, the finger and a drill of a plain character", () => {
    expect(reviewAsks(qwerty, "h")).toEqual({ quiz: true, drill: true, shiftCheck: false });
    expect(reviewAsks(qwerty, ";")).toEqual({ quiz: true, drill: true, shiftCheck: false });
  });

  it("does not ask where a capital is or which finger presses it: that is its letter's key", () => {
    // Capital H is the H key with the left Shift held: only the typing is new, and the Shift is checked.
    expect(reviewAsks(qwerty, "H")).toEqual({ quiz: false, drill: true, shiftCheck: true });
    expect(reviewAsks(qwerty, "A")).toEqual({ quiz: false, drill: true, shiftCheck: true });
  });

  it("still asks where a symbol is, and checks the Shift key when it needs one", () => {
    expect(reviewAsks(qwerty, "?")).toEqual({ quiz: true, drill: true, shiftCheck: true });
    expect(reviewAsks(qwerty, "!")).toEqual({ quiz: true, drill: true, shiftCheck: true });
  });

  it("asks only for the place and finger of a key that prints nothing", () => {
    expect(reviewAsks(qwerty, "ShiftLeft")).toEqual({ quiz: true, drill: false, shiftCheck: false });
  });
});

describe("which keys the session reviews", () => {
  const MET = new Date(2026, 11, 20, 18, 0).getTime();
  const met = (key: string): KeyKnowledge => newKnowledge(key, MET);

  it("leaves out a character the course has not taught yet, however it was met", () => {
    // The keyboard tour asks where F and J are before any lesson has taught them.
    expect(inReviews(qwerty, new Set(), "f")).toBe(false);
    expect(inReviews(qwerty, new Set(["f", "j"]), "f")).toBe(true);
    expect(inReviews(qwerty, new Set(["f", "j"]), "d")).toBe(false);
  });

  it("keeps special keys, which are named by their code and are no unit's new keys", () => {
    expect(inReviews(qwerty, new Set(), "ShiftLeft")).toBe(true);
    expect(inReviews(qwerty, new Set(), "NotAKey")).toBe(false);
  });

  it("leaves out a character the layout cannot type, taught or not", () => {
    expect(inReviews(qwerty, new Set(["é"]), "é")).toBe(false);
  });

  it("has nothing due after a first look at keys whose units come later", () => {
    // Stage 0 has the learner find all eight home keys: every one is saved with its first review a day away.
    const list = [..."fjdksla;"].map(met);
    const NEXT_DAY = MET + DAY_MS + 60_000;
    expect(sessionDue(list, NEXT_DAY, qwerty, new Set())).toEqual([]);
    // Once the F and J unit is learned, those two are reviewed and the other six still wait.
    expect(sessionDue(list, NEXT_DAY, qwerty, new Set(["f", "j"]))).toEqual(["f", "j"]);
  });

  it("reviews no key on the day it is first met, and reviews it the day after", () => {
    // Met at 18:00. A key is first due a day later (`newReview`), so not by the end of that evening.
    const list = [..."fj"].map(met);
    expect(sessionDue(list, endOfDay(MET), qwerty, new Set(["f", "j"]))).toEqual([]);
    // The next day's session has both, at any hour: it looks as far as the end of the day.
    expect(sessionDue(list, endOfDay(MET + DAY_MS), qwerty, new Set(["f", "j"]))).toEqual(["f", "j"]);
  });

  it("puts the most overdue key first", () => {
    // F was met first, then Left Shift a second later, then J: a day on, they are due in that order.
    const list = [newKnowledge("j", MET + 5_000), newKnowledge("f", MET), newKnowledge("ShiftLeft", MET + 1_000)];
    expect(sessionDue(list, MET + DAY_MS + 60_000, qwerty, new Set(["f", "j"]))).toEqual(["f", "ShiftLeft", "j"]);
  });
});

describe("a key reviewed yesterday is in today's session, whatever the hour", () => {
  // A learner who practises every evening at eight. All times are the device's own.
  const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();
  const MONDAY = 21;
  const TUESDAY = 22;
  const taught = new Set(["f"]);
  // F was met on Sunday and answered right on Monday at 20:07: due again 24 hours later, Tuesday 20:07.
  const reviewed: KeyKnowledge = (() => {
    const k = newKnowledge("f", at(20, 20));
    return { ...k, review: applyReview(k.review, true, at(MONDAY, 20, 7)) };
  })();

  it("ends the day at its last millisecond", () => {
    expect(endOfDay(at(TUESDAY, 8))).toBe(new Date(2026, 11, TUESDAY, 23, 59, 59, 999).getTime());
    expect(endOfDay(at(TUESDAY, 23, 59))).toBe(endOfDay(at(TUESDAY, 0)));
  });

  it("is due on Tuesday at 19:30 and at 20:00, before the 24 hours are up", () => {
    expect(sessionDue([reviewed], endOfDay(at(TUESDAY, 19, 30)), qwerty, taught)).toEqual(["f"]);
    expect(sessionDue([reviewed], endOfDay(at(TUESDAY, 20, 0)), qwerty, taught)).toEqual(["f"]);
    expect(sessionDue([reviewed], endOfDay(at(TUESDAY, 7, 0)), qwerty, taught)).toEqual(["f"]);
  });

  it("is not due again on the day it was answered", () => {
    expect(sessionDue([reviewed], endOfDay(at(MONDAY, 20, 15)), qwerty, taught)).toEqual([]);
    expect(sessionDue([reviewed], endOfDay(at(MONDAY, 23, 50)), qwerty, taught)).toEqual([]);
  });

  it("agrees with what Monday's recap promised for tomorrow", () => {
    const offset = -new Date(at(MONDAY, 20, 15)).getTimezoneOffset();
    expect(dueByTomorrow([reviewed], at(MONDAY, 20, 15), offset)).toBe(1);
    expect(sessionDue([reviewed], endOfDay(at(TUESDAY, 20, 0)), qwerty, taught)).toHaveLength(1);
  });
});
