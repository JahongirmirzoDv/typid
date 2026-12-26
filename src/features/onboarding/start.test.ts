import { describe, expect, it } from "vitest";
import { STAGES, UNIT_LIST, firstUnitFor, unitMeta, unitsOfStage } from "@/content/curriculum";
import {
  CHOICES,
  SKIP_COURSE_ACCURACY,
  SKIP_COURSE_WPM,
  describeStart,
  knownKeysFor,
  placementMode,
  placementSeconds,
  profileForKey,
  recommendStart,
  startHref,
  suggestTarget,
} from "./start";

describe("the three choices", () => {
  it("are new, relearner and experienced, on keys 1, 2 and 3", () => {
    expect(CHOICES.map((c) => [c.key, c.profile])).toEqual([
      ["1", "new"],
      ["2", "relearner"],
      ["3", "experienced"],
    ]);
  });

  it("carry the wording of the question", () => {
    expect(CHOICES.map((c) => c.title)).toEqual([
      "I am new to touch typing",
      "I type, but I look at the keys or use a few fingers",
      "I already touch type",
    ]);
    for (const c of CHOICES) expect(c.line.length).toBeGreaterThan(10);
  });

  it("are picked by their number key and by nothing else", () => {
    expect(profileForKey("1")).toBe("new");
    expect(profileForKey("2")).toBe("relearner");
    expect(profileForKey("3")).toBe("experienced");
    for (const key of ["0", "4", "a", "Enter", " ", ""]) expect(profileForKey(key)).toBeNull();
  });
});

describe("the placement test", () => {
  it("is skipped by beginners, 30 seconds for relearners and 60 for touch typists", () => {
    expect(placementSeconds("new")).toBeNull();
    expect(placementSeconds("relearner")).toBe(30);
    expect(placementSeconds("experienced")).toBe(60);
  });

  it("is stored under its own mode, apart from ordinary tests", () => {
    expect(placementMode(30)).toBe("placement-30");
    expect(placementMode(60)).toBe("placement-60");
  });
});

describe("suggestTarget", () => {
  it("gives a beginner 20 WPM whatever else is known", () => {
    expect(suggestTarget("new", null)).toBe(20);
    expect(suggestTarget("new", 80)).toBe(20);
  });

  it("gives a relearner 60% of the baseline, to the nearest 5", () => {
    expect(suggestTarget("relearner", 40)).toBe(25); // 40 * 0.6 = 24 -> 25
    expect(suggestTarget("relearner", 45)).toBe(25); // 27 -> 25
    expect(suggestTarget("relearner", 46)).toBe(30); // 27.6 -> 30
    expect(suggestTarget("relearner", 70)).toBe(40); // 42 -> 40
    expect(suggestTarget("relearner", 100)).toBe(60); // 60 -> 60
    expect(suggestTarget("relearner", 37.5)).toBe(25); // 22.5 is halfway -> up to 25
  });

  it("never gives a relearner less than 20", () => {
    expect(suggestTarget("relearner", 30)).toBe(20); // 18 -> 20
    expect(suggestTarget("relearner", 20)).toBe(20); // 12 -> 10, lifted to 20
    expect(suggestTarget("relearner", 0)).toBe(20);
    expect(suggestTarget("relearner", null)).toBe(20);
  });

  it("gives a touch typist the baseline plus 10, rounded up to 5", () => {
    expect(suggestTarget("experienced", 60)).toBe(70); // 70 is already on a 5
    expect(suggestTarget("experienced", 61)).toBe(75); // 71 -> 75
    expect(suggestTarget("experienced", 65)).toBe(75); // 75
    expect(suggestTarget("experienced", 38)).toBe(50); // 48 -> 50
    expect(suggestTarget("experienced", 0)).toBe(10); // 10
  });

  it("caps a touch typist's target at 150", () => {
    expect(suggestTarget("experienced", 139)).toBe(150); // 149 -> 150
    expect(suggestTarget("experienced", 141)).toBe(150); // 151 -> 155, capped
    expect(suggestTarget("experienced", 220)).toBe(150);
  });

  it("falls back to the course's final speed goal for a touch typist with no baseline", () => {
    expect(suggestTarget("experienced", null)).toBe(40);
    expect(UNIT_LIST[UNIT_LIST.length - 1].speedGoal).toBe(40);
  });

  it("treats a baseline that is not a real speed as no baseline", () => {
    expect(suggestTarget("experienced", Number.NaN)).toBe(40);
    expect(suggestTarget("experienced", -5)).toBe(40);
    expect(suggestTarget("relearner", Number.POSITIVE_INFINITY)).toBe(20);
  });
});

