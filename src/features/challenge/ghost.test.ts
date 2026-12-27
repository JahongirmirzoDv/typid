import { describe, expect, it } from "vitest";
import { session, type } from "@/engine/testing";
import type { Challenge } from "./challenge";
import { charsAt, finishLine, invitation, leadText, outcome, standing, verdict } from "./ghost";

const CHALLENGE: Challenge = {
  config: { mode: "words", seconds: 30, words: 10, quoteLength: "all", tier: "200", punctuation: false, numbers: false },
  seed: "a1",
  quoteId: null,
  difficulty: "normal",
  text: "z.1",
  // 26 characters in 2.6 s: 26 / 5 / (2.6 / 60) = 120 wpm.
  wpm: 120,
  accuracy: 97,
  durationMs: 2600,
  // At 1 s, 2 s and 2.6 s.
  progress: [10, 20, 26],
  name: "Sam",
};

describe("charsAt: where the challenger was", () => {
  it("moves evenly between the recorded points", () => {
    expect(charsAt(CHALLENGE, 0)).toBe(0);
    expect(charsAt(CHALLENGE, 500)).toBe(5);
    expect(charsAt(CHALLENGE, 1000)).toBe(10);
    expect(charsAt(CHALLENGE, 1700)).toBe(17);
  });

  it("reaches the last point when the run ended, not a whole step later", () => {
    // The last step is 0.6 s long and adds 6 characters: half of it, at 2.3 s, adds 3.
    expect(charsAt(CHALLENGE, 2300)).toBe(23);
    expect(charsAt(CHALLENGE, 2600)).toBe(26);
    expect(charsAt(CHALLENGE, 60_000)).toBe(26);
  });
});

describe("finishLine: what a full bar means", () => {
  const words = [
    { target: "the", sep: " " },
    { target: "cat", sep: "" },
  ];

  it("is the end of the text, when it has one", () => {
    // "the", a space, "cat".
    expect(finishLine(CHALLENGE, words)).toBe(7);
  });

  it("is where the challenger got to in a timed test, whose text never ends", () => {
    expect(finishLine({ ...CHALLENGE, config: { ...CHALLENGE.config, mode: "time" } }, words)).toBe(26);
  });
});

describe("leadText", () => {
  it("says how many words of five characters lie between the two", () => {
    expect(leadText(20, 5)).toBe("3 words ahead");
    expect(leadText(5, 10)).toBe("1 word behind");
    // Two characters are less than half a word.
    expect(leadText(10, 12)).toBe("level");
  });
});

describe("standing: what the bars show", () => {
  // Sam typed "the cat sat", 11 characters, and left "sat" wrong: 8 of them count, in 2 s. 8 / 5 / (2 / 60) = 48 wpm.
  const sam: Challenge = { ...CHALLENGE, wpm: 48, durationMs: 2000, progress: [4, 8] };
  /** Where they stand once the learner has typed `keys` of the same text. */
  const after = (keys: string, elapsedMs: number, challenge = sam) => {
    const own = session("the cat sat");
    type(own, keys);
    return standing(challenge, own.words, own.wordIndex, elapsedMs);
  };

  it("is empty before the first key", () => {
    expect(after("", 0)).toEqual({ own: 0, theirs: 0, finished: false, lead: "" });
  });

  it("fills the bars by the characters finished, and says how far apart they are", () => {
    // 1 s in: Sam has 4 of 11, the learner "the cat " and "s", 9 of 11. 5 characters are one word.
    expect(after("the cat s", 1000)).toEqual({ own: 9 / 11, theirs: 4 / 11, finished: false, lead: "1 word ahead" });
  });

  it("knows that the challenger is done at the end of their run, though they left a mistake in the text", () => {
    // Just before the end, Sam is at 8 of 11 and still typing.
    expect(after("the cat sa", 1999)).toMatchObject({ finished: false });
    // At the end nothing more of Sam's is to come: a full bar, and no more "ahead", whatever the learner has.
    expect(after("the cat sa", 2000)).toEqual({ own: 10 / 11, theirs: 1, finished: true, lead: "" });
    expect(after("the ", 60_000)).toEqual({ own: 4 / 11, theirs: 1, finished: true, lead: "" });
  });

  it("has nobody finished first in a timed test, which ends for both at once", () => {
    const timed: Challenge = { ...sam, config: { ...sam.config, mode: "time" } };
    // A full bar is as far as Sam got, 8 characters. The learner has "the ", 4 of them.
    expect(after("the ", 2000, timed)).toEqual({ own: 0.5, theirs: 1, finished: false, lead: "1 word behind" });
  });
});

describe("the words of a challenge", () => {
  it("say who set it", () => {
    expect(invitation(CHALLENGE)).toBe("Sam typed 120 WPM with 97% accuracy. Can you beat it?");
    expect(invitation({ ...CHALLENGE, name: "" })).toBe("A friend typed 120 WPM with 97% accuracy. Can you beat it?");
  });

  it("say who won: speed decides, in the whole numbers both results show", () => {
    expect(outcome(121, 120)).toBe("won");
    expect(outcome(119, 120)).toBe("lost");
    expect(outcome(120, 120)).toBe("draw");
  });

  it("say it plainly and kindly, whichever way it went", () => {
    expect(verdict(128, CHALLENGE)).toEqual({ title: "You win!", detail: "You were 8 WPM faster than Sam." });
    expect(verdict(120, CHALLENGE)).toEqual({ title: "It is a draw!", detail: "You and Sam both typed 120 WPM." });
    expect(verdict(119, CHALLENGE)).toEqual({
      title: "Sam wins this one.",
      detail: "Sam was 1 WPM faster. You know the text now, so try it again.",
    });
  });

  it("speak of a friend when there is no name", () => {
    const nameless = { ...CHALLENGE, name: "" };
    expect(verdict(128, nameless).detail).toBe("You were 8 WPM faster than your friend.");
    expect(verdict(120, nameless).detail).toBe("You and your friend both typed 120 WPM.");
    expect(verdict(110, nameless)).toEqual({
      title: "Your friend wins this one.",
      detail: "Your friend was 10 WPM faster. You know the text now, so try it again.",
    });
  });
});
