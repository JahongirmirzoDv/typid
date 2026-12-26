import { describe, expect, it } from "vitest";
import {
  CERT_DISCLAIMER,
  CERT_SPEEDS,
  bestLongTest,
  certificateFileName,
  certificateTests,
  certificateLevels,
  certificateText,
  isLongTest,
  longTestNote,
  testLengthLabel,
  type CertificateFacts,
  type TestFact,
} from "./certificate";

const MARCH_14 = Date.UTC(2026, 2, 14, 12);

const aTest = (over: Partial<TestFact> = {}): TestFact => ({
  mode: "time-120",
  wpm: 45,
  accuracy: 97,
  durationMs: 120_000,
  failed: false,
  at: MARCH_14,
  ...over,
});

const facts = (over: Partial<CertificateFacts> = {}): CertificateFacts => ({
  coreComplete: false,
  courseComplete: false,
  finalExamPassed: false,
  tests: [],
  ...over,
});

const earnedIds = (f: CertificateFacts) =>
  certificateLevels(f)
    .filter((l) => l.earned)
    .map((l) => l.id);

describe("isLongTest", () => {
  it("accepts a finished test of 2 minutes or more", () => {
    expect(isLongTest(aTest())).toBe(true);
    expect(isLongTest(aTest({ mode: "words-100", durationMs: 173_400 }))).toBe(true);
    expect(isLongTest(aTest({ mode: "quote-epic", durationMs: 300_000 }))).toBe(true);
  });

  it("allows for a timer that stops a moment early", () => {
    expect(isLongTest(aTest({ durationMs: 119_950 }))).toBe(true);
  });

  it("turns down shorter tests, failed tests, free typing and the learner's own text", () => {
    expect(isLongTest(aTest({ mode: "time-60", durationMs: 60_000 }))).toBe(false);
    expect(isLongTest(aTest({ failed: true }))).toBe(false);
    expect(isLongTest(aTest({ mode: "zen" }))).toBe(false);
    expect(isLongTest(aTest({ mode: "custom" }))).toBe(false);
  });
});

describe("certificateTests", () => {
  const CHECKPOINTS = new Set(["fluency-checkpoint", "mastery-final-exam"]);
  const row = (kind: string, mode: string, over: Partial<TestFact> = {}) => ({ kind, ...aTest({ mode, ...over }) });

  it("keeps every run of the test page", () => {
    const rows = [row("test", "time-120"), row("test", "time-15", { durationMs: 15_000 }), row("test", "zen")];
    expect(certificateTests(rows, CHECKPOINTS).map((t) => t.mode)).toEqual(["time-120", "time-15", "zen"]);
  });

  it("keeps the timed tests of the course's checkpoints, such as the 3-minute final exam", () => {
    const rows = [
      row("lesson", "mastery-final-exam.4", { durationMs: 180_000, wpm: 44 }),
      row("lesson", "fluency-checkpoint.2"),
    ];
    const tests = certificateTests(rows, CHECKPOINTS);
    expect(tests.map((t) => t.mode)).toEqual(["mastery-final-exam.4", "fluency-checkpoint.2"]);
    expect(bestLongTest(tests)).toMatchObject({ wpm: 45, durationMs: 120_000 });
  });

  it("goes by the unit saved with a lesson result when there is one", () => {
    const rows = [
      { ...row("lesson", "step-17"), info: { unit: "mastery-final-exam" } },
      { ...row("lesson", "mastery-final-exam.2"), info: { unit: "home-fj" } },
    ];
    expect(certificateTests(rows, CHECKPOINTS).map((t) => t.mode)).toEqual(["step-17"]);
  });

  it("leaves out ordinary lessons, drills, recall rounds and games, however long", () => {
    const rows = [
      row("lesson", "home-fj.3", { durationMs: 200_000 }),
      row("practice", "top-200", { durationMs: 200_000 }),
      row("recall", "fill", { durationMs: 200_000 }),
      row("game", "climber", { durationMs: 200_000 }),
    ];
    expect(certificateTests(rows, CHECKPOINTS)).toEqual([]);
  });

  it("reads a missing failed flag as not failed", () => {
    const { failed: _dropped, ...saved } = row("test", "time-120");
    expect(certificateTests([saved], CHECKPOINTS)[0].failed).toBe(false);
    expect(certificateTests([{ ...saved, failed: true }], CHECKPOINTS)[0].failed).toBe(true);
  });

  it("carries only what a certificate needs", () => {
    const saved = { ...row("test", "time-120"), id: "abc", raw: 50, info: { tier: "200" } };
    expect(certificateTests([saved], CHECKPOINTS)).toEqual([aTest()]);
  });
});

