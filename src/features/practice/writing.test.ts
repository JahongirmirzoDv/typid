import { describe, expect, it } from "vitest";
import { WRITING_TASKS } from "@/content/writing-tasks";
import { longestStop, stopLabel, taskFor, whatNext, type WritingFacts } from "./writing";

describe("longestStop", () => {
  it("is the longest time between two changes", () => {
    // Gaps: 300, 5200, 100.
    expect(longestStop([{ t: 1000, length: 1 }, { t: 1300, length: 2 }, { t: 6500, length: 3 }, { t: 6600, length: 2 }])).toBe(5200);
  });

  it("is nothing before there are two", () => {
    expect(longestStop([])).toBe(0);
    expect(longestStop([{ t: 50, length: 1 }])).toBe(0);
  });
});

describe("stopLabel", () => {
  it("is whole seconds, as in the sentence under it", () => {
    expect(stopLabel(0)).toBe("under 1 s");
    expect(stopLabel(999)).toBe("under 1 s");
    expect(stopLabel(1000)).toBe("1 s");
    expect(stopLabel(12_600)).toBe("13 s");
    // 95 seconds
    expect(stopLabel(95_000)).toBe("1 min 35 s");
    // Rounds up to a whole minute, never to "60 s".
    expect(stopLabel(59_700)).toBe("1 min 0 s");
  });
});

describe("taskFor", () => {
  it("goes through every task once before one comes back", () => {
    const seen = WRITING_TASKS.map((_, i) => taskFor("seed", i));
    expect(new Set(seen).size).toBe(WRITING_TASKS.length);
    expect(taskFor("seed", WRITING_TASKS.length)).toBe(seen[0]);
  });

  it("starts somewhere else for another seed, and in the same place for the same one", () => {
    expect(taskFor("a", 3)).toBe(taskFor("a", 3));
    const firsts = new Set(["a", "b", "c", "d", "e", "f"].map((seed) => taskFor(seed, 0)));
    expect(firsts.size).toBeGreaterThan(2);
  });
});

describe("whatNext", () => {
  // 150 characters at 30 wpm, no trouble anywhere.
  const fine: WritingFacts = { wpm: 30, usualWpm: 40, typed: 150, left: 150, backspaces: 3, longestStopMs: 2000 };

  it("asks for more when there was too little to measure", () => {
    expect(whatNext({ ...fine, left: 59 })).toBe("That was short. Write two or three sentences next time, and the numbers will tell you more.");
    expect(whatNext({ ...fine, left: 60 })).not.toContain("short");
  });

  it("speaks of a long stop first", () => {
    expect(whatNext({ ...fine, longestStopMs: 8000, backspaces: 40 })).toBe(
      "Your longest stop was 8 seconds. Next time, say the whole sentence in your head before you type it.",
    );
    expect(whatNext({ ...fine, longestStopMs: 7999 })).not.toContain("stop");
    // Rounded, not cut: 12.6 seconds.
    expect(whatNext({ ...fine, longestStopMs: 12_600 })).toContain("was 13 seconds");
    expect(whatNext({ ...fine, longestStopMs: 90_000 })).toContain("was more than a minute");
  });

  it("then of going back often", () => {
    // 8 in every 100 characters typed: 12 of 150.
    expect(whatNext({ ...fine, backspaces: 12 })).toBe("You went back often. Next time, finish the sentence first and fix the slips after it.");
    expect(whatNext({ ...fine, backspaces: 11 })).not.toContain("went back");
  });

  it("then sets the speed beside the usual one", () => {
    // 70% of 40 is 28.
    expect(whatNext({ ...fine, wpm: 27.9 })).toBe("It is normal to write more slowly than you copy. Do another task, and keep to the right fingers.");
    expect(whatNext({ ...fine, wpm: 28 })).toBe("That went well. Do another task, and try to keep your eyes on the screen while you think.");
    expect(whatNext({ ...fine, wpm: 40 })).toBe("You wrote as fast as you copy. Try four or five sentences next time.");
  });

  it("makes no comparison when there is no usual speed", () => {
    expect(whatNext({ ...fine, usualWpm: null, wpm: 5 })).toBe("That went well. Do another task, and try to keep your eyes on the screen while you think.");
  });
});
