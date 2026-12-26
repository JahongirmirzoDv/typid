import { describe, expect, it } from "vitest";
import { qwerty } from "@/content/layouts";
import { WORDS_200 } from "@/content/words";
import { createRng } from "@/engine/rng";
import { TypingSession } from "@/engine/session";
import type { ReviewProgress } from "./plan";
import {
  DRILL_WORDS,
  answerReview,
  canDrill,
  drillMissed,
  drillTokens,
  isSecondGo,
  remembered,
  reviewQueue,
  reviewTally,
  reviewable,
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