describe("bestLongTest", () => {
  it("is null when there is no test of 2 minutes or more", () => {
    expect(bestLongTest([])).toBeNull();
    expect(bestLongTest([aTest({ mode: "time-30", durationMs: 30_000, wpm: 90 })])).toBeNull();
  });

  it("picks the fastest long test", () => {
    const tests = [aTest({ wpm: 41 }), aTest({ wpm: 58 }), aTest({ wpm: 52 })];
    expect(bestLongTest(tests)?.wpm).toBe(58);
  });

  it("can ask for a minimum accuracy", () => {
    const tests = [aTest({ wpm: 66, accuracy: 91 }), aTest({ wpm: 52, accuracy: 96 }), aTest({ wpm: 49, accuracy: 99 })];
    expect(bestLongTest(tests, 96)?.wpm).toBe(52);
    expect(bestLongTest(tests)?.wpm).toBe(66);
    expect(bestLongTest(tests, 99.5)).toBeNull();
  });

  it("breaks a tie on speed by accuracy, then by the earlier date", () => {
    const tests = [
      aTest({ wpm: 50, accuracy: 96, at: 3 }),
      aTest({ wpm: 50, accuracy: 98, at: 2 }),
      aTest({ wpm: 50, accuracy: 98, at: 1 }),
    ];
    expect(bestLongTest(tests)).toMatchObject({ accuracy: 98, at: 1 });
  });
});

describe("certificateLevels", () => {
  it("lists the core path, the final exam, then 30, 40, 50 and 70 WPM", () => {
    expect(CERT_SPEEDS).toEqual([30, 40, 50, 70]);
    expect(certificateLevels(facts()).map((l) => l.id)).toEqual([
      "core",
      "exam",
      "speed-30",
      "speed-40",
      "speed-50",
      "speed-70",
    ]);
  });

  it("offers nothing to a learner who has not earned anything yet", () => {
    expect(earnedIds(facts())).toEqual([]);
  });

  it("says what each level needs", () => {
    for (const level of certificateLevels(facts())) {
      expect(level.title.length, level.id).toBeGreaterThan(3);
      expect(level.requirement, level.id).toMatch(/^[A-Z].*\.$/);
    }
    const byId = Object.fromEntries(certificateLevels(facts()).map((l) => [l.id, l.requirement]));
    expect(byId["speed-40"]).toContain("40 WPM");
    expect(byId["speed-40"]).toContain("96%");
    expect(byId["speed-40"]).toContain("2 minutes");
  });

  it("gives the core-path certificate when the core path is completed", () => {
    expect(earnedIds(facts({ coreComplete: true }))).toEqual(["core"]);
  });

  it("gives the final-exam certificate when the final exam is passed", () => {
    expect(earnedIds(facts({ finalExamPassed: true }))).toEqual(["exam"]);
  });

  it("gives every speed level up to the best long, accurate test", () => {
    // 52 WPM at 97% over 2 minutes: 30, 40 and 50, not 70
    expect(earnedIds(facts({ tests: [aTest({ wpm: 52 })] }))).toEqual(["speed-30", "speed-40", "speed-50"]);
    expect(earnedIds(facts({ tests: [aTest({ wpm: 70 })] }))).toEqual(["speed-30", "speed-40", "speed-50", "speed-70"]);
    expect(earnedIds(facts({ tests: [aTest({ wpm: 29.9 })] }))).toEqual([]);
  });

  it("needs 96% accuracy for a speed level", () => {
    expect(earnedIds(facts({ tests: [aTest({ wpm: 80, accuracy: 95.9 })] }))).toEqual([]);
    expect(earnedIds(facts({ tests: [aTest({ wpm: 80, accuracy: 96 })] }))).toHaveLength(4);
  });

  it("needs a test of at least 2 minutes for a speed level", () => {
    expect(earnedIds(facts({ tests: [aTest({ wpm: 80, mode: "time-60", durationMs: 60_000 })] }))).toEqual([]);
  });

  it("judges speed and accuracy on the same test, not the best of each", () => {
    const tests = [aTest({ wpm: 75, accuracy: 90 }), aTest({ wpm: 35, accuracy: 99 })];
    expect(earnedIds(facts({ tests }))).toEqual(["speed-30"]);
  });

  it("prints the best accurate long test on every certificate", () => {
    const tests = [aTest({ wpm: 75, accuracy: 90 }), aTest({ wpm: 52, accuracy: 97 })];
    const levels = certificateLevels(facts({ coreComplete: true, tests }));
    for (const level of levels) expect(level.test?.wpm, level.id).toBe(52);
  });

  it("falls back to the fastest long test on a course certificate when none reached 96%", () => {
    const levels = certificateLevels(facts({ coreComplete: true, tests: [aTest({ wpm: 33, accuracy: 91 })] }));
    expect(levels.find((l) => l.id === "core")?.test?.wpm).toBe(33);
    expect(levels.find((l) => l.id === "speed-30")?.earned).toBe(false);
  });

  it("prints no test when there is none of 2 minutes or more", () => {
    const levels = certificateLevels(facts({ coreComplete: true }));
    expect(levels.find((l) => l.id === "core")?.test).toBeNull();
  });

  it("names the milestone that was completed", () => {
    const of = (f: CertificateFacts, id: string) => certificateLevels(f).find((l) => l.id === id)?.milestone;
    expect(of(facts(), "core")).toBe("the core path of the Typid touch-typing course");
    expect(of(facts({ finalExamPassed: true }), "exam")).toBe("the final exam of the Typid touch-typing course");
    expect(of(facts({ finalExamPassed: true, courseComplete: true }), "exam")).toBe(
      "the Typid touch-typing course and its final exam",
    );
    expect(of(facts(), "speed-50")).toBe("a typing test at 50 words per minute or faster");
  });
});

