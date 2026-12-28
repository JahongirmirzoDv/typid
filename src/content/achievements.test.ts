import { describe, expect, it } from "vitest";
import type { StageId } from "@/content/curriculum/types";
import { VIM_UNITS } from "@/content/vim/units";
import {
  BADGES,
  BADGE_BY_ID,
  BADGE_GROUPS,
  EMPTY_CONTEXT,
  GAME_COUNT,
  earnedBadgeIds,
  newBadges,
  type BadgeContext,
  type BadgeGroup,
} from "./achievements";

const ALL_STAGES: StageId[] = [
  "keyboard",
  "home",
  "top",
  "bottom",
  "capitals",
  "editing",
  "fluency",
  "numbers",
  "symbols",
  "code",
  "numpad",
  "mastery",
];

/** A learner who has done everything there is to do. */
const MAXED: BadgeContext = {
  bestTestWpm: 200,
  bestTestAccuracy: 100,
  accurateTestRun: 50,
  testsTaken: 500,
  totalMinutes: 60 * 80,
  streak: 365,
  goalsMet: 300,
  lessonsCompleted: 500,
  unitsCompleted: 81,
  stagesCompleted: ALL_STAGES,
  coreComplete: true,
  courseComplete: true,
  charsLearned: 94,
  homeKeysLearned: 8,
  lettersLearned: 26,
  recallRounds: 200,
  keyboardFilled: true,
  practiceRuns: 300,
  gamesPlayed: 100,
  bestScores: { "word-rain": 900, "alphabet-sprint": 40, climber: 77, "balloon-pop": 310, "bot-race": 5 },
  vimUnits: 85,
  vimChecks: 13,
  vimAllChecks: true,
  vimCommands: 120,
  vimExam: true,
};

const ctx = (over: Partial<BadgeContext>): BadgeContext => ({ ...EMPTY_CONTEXT, ...over });
const earned = (over: Partial<BadgeContext>) => earnedBadgeIds(ctx(over));
const inGroup = (group: BadgeGroup) => BADGES.filter((b) => b.group === group).map((b) => b.id);
/** Ids that start with `prefix` followed by a number, in list order, with that number. */
const tiers = (prefix: string) =>
  BADGES.filter((b) => new RegExp(`^${prefix}-\\d+$`).test(b.id)).map((b) => ({
    id: b.id,
    at: Number(b.id.slice(prefix.length + 1)),
  }));