describe("recommendStart", () => {
  const firstLetterUnit = "home-fj";
  const capitals = unitsOfStage("capitals")[0].id;
  const fluency = unitsOfStage("fluency")[0].id;

  it("starts a beginner at the first unit of the course, whatever the numbers", () => {
    expect(recommendStart("new", null, null)).toEqual({ kind: "unit", stage: "keyboard", unitId: UNIT_LIST[0].id });
    expect(recommendStart("new", 90, 99)).toEqual(recommendStart("new", null, null));
  });

  it("starts a relearner where the course starts relearners, however fast they are", () => {
    const place = recommendStart("relearner", 80, 99);
    expect(place).toEqual({ kind: "unit", stage: "keyboard", unitId: firstUnitFor("relearner") });
    expect(recommendStart("relearner", null, null)).toEqual(place);
    expect(recommendStart("relearner", 10, 60)).toEqual(place);
  });

  it("sends a touch typist under 25 WPM to the first letter unit", () => {
    expect(recommendStart("experienced", 24, 99)).toEqual({ kind: "unit", stage: "home", unitId: firstLetterUnit });
    expect(recommendStart("experienced", 0, 100)).toEqual({ kind: "unit", stage: "home", unitId: firstLetterUnit });
  });

  it("sends a touch typist under 90% accuracy to the first letter unit, however fast", () => {
    expect(recommendStart("experienced", 70, 89.9)).toEqual({ kind: "unit", stage: "home", unitId: firstLetterUnit });
    expect(recommendStart("experienced", 40, 80)).toEqual({ kind: "unit", stage: "home", unitId: firstLetterUnit });
  });

  it("the first letter unit is the first one that teaches a letter", () => {
    const first = UNIT_LIST.find((u) => u.newKeys.some((k) => /^[a-z]$/.test(k)));
    expect(first?.id).toBe(firstLetterUnit);
  });

  it("sends 25 to 45 WPM to the capitals stage", () => {
    const place = { kind: "stage", stage: "capitals", unitId: capitals };
    expect(recommendStart("experienced", 25, 90)).toEqual(place);
    expect(recommendStart("experienced", 35, 96)).toEqual(place);
    expect(recommendStart("experienced", 45, 100)).toEqual(place);
    expect(capitals).toBe("caps-left-shift");
  });

  it("sends anything above 45 WPM to the fluency stage", () => {
    const place = { kind: "stage", stage: "fluency", unitId: fluency };
    expect(recommendStart("experienced", 45.1, 95)).toEqual(place);
    expect(recommendStart("experienced", 46, 90)).toEqual(place);
    expect(recommendStart("experienced", 59, 100)).toEqual(place);
    expect(fluency).toBe("fluency-top-100");
  });

  it("sends a fast and clean touch typist straight to the trainer and tests", () => {
    expect(SKIP_COURSE_WPM).toBe(60);
    expect(SKIP_COURSE_ACCURACY).toBe(95);
    expect(recommendStart("experienced", 60, 95)).toEqual({ kind: "practice", stage: null, unitId: null });
    expect(recommendStart("experienced", 110, 98.4)).toEqual({ kind: "practice", stage: null, unitId: null });
  });

  it("keeps a fast but untidy touch typist in the fluency stage", () => {
    expect(recommendStart("experienced", 90, 94.9)).toEqual({ kind: "stage", stage: "fluency", unitId: fluency });
    expect(recommendStart("experienced", 90, null)).toEqual({ kind: "stage", stage: "fluency", unitId: fluency });
  });

  it("uses the course's own starting point for a touch typist who skipped the test", () => {
    expect(recommendStart("experienced", null, null)).toEqual({
      kind: "stage",
      stage: "fluency",
      unitId: firstUnitFor("experienced"),
    });
  });

  it("only ever names stages and units that exist", () => {
    const stages = new Set(STAGES.map((s) => s.id));
    const cases: [Parameters<typeof recommendStart>[0], number | null, number | null][] = [
      ["new", null, null],
      ["relearner", 30, 90],
      ["experienced", 10, 99],
      ["experienced", 30, 95],
      ["experienced", 50, 95],
      ["experienced", 80, 99],
    ];
    for (const [profile, wpm, accuracy] of cases) {
      const place = recommendStart(profile, wpm, accuracy);
      if (place.kind === "practice") continue;
      expect(stages.has(place.stage)).toBe(true);
      expect(unitMeta(place.unitId)?.stage).toBe(place.stage);
    }
  });
});