describe("longTestNote", () => {
  it("says so when there is no long test yet", () => {
    expect(longTestNote([])).toBe("You have not finished a test of 2 minutes or more yet. Shorter tests do not count here.");
    expect(longTestNote([aTest({ mode: "time-60", durationMs: 60_000 })])).toContain("not finished a test of 2 minutes");
  });

  it("names the best test that is accurate enough", () => {
    expect(longTestNote([aTest({ wpm: 47.8, accuracy: 97.4 }), aTest({ wpm: 41, accuracy: 99 })])).toBe(
      "Your best test of 2 minutes or more: 47 WPM at 97% accuracy, on 14 March 2026.",
    );
  });

  it("adds a faster test that was not accurate enough, and why it does not count", () => {
    expect(longTestNote([aTest({ wpm: 47.8, accuracy: 97.4 }), aTest({ wpm: 55.1, accuracy: 93 })])).toBe(
      "Your best test of 2 minutes or more: 47 WPM at 97% accuracy, on 14 March 2026. " +
        "You have also reached 55 WPM, but at 93% accuracy: a speed certificate needs 96% or better.",
    );
  });

  it("does not mention a less accurate test that was slower anyway", () => {
    expect(longTestNote([aTest({ wpm: 47.8, accuracy: 97.4 }), aTest({ wpm: 40, accuracy: 90 })])).not.toContain("also");
  });

  it("explains what is missing when no long test was accurate enough", () => {
    expect(longTestNote([aTest({ wpm: 55.1, accuracy: 93 })])).toBe(
      "Your fastest test of 2 minutes or more: 55 WPM at 93% accuracy, on 14 March 2026. " +
        "A speed certificate needs 96% or better, so slow down a little.",
    );
  });
});

describe("testLengthLabel", () => {
  it("names whole minutes", () => {
    expect(testLengthLabel(120_000)).toBe("2-minute test");
    expect(testLengthLabel(180_000)).toBe("3-minute test");
    expect(testLengthLabel(119_950)).toBe("2-minute test");
  });

  it("spells out other lengths", () => {
    // 134 s = 2 min 14 s
    expect(testLengthLabel(134_000)).toBe("test of 2 min 14 s");
  });
});

describe("certificateText", () => {
  const level = certificateLevels(facts({ coreComplete: true, tests: [aTest({ wpm: 52.4, accuracy: 97.26 })] }))[0];

  it("carries the name, the milestone, the test and the day it was issued", () => {
    const text = certificateText(level, "  Ada   Lovelace ", Date.UTC(2026, 11, 26, 12));
    expect(text.name).toBe("Ada Lovelace");
    expect(text.completed).toBe("has completed");
    expect(text.milestone).toBe("the core path of the Typid touch-typing course");
    // speed is rounded down so the certificate never claims more than was typed
    expect(text.result).toBe("Best 2-minute test: 52 WPM at 97% accuracy, on 14 March 2026");
    expect(text.issued).toBe("Issued 26 December 2026");
  });

  it("always carries the self-issued notice, word for word", () => {
    expect(CERT_DISCLAIMER).toBe(
      "Self-issued certificate of practice. Results were recorded on the learner's own device and are not independently verified.",
    );
    expect(certificateText(level, "Ada", 0).disclaimer).toBe(CERT_DISCLAIMER);
  });

  it("leaves the result line out when there is no long test", () => {
    const bare = certificateLevels(facts({ coreComplete: true }))[0];
    expect(certificateText(bare, "Ada", 0).result).toBeNull();
  });

  it("uses a stand-in when no name was typed", () => {
    expect(certificateText(level, "   ", 0).name).toBe("A Typid learner");
  });
});

describe("certificateFileName", () => {
  it("is safe on any computer and says whose certificate it is", () => {
    expect(certificateFileName("Ada Lovelace", "core")).toBe("typid-certificate-core-ada-lovelace.png");
    expect(certificateFileName("  Zoë / O'Neil  ", "speed-50")).toBe("typid-certificate-speed-50-zo-o-neil.png");
    expect(certificateFileName("", "exam")).toBe("typid-certificate-exam.png");
  });
});
