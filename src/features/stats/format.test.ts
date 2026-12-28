import { describe, expect, it } from "vitest";
import { UNIT_LIST } from "@/content/curriculum";
import { GAMES } from "@/features/games/catalog";
import { EXERCISES } from "@/features/recall/exercises";
import { runMode } from "@/features/recall/score";
import {
  formatDate,
  formatDateTime,
  formatDayLong,
  formatMinutes,
  formatShortDate,
  formatTotalTime,
  keyLabel,
  kindLabel,
  modeLabel,
  percent,
  plural,
} from "./format";

describe("formatTotalTime", () => {
  it("writes minutes, then hours and minutes", () => {
    expect(formatTotalTime(0)).toBe("0m");
    expect(formatTotalTime(59_000)).toBe("0m"); // under a minute rounds down
    expect(formatTotalTime(42 * 60_000)).toBe("42m");
    expect(formatTotalTime(60 * 60_000)).toBe("1h 00m");
    expect(formatTotalTime((3 * 60 + 5) * 60_000 + 30_000)).toBe("3h 05m");
  });
});

describe("formatMinutes", () => {
  it("rounds to whole minutes but never hides a little practice", () => {
    expect(formatMinutes(0)).toBe("0 min");
    expect(formatMinutes(20_000)).toBe("under 1 min");
    expect(formatMinutes(90_000)).toBe("2 min"); // 1.5 rounds up
    expect(formatMinutes(600_000)).toBe("10 min");
  });
});

describe("dates", () => {
  const at = Date.UTC(2026, 0, 5, 9, 7);
  it("writes dates the short English way", () => {
    expect(formatDate(at, "UTC")).toBe("5 Jan 2026");
    expect(formatShortDate(at, "UTC")).toBe("5 Jan");
    expect(formatDateTime(at, "UTC")).toBe("5 Jan 2026, 09:07");
  });

  it("names a stored day in full", () => {
    expect(formatDayLong("2026-12-26")).toBe("Saturday 26 December 2026");
    expect(formatDayLong("not-a-day")).toBe("not-a-day");
  });
});

describe("labels", () => {
  it("reads test modes as words", () => {
    expect(modeLabel("test", "time-30")).toBe("time 30");
    expect(modeLabel("test", "words-100")).toBe("words 100");
    expect(modeLabel("test", "quote-short")).toBe("quote short");
    expect(modeLabel("test", "zen")).toBe("zen");
  });

  it("reads practice modes as words", () => {
    expect(modeLabel("practice", "practice-slow-pairs")).toBe("slow pairs");
    expect(modeLabel("practice", "trainer")).toBe("trainer");
  });

  it("names a lesson by its unit and step", () => {
    // A lesson run is saved under "<unit id>.<step number>".
    expect(modeLabel("lesson", "home-fj.10")).toBe("F and J, step 10");
    expect(modeLabel("lesson", "home-dk.12")).toBe("D and K, step 12");
    expect(modeLabel("lesson", "home-fj")).toBe("F and J");
  });

  it("has a name for every unit of the course", () => {
    for (const unit of UNIT_LIST) expect(modeLabel("lesson", `${unit.id}.3`)).toBe(`${unit.title}, step 3`);
  });

  it("names a game by its title", () => {
    expect(modeLabel("game", "word-rain")).toBe("Word Rain");
    expect(modeLabel("game", "bot-race")).toBe("Bot Race");
    for (const game of GAMES) expect(modeLabel("game", game.slug)).toBe(game.title);
  });

  it("names a recall round by its exercise", () => {
    // A recall round is saved under "recall-<exercise id>".
    expect(modeLabel("recall", "recall-find")).toBe("Find the key");
    expect(modeLabel("recall", "recall-name")).toBe("What key is this?");
    expect(modeLabel("recall", "recall-dictation")).toBe("Letter dictation");
    // The bare id of an exercise reads the same.
    expect(modeLabel("recall", "find")).toBe("Find the key");
  });

  it("has a name for every recall exercise, under the id its rounds are really saved with", () => {
    const letters = "abcdefghijklmnopqrstuvwxyz".split("");
    for (const exercise of EXERCISES) expect(modeLabel("recall", runMode(exercise.id, letters, letters))).toBe(exercise.name);
  });

  it("says so when Fill the keyboard was played with only some of the letters", () => {
    const letters = "abcdefghijklmnopqrstuvwxyz".split("");
    // Such a round is saved apart, as "recall-fill-part".
    expect(modeLabel("recall", runMode("fill", letters, ["f", "j", "d", "k"]))).toBe("Fill the keyboard, in part");
    expect(modeLabel("recall", "recall-fill")).toBe("Fill the keyboard");
  });

  it("keeps every recall name short enough to be read whole in the History table", () => {
    // The Mode column cuts a name after about 28 characters and hides the rest behind "…".
    const ids = [...EXERCISES.map((exercise) => `recall-${exercise.id}`), "recall-fill-part"];
    for (const id of ids) expect(modeLabel("recall", id).length, id).toBeLessThanOrEqual(26);
  });

  it("names a Vim unit by its title, and a Vim round by its mode", () => {
    expect(modeLabel("vim", "vim-words")).toBe("Word by word");
    expect(modeLabel("vim", "vim-exam")).toBe("The Vim exam");
    expect(modeLabel("vim", "vim-practice-hop")).toBe("Vim practice: Target hop");
    expect(modeLabel("vim", "vim-practice-daily")).toBe("Vim practice: Edit of the day");
    expect(modeLabel("vim", "vim-gone")).toBe("vim-gone");
    expect(modeLabel("vim", "vim-practice-gone")).toBe("vim-practice-gone");
    // Another kind's id is not a Vim unit.
    expect(modeLabel("game", "vim-words")).toBe("vim-words");
  });

  it("leaves ids it does not know alone", () => {
    expect(modeLabel("lesson", "home-fj-type-2")).toBe("home-fj-type-2");
    expect(modeLabel("lesson", "no-such-unit.3")).toBe("no-such-unit.3");
    expect(modeLabel("game", "old-game")).toBe("old-game");
    expect(modeLabel("recall", "recall-old-exercise")).toBe("recall-old-exercise");
    expect(modeLabel("recall", "recall-find-part")).toBe("recall-find-part");
    expect(modeLabel("recall", "recall-")).toBe("recall-");
    expect(modeLabel("recall", "")).toBe("");
  });

  it("names an exercise only for a recall round", () => {
    // "find" inside another kind's id is not the exercise.
    expect(modeLabel("game", "recall-find")).toBe("recall-find");
    expect(modeLabel("lesson", "recall-find")).toBe("recall-find");
  });

  it("names the kinds of run", () => {
    expect(kindLabel("test")).toBe("Test");
    expect(kindLabel("recall")).toBe("Recall");
    expect(kindLabel("vim")).toBe("Vim");
  });

  it("names keys that have no visible character", () => {
    expect(keyLabel(" ")).toBe("Space");
    expect(keyLabel("\n")).toBe("Enter");
    expect(keyLabel("a")).toBe("a");
    expect(keyLabel("A")).toBe("A");
  });
});

describe("percent and plural", () => {
  it("rounds a percentage down so 94.9 never reads as 95", () => {
    expect(percent(94.96)).toBe("94%");
    expect(percent(100)).toBe("100%");
  });

  it("picks the right word for a count", () => {
    expect(plural(1, "test")).toBe("1 test");
    expect(plural(3, "test")).toBe("3 tests");
    expect(plural(2, "day", "days")).toBe("2 days");
  });
});