describe("the badge list", () => {
  it("has about 40 badges for typing, and five for Vim", () => {
    const typing = BADGES.filter((b) => b.group !== "vim").length;
    expect(typing).toBeGreaterThanOrEqual(40);
    expect(typing).toBeLessThanOrEqual(55);
    expect(BADGES.length - typing).toBe(5);
  });

  it("gives every badge its own id and its own title", () => {
    expect(new Set(BADGES.map((b) => b.id)).size).toBe(BADGES.length);
    expect(new Set(BADGES.map((b) => b.title)).size).toBe(BADGES.length);
  });

  it("uses lowercase ids made of letters, digits and hyphens", () => {
    for (const b of BADGES) expect(b.id, b.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("says in one plain sentence what earns each badge", () => {
    for (const b of BADGES) {
      expect(b.title.trim(), b.id).not.toBe("");
      expect(b.description, b.id).toMatch(/^[A-Z].*\.$/);
      expect(b.description.length, b.id).toBeLessThanOrEqual(110);
      // Plain text only: no emoji or other symbols outside ASCII.
      expect(`${b.title} ${b.description}`, b.id).toMatch(/^[\x20-\x7e]+$/);
    }
  });

  it("puts every badge in a listed group, and leaves no group empty", () => {
    const groups = BADGE_GROUPS.map((g) => g.id);
    expect(new Set(groups).size).toBe(groups.length);
    for (const b of BADGES) expect(groups, b.id).toContain(b.group);
    for (const g of groups) expect(inGroup(g).length, g).toBeGreaterThan(0);
  });

  it("can be looked up by id", () => {
    for (const b of BADGES) expect(BADGE_BY_ID.get(b.id)).toBe(b);
    expect(BADGE_BY_ID.get("no-such-badge")).toBeUndefined();
  });
});

describe("earning badges", () => {
  it("gives a brand-new learner nothing", () => {
    expect(earnedBadgeIds(EMPTY_CONTEXT)).toEqual([]);
  });

  it("can reach every badge", () => {
    const all = new Set(earnedBadgeIds(MAXED));
    for (const b of BADGES) expect(all.has(b.id), b.id).toBe(true);
  });

  it("reports only the badges not earned before, in list order", () => {
    const have = { "speed-20": 1, "speed-30": 2 };
    expect(newBadges(ctx({ bestTestWpm: 45 }), have).map((b) => b.id)).toEqual(["speed-40"]);
    expect(newBadges(ctx({ bestTestWpm: 45 }), {}).map((b) => b.id)).toEqual(["speed-20", "speed-30", "speed-40"]);
    expect(newBadges(EMPTY_CONTEXT, {})).toEqual([]);
  });
});

describe("speed badges", () => {
  it("come at 20, 30, 40, 50, 60, 70, 80, 100, 120 and 150 WPM, slowest first", () => {
    expect(tiers("speed").map((t) => t.at)).toEqual([20, 30, 40, 50, 60, 70, 80, 100, 120, 150]);
    expect(inGroup("speed")).toEqual(tiers("speed").map((t) => t.id));
  });

  it("are each earned at exactly their speed, and a faster one never comes without the slower ones", () => {
    for (let wpm = 0; wpm <= 200; wpm += 0.5) {
      const want = tiers("speed")
        .filter((t) => wpm >= t.at)
        .map((t) => t.id);
      expect(earned({ bestTestWpm: wpm }), `${wpm} WPM`).toEqual(want);
    }
  });

  it("do not round up", () => {
    expect(earned({ bestTestWpm: 39.99 })).toEqual(["speed-20", "speed-30"]);
  });
});

describe("accuracy badges", () => {
  it("are a test at 98%, a test at 100%, and ten tests running above 95%", () => {
    expect(inGroup("accuracy")).toEqual(["accuracy-98", "accuracy-100", "accuracy-run-10"]);
  });

  it("need the real number, not a rounded one", () => {
    expect(earned({ bestTestAccuracy: 97.9 })).toEqual([]);
    expect(earned({ bestTestAccuracy: 98 })).toEqual(["accuracy-98"]);
    expect(earned({ bestTestAccuracy: 99.9 })).toEqual(["accuracy-98"]);
    expect(earned({ bestTestAccuracy: 100 })).toEqual(["accuracy-98", "accuracy-100"]);
  });

  it("need ten accurate tests in a row for the run badge", () => {
    expect(earned({ accurateTestRun: 9 })).toEqual([]);
    expect(earned({ accurateTestRun: 10 })).toEqual(["accuracy-run-10"]);
  });
});

describe("streak and daily-goal badges", () => {
  it("come at 3, 7, 14, 30, 60 and 100 days in a row", () => {
    expect(tiers("streak").map((t) => t.at)).toEqual([3, 7, 14, 30, 60, 100]);
  });

  it("are earned in order as the streak grows", () => {
    for (let days = 0; days <= 120; days++) {
      const want = tiers("streak")
        .filter((t) => days >= t.at)
        .map((t) => t.id);
      expect(earned({ streak: days }), `${days} days`).toEqual(want);
    }
  });

  it("reward reaching the daily goal on 1, 7 and 30 days", () => {
    expect(tiers("goal").map((t) => t.at)).toEqual([1, 7, 30]);
    for (let days = 0; days <= 40; days++) {
      const want = tiers("goal")
        .filter((t) => days >= t.at)
        .map((t) => t.id);
      expect(earned({ goalsMet: days }), `${days} goals`).toEqual(want);
    }
  });

  it("share one group, streaks first", () => {
    expect(inGroup("streaks")).toEqual([...tiers("streak"), ...tiers("goal")].map((t) => t.id));
  });
});

describe("time badges", () => {
  it("come at 1, 5, 10, 25 and 50 hours of practice", () => {
    expect(tiers("time").map((t) => t.at)).toEqual([1, 5, 10, 25, 50]);
    expect(inGroup("time")).toEqual(tiers("time").map((t) => t.id));
  });

  it("are earned in order as the minutes add up", () => {
    // 59 minutes is not yet an hour; 60 is.
    expect(earned({ totalMinutes: 59.9 })).toEqual([]);
    expect(earned({ totalMinutes: 60 })).toEqual(["time-1"]);
    for (let minutes = 0; minutes <= 60 * 55; minutes += 30) {
      const want = tiers("time")
        .filter((t) => minutes >= t.at * 60)
        .map((t) => t.id);
      expect(earned({ totalMinutes: minutes }), `${minutes} min`).toEqual(want);
    }
  });
});

describe("course badges", () => {
  it("are the first lesson, one for each of the 12 stages, the core path and the whole course", () => {
    expect(inGroup("course")).toEqual([
      "course-first-lesson",
      ...ALL_STAGES.map((s) => `stage-${s}`),
      "course-core",
      "course-all",
    ]);
  });

  it("give the first-lesson badge for one finished lesson", () => {
    expect(earned({ lessonsCompleted: 1 })).toEqual(["course-first-lesson"]);
    expect(earned({ unitsCompleted: 1 })).toEqual(["course-first-lesson"]);
  });

  it("give each stage badge for its own stage only", () => {
    for (const stage of ALL_STAGES) {
      expect(earned({ stagesCompleted: [stage] }), stage).toEqual([`stage-${stage}`]);
    }
  });

  it("give the core-path and whole-course badges only when the course says so", () => {
    expect(earned({ coreComplete: true })).toEqual(["course-core"]);
    expect(earned({ courseComplete: true })).toEqual(["course-all"]);
    expect(earned({ stagesCompleted: ALL_STAGES }).filter((id) => id.startsWith("course-"))).toEqual([]);
  });
});

describe("memory badges", () => {
  it("are the first key, the home keys, the letters, all 94 characters and the filled keyboard", () => {
    expect(inGroup("memory")).toEqual(["memory-first", "memory-home", "memory-letters", "memory-all", "memory-fill"]);
  });

  it("count keys that have all three lights", () => {
    expect(earned({ charsLearned: 1 })).toEqual(["memory-first"]);
    expect(earned({ charsLearned: 7, homeKeysLearned: 7 })).toEqual(["memory-first"]);
    expect(earned({ charsLearned: 8, homeKeysLearned: 8 })).toEqual(["memory-first", "memory-home"]);
    expect(earned({ charsLearned: 25, lettersLearned: 25 })).toEqual(["memory-first"]);
    expect(earned({ charsLearned: 26, lettersLearned: 26 })).toEqual(["memory-first", "memory-letters"]);
    expect(earned({ charsLearned: 93 })).toEqual(["memory-first"]);
    expect(earned({ charsLearned: 94 })).toEqual(["memory-first", "memory-all"]);
  });

  it("give the fill badge for a whole keyboard placed from memory", () => {
    expect(earned({ keyboardFilled: true })).toEqual(["memory-fill"]);
  });
});

describe("Vim badges", () => {
  it("are the first unit, the first stage check, 25 commands, all checks and the exam", () => {
    expect(inGroup("vim")).toEqual(["vim-first-unit", "vim-first-check", "vim-commands-25", "vim-all-checks", "vim-exam"]);
  });

  it("are each earned by their own milestone", () => {
    expect(earned({ vimUnits: 1 })).toEqual(["vim-first-unit"]);
    expect(earned({ vimUnits: 6, vimChecks: 1 })).toEqual(["vim-first-unit", "vim-first-check"]);
    expect(earned({ vimCommands: 24 })).toEqual([]);
    expect(earned({ vimCommands: 25 })).toEqual(["vim-commands-25"]);
    expect(earned({ vimAllChecks: true })).toEqual(["vim-all-checks"]);
    expect(earned({ vimExam: true })).toEqual(["vim-exam"]);
  });

  it("say how many checks there are", () => {
    const checks = VIM_UNITS.filter((u) => u.kind === "checkpoint").length;
    expect(BADGE_BY_ID.get("vim-all-checks")?.description).toContain(` ${checks} `);
  });
});

describe("badges for games and for trying each section", () => {
  it("are a first game, every game, and every section", () => {
    expect(inGroup("explore")).toEqual(["explore-game", "explore-all-games", "explore-sections"]);
    expect(GAME_COUNT).toBe(5);
  });

  it("give the first-game badge for one game played", () => {
    expect(earned({ gamesPlayed: 1, bestScores: { climber: 12 } })).toEqual(["explore-game"]);
  });

  it("give the every-game badge once all five games have a score", () => {
    const four = { "word-rain": 1, "alphabet-sprint": 2, climber: 3, "balloon-pop": 0 };
    expect(earned({ gamesPlayed: 9, bestScores: four })).toEqual(["explore-game"]);
    expect(earned({ gamesPlayed: 9, bestScores: { ...four, "bot-race": 1 } })).toEqual([
      "explore-game",
      "explore-all-games",
    ]);
  });

  it("give the every-section badge for a test, a lesson, a drill, a recall round and a game", () => {
    const all = { testsTaken: 1, lessonsCompleted: 1, practiceRuns: 1, recallRounds: 1, gamesPlayed: 1 };
    expect(earned(all)).toContain("explore-sections");
    for (const key of Object.keys(all) as (keyof typeof all)[]) {
      expect(earned({ ...all, [key]: 0 }), key).not.toContain("explore-sections");
    }
  });
});