describe("startHref", () => {
  it("is the lesson page for a unit or a stage", () => {
    expect(startHref({ kind: "unit", stage: "home", unitId: "home-fj" })).toBe("/learn/home-fj/");
    expect(startHref({ kind: "stage", stage: "fluency", unitId: "fluency-top-100" })).toBe("/learn/fluency-top-100/");
  });

  it("is the smart trainer when the course is skipped", () => {
    expect(startHref({ kind: "practice", stage: null, unitId: null })).toBe("/trainer/");
  });
});

describe("describeStart", () => {
  it("names the stage to begin at", () => {
    const capitals = describeStart(recommendStart("experienced", 30, 95));
    expect(capitals.title).toBe("Start at Capitals and punctuation");
    expect(capitals.action).toBe("Start Capitals and punctuation");

    const fluency = describeStart(recommendStart("experienced", 50, 95));
    expect(fluency.title).toBe("Start at Fluency");
  });

  it("names the unit when the letters are worth a fresh pass", () => {
    const letters = describeStart(recommendStart("experienced", 20, 95));
    expect(letters.title).toBe("Start with the home row");
    expect(letters.action).toBe("Start with F and J");
  });

  it("calls the first unit of the course lesson 1", () => {
    const place = recommendStart("new", null, null);
    expect(unitMeta(place.unitId as string)?.number).toBe(1);
    expect(describeStart(place).title).toBe("Start with lesson 1");
    expect(describeStart(place).action).toBe("Start lesson 1");
  });

  it("names a relearner's unit, which is Unit 2 and not lesson 1", () => {
    // A relearner skips the tour, so the button opens the page headed "Unit 2 · Home position and bumps".
    for (const place of [recommendStart("relearner", 40, 92), recommendStart("relearner", null, null)]) {
      expect(startHref(place)).toBe("/learn/keyboard-home-position/");
      expect(unitMeta(place.unitId as string)?.number).toBe(2);
      const copy = describeStart(place);
      expect(copy.title).toBe("Start with Home position and bumps");
      expect(copy.action).toBe("Start with Home position and bumps");
      expect(copy.why).toBe("Find the home row by touch, using the bumps on F and J.");
    }
  });

  it("says lesson 1 for the unit numbered 1 and for no other", () => {
    for (const unit of UNIT_LIST) {
      const copy = describeStart({ kind: "unit", stage: unit.stage, unitId: unit.id });
      expect([unit.id, /lesson 1\b/.test(copy.title), /lesson 1\b/.test(copy.action)]).toEqual([
        unit.id,
        unit.number === 1,
        unit.number === 1,
      ]);
    }
  });

  it("points past the course when there is nothing left to gain from it", () => {
    const practice = describeStart(recommendStart("experienced", 90, 98));
    expect(practice.title).toBe("Go straight to the trainer and tests");
    expect(practice.action).toBe("Open the smart trainer");
  });

  it("always says why, in a sentence", () => {
    const places = [
      recommendStart("new", null, null),
      recommendStart("relearner", 40, 92),
      recommendStart("experienced", 20, 95),
      recommendStart("experienced", 30, 95),
      recommendStart("experienced", 50, 95),
      recommendStart("experienced", 90, 98),
    ];
    for (const place of places) expect(describeStart(place).why).toMatch(/\.$/);
  });
});

describe("knownKeysFor", () => {
  const ALPHABET = [..."abcdefghijklmnopqrstuvwxyz"];

  it("leaves the taught keys alone for everyone but a touch typist", () => {
    const taught = ["f", "j", " "];
    expect(knownKeysFor(null, taught)).toEqual(taught);
    expect(knownKeysFor("new", taught)).toEqual(taught);
    expect(knownKeysFor("relearner", taught)).toEqual(taught);
  });

  it("gives a touch typist every letter from the start, with Space last", () => {
    const known = knownKeysFor("experienced", [" "]);
    expect(known).toHaveLength(27); // 26 letters + Space
    expect([...known].slice(0, 26).sort()).toEqual(ALPHABET);
    expect(known[26]).toBe(" ");
    // In the order the course teaches them.
    expect(known.slice(0, 4)).toEqual(["f", "j", "d", "k"]);
  });

  it("keeps whatever else a touch typist has been taught, without repeats", () => {
    const known = knownKeysFor("experienced", ["f", "j", "J", "?", " "]);
    expect(known).toHaveLength(29); // 26 letters + J + ? + Space
    expect(known.slice(26)).toEqual(["J", "?", " "]);
    expect(new Set(known).size).toBe(known.length);
  });

  it("does not change the list it was given", () => {
    const taught = ["f", "j", " "];
    knownKeysFor("experienced", taught);
    expect(taught).toEqual(["f", "j", " "]);
  });
});
