import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { missedWords } from "@/engine/keystats";
import { computeStats } from "@/engine/stats";
import { session, type } from "@/engine/testing";
import * as awards from "@/features/motivation/award";
import { textKey } from "@/features/test/config";
import { useToday } from "@/features/motivation/today";
import * as store from "@/store/db";
import { getDays, getKeyStats, getMissedWords, getValue, localDay, recentResults, saveRun, wipeData } from "@/store/db";
import { getProgress, useProgress } from "@/store/progress";
import { completeRun, inWordLists, isWrittenWord, madeOfListedWords } from "./complete";

const NOON = Date.UTC(2026, 11, 26, 12);

function run(text: string, keys: string, step = 150) {
  const s = session(text);
  type(s, keys, 0, step);
  const record = s.record();
  return { record, stats: computeStats(record), failed: s.status === "failed" };
}

beforeEach(async () => {
  await wipeData();
});

describe("completeRun", () => {
  it("saves the result and tags it with the keyboard layout", async () => {
    const done = await completeRun({ kind: "test", mode: "words-10", run: run("cat dog", "cat dog"), at: NOON });
    const rows = await recentResults({});
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(done.row.id);
    expect(rows[0].info).toMatchObject({ layout: "qwerty" });
  });

  it("feeds the keystrokes into the per-key statistics", async () => {
    await completeRun({ kind: "test", mode: "words-10", run: run("cat", "cat"), at: NOON });
    expect(Object.keys(await getKeyStats("qwerty")).sort()).toEqual(["a", "c", "t"]);
  });

  it("can skip learning, for runs that are not ordinary typing", async () => {
    await completeRun({ kind: "game", mode: "word-rain", run: run("cat", "cat"), at: NOON, learn: false });
    expect(await getKeyStats("qwerty")).toEqual({});
  });

  it("counts a word that was typed wrong as a missed word", async () => {
    // "cat" was typed "cxt": one missed word, counted once.
    await completeRun({ kind: "test", mode: "words-10", run: run("cat dog", "cxt dog"), at: NOON });
    expect(await getMissedWords()).toEqual([{ word: "cat", count: 1, lastAt: NOON }]);
  });

  // Letter groups, numbers and code are not words: "My missed words" must not fill up with them.
  it("leaves the missed words alone when the text was not real words, and still learns the keys", async () => {
    const drill = run("jfj ded", "jfk ded");
    expect(missedWords(drill.stats)).toEqual(["jfj"]);
    await completeRun({ kind: "practice", mode: "practice-finger", run: drill, at: NOON, missedWords: false });
    expect(await getMissedWords()).toEqual([]);
    // j, f, j, then k where j was wanted; a space; d, e, d.
    expect(Object.keys(await getKeyStats("qwerty")).sort()).toEqual([" ", "d", "e", "f", "j"]);
    // j: right the first time, then wrong the second: two presses.
    expect((await getKeyStats("qwerty")).j.n).toBe(2);
  });

  // A lesson sentence may hold a number or a lone letter among its words: only the words count.
  it("counts only the words a test says yes to, and still learns every key", async () => {
    // "cat" typed "cxt", "7" typed "8" and "f" typed "g": three wrong, one of them a word.
    const text = run("cat 7 f dog", "cxt 8 g dog");
    expect(missedWords(text.stats)).toEqual(["cat", "7", "f"]);
    await completeRun({ kind: "lesson", mode: "numbers-47.9", run: text, at: NOON, missedWords: isWrittenWord });
    expect(await getMissedWords()).toEqual([{ word: "cat", count: 1, lastAt: NOON }]);
    expect(Object.keys(await getKeyStats("qwerty")).sort()).toEqual([" ", "7", "a", "c", "d", "f", "g", "o", "t"]);
  });

  it("saves the same result whichever words count", async () => {
    const text = run("cat 7 dog", "cxt 8 dog");
    const all = await completeRun({ kind: "practice", mode: "one", run: text, at: NOON });
    const some = await completeRun({ kind: "practice", mode: "two", run: text, at: NOON + 1, missedWords: () => false });
    const what = (row: typeof all.row) => ({ ...row, id: 0, mode: "", at: 0, updatedAt: 0 });
    expect(what(some.row)).toEqual(what(all.row));
    // Only the first run counted its two wrong words.
    expect((await getMissedWords()).map((m) => [m.word, m.count]).sort()).toEqual([
      ["7", 1],
      ["cat", 1],
    ]);
  });

  it("reports a personal best the first time and whenever the speed improves", async () => {
    const slow = await completeRun({ kind: "test", mode: "words-10", run: run("cat dog", "cat dog", 400), at: NOON });
    expect(slow.isBest).toBe(true);
    expect(slow.previousBest).toBeUndefined();

    const fast = await completeRun({ kind: "test", mode: "words-10", run: run("cat dog", "cat dog", 100), at: NOON + 1 });
    expect(fast.isBest).toBe(true);
    expect(fast.previousBest?.wpm).toBe(slow.row.wpm);

    const slower = await completeRun({ kind: "test", mode: "words-10", run: run("cat dog", "cat dog", 300), at: NOON + 2 });
    expect(slower.isBest).toBe(false);

    // As fast as the best is not faster: the record stays with the earlier run.
    const equal = await completeRun({ kind: "test", mode: "words-10", run: run("cat dog", "cat dog", 100), at: NOON + 3 });
    expect(equal.row.wpm).toBe(fast.row.wpm);
    expect(equal.isBest).toBe(false);
  });

  // One mode id, "time-30", is shared by every 30-second test: the settings are saved beside it.
  it("reports a personal best only against earlier results with the same settings", async () => {
    const easy = { tier: "200", punctuation: false, numbers: false, difficulty: "normal" };
    const hard = { tier: "10k", punctuation: true, numbers: true, difficulty: "normal" };
    const at = (step: number) => run("cat dog", "cat dog", step);

    const fastEasy = await completeRun({ kind: "test", mode: "time-30", run: at(100), info: easy, at: NOON });
    expect(fastEasy.isBest).toBe(true);

    // Slower than the easy test, but the first with the big list, punctuation and numbers.
    const firstHard = await completeRun({ kind: "test", mode: "time-30", run: at(300), info: hard, at: NOON + 1 });
    expect(firstHard.previousBest).toBeUndefined();
    expect(firstHard.isBest).toBe(true);

    // Faster than the hard test, slower than the easy one it is compared with.
    const slowEasy = await completeRun({ kind: "test", mode: "time-30", run: at(200), info: easy, at: NOON + 2 });
    expect(slowEasy.previousBest?.id).toBe(fastEasy.row.id);
    expect(slowEasy.isBest).toBe(false);

    const fasterHard = await completeRun({ kind: "test", mode: "time-30", run: at(250), info: hard, at: NOON + 3 });
    expect(fasterHard.previousBest?.id).toBe(firstHard.row.id);
    expect(fasterHard.isBest).toBe(true);

    // The difficulty is a setting too.
    const expert = await completeRun({ kind: "test", mode: "time-30", run: at(400), info: { ...easy, difficulty: "expert" }, at: NOON + 4 });
    expect(expert.previousBest).toBeUndefined();
    expect(expert.isBest).toBe(true);
  });

  it("compares with an older result that lacks a setting as if it had the default", async () => {
    // Saved before settings were kept: no details at all.
    const old = await completeRun({ kind: "test", mode: "time-30", run: run("cat dog", "cat dog", 100), at: NOON });
    const easy = { tier: "200", punctuation: false, numbers: false, difficulty: "normal" };
    const now = await completeRun({ kind: "test", mode: "time-30", run: run("cat dog", "cat dog", 200), info: easy, at: NOON + 1 });
    expect(now.previousBest?.id).toBe(old.row.id);
    expect(now.isBest).toBe(false);

    const punctuated = await completeRun({
      kind: "test",
      mode: "time-30",
      run: run("cat dog", "cat dog", 200),
      info: { ...easy, punctuation: true },
      at: NOON + 2,
    });
    expect(punctuated.previousBest).toBeUndefined();
  });

  it("compares a quote with quotes of the same length, however the quote was picked", async () => {
    const quote = (mode: string, quoteLength: string, step: number, at: number) =>
      completeRun({ kind: "test", mode, run: run("cat dog", "cat dog", step), info: { difficulty: "normal", quoteId: `q${at}`, quoteLength }, at });

    const short = await quote("quote-short", "short", 100, NOON);
    const epic = await quote("quote-all", "epic", 300, NOON + 1);
    expect(epic.previousBest).toBeUndefined();
    expect(epic.isBest).toBe(true);

    // A short quote that came up under "all" is still a short quote.
    const shortAgain = await quote("quote-all", "short", 200, NOON + 2);
    expect(shortAgain.previousBest?.id).toBe(short.row.id);
    expect(shortAgain.isBest).toBe(false);
  });

  it("compares the learner's own text only with the same text typed before", async () => {
    const mine = (text: string, step: number, at: number) =>
      completeRun({ kind: "test", mode: "custom", run: run(text, text, step), info: { difficulty: "normal" }, at });

    const first = await mine("my own words", 300, NOON);
    expect(first.isBest).toBe(true);
    // The result says which text it was, and does not keep the text.
    expect(first.row.info?.text).toBe(textKey("my own words"));

    // Much faster, but another text: nothing to compare it with yet.
    const other = await mine("a a a a", 50, NOON + 1);
    expect(other.previousBest).toBeUndefined();
    expect(other.isBest).toBe(true);

    const slower = await mine("my own words", 400, NOON + 2);
    expect(slower.previousBest?.id).toBe(first.row.id);
    expect(slower.isBest).toBe(false);

    const faster = await mine("my own words", 200, NOON + 3);
    expect(faster.previousBest?.id).toBe(first.row.id);
    expect(faster.isBest).toBe(true);
  });

  it("does not compare an own text with an older result that does not say which text it was", async () => {
    // Saved before the text was told apart: fast, and on who knows what.
    const fast = run("a a a a", "a a a a", 50);
    await saveRun({ kind: "test", mode: "custom", stats: fast.stats, at: NOON - 1, info: { difficulty: "normal" } });

    const now = await completeRun({ kind: "test", mode: "custom", run: run("my own words", "my own words", 300), info: { difficulty: "normal" }, at: NOON });
    expect(now.previousBest).toBeUndefined();
    expect(now.isBest).toBe(true);
  });

  it("never reports a personal best for a run of slow and missed words, a new text every time", async () => {
    const practice = (step: number, at: number) =>
      completeRun({ kind: "test", mode: "custom", run: run("cat dog", "cat dog", step), info: { difficulty: "normal", practice: true }, at });

    const first = await practice(300, NOON);
    expect(first.isBest).toBe(false);
    expect(first.previousBest).toBeUndefined();
    expect(first.row.info).not.toHaveProperty("text");

    const faster = await practice(100, NOON + 1);
    expect(faster.isBest).toBe(false);
    expect(faster.previousBest).toBeUndefined();
  });

  it("says which text it was for the learner's own text only", async () => {
    const timed = await completeRun({ kind: "test", mode: "time-30", run: run("cat dog", "cat dog"), at: NOON });
    expect(timed.row.info).not.toHaveProperty("text");
    const lesson = await completeRun({ kind: "lesson", mode: "custom", run: run("cat dog", "cat dog"), at: NOON + 1 });
    expect(lesson.row.info).not.toHaveProperty("text");
  });

  it("compares a practice run only with runs of the same mode and options", async () => {
    const info = { tier: "1k", target: 40 };
    const first = await completeRun({ kind: "practice", mode: "trainer", run: run("cat dog", "cat dog", 100), info, at: NOON });
    // Slower, but on another word list: a first of its own.
    const other = await completeRun({ kind: "practice", mode: "trainer", run: run("cat dog", "cat dog", 300), info: { ...info, tier: "5k" }, at: NOON + 1 });
    expect(other.previousBest).toBeUndefined();
    expect(other.isBest).toBe(true);
    // Which key the drill was about changes from run to run, and is not an option.
    const again = await completeRun({ kind: "practice", mode: "trainer", run: run("cat dog", "cat dog", 300), info: { ...info, focus: "k" }, at: NOON + 2 });
    expect(again.previousBest?.id).toBe(first.row.id);
    expect(again.isBest).toBe(false);
  });

  it("compares lessons and games by what was run", async () => {
    const first = await completeRun({ kind: "lesson", mode: "home-fj.3", run: run("cat dog", "cat dog", 300), info: { unit: "home-fj" }, at: NOON });
    const second = await completeRun({ kind: "lesson", mode: "home-fj.3", run: run("cat dog", "cat dog", 100), at: NOON + 1 });
    expect(second.previousBest?.id).toBe(first.row.id);
    expect(second.isBest).toBe(true);
  });

  it("never counts a failed run as a personal best", async () => {
    const failed = { ...run("cat dog", "cat dog"), failed: true };
    const done = await completeRun({ kind: "practice", mode: "zero-mistake", run: failed, at: NOON });
    expect(done.isBest).toBe(false);
    expect(done.row.failed).toBe(true);
  });
});

describe("completeRun: the run is saved before anything is earned", () => {
  // "cat dog" at one key a second: 7 keys, 6 seconds from first to last. 6 s x 2 XP = 12 XP.
  const sixSeconds = () => run("cat dog", "cat dog", 1000);

  beforeEach(() => {
    useProgress.getState().reset();
    useProgress.setState({ hydrated: true });
    useToday.setState({ day: null, activeMs: 0 });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("earns nothing when the run cannot be saved", async () => {
    vi.spyOn(store, "saveRun").mockRejectedValueOnce(new Error("the disk is full"));
    await expect(completeRun({ kind: "test", mode: "words-10", run: sixSeconds(), at: NOON })).rejects.toThrow("the disk is full");

    expect(await recentResults({})).toEqual([]);
    expect(getProgress().xp).toBe(0);
    expect(getProgress().streak.current).toBe(0);
    expect(getProgress().badges).toEqual({});
    expect(getProgress().firstSeenAt).toBeNull();
    // The running totals and the header's time for today were not touched either.
    expect(await getValue(awards.TOTALS_KEY)).toBeUndefined();
    expect(useToday.getState().day).toBeNull();
  });

  it("earns as before once the run is saved, and the next run is not held up by one that failed", async () => {
    vi.spyOn(store, "saveRun").mockRejectedValueOnce(new Error("the disk is full"));
    await expect(completeRun({ kind: "test", mode: "words-10", run: sixSeconds(), at: NOON })).rejects.toThrow();

    const done = await completeRun({ kind: "test", mode: "words-10", run: sixSeconds(), at: NOON + 1 });
    expect(done.award.xp).toBe(12);
    expect(getProgress().xp).toBe(12);
    expect(getProgress().streak.current).toBe(1);
    expect(getProgress().firstSeenAt).toBe(NOON + 1);
    expect(await recentResults({})).toHaveLength(1);
  });

  it("saves first, then works out the award, and says so to the award", async () => {
    const order: string[] = [];
    const save = store.saveRun;
    const award = awards.awardForRun;
    vi.spyOn(store, "saveRun").mockImplementation((input) => {
      order.push("save");
      return save(input);
    });
    const awarding = vi.spyOn(awards, "awardForRun").mockImplementation((input) => {
      order.push("award");
      return award(input);
    });

    await completeRun({ kind: "test", mode: "words-10", run: sixSeconds(), at: NOON });
    expect(order).toEqual(["save", "award"]);
    // The award must not add this run's time by hand: the saved day already holds it.
    expect(awarding).toHaveBeenCalledWith(expect.objectContaining({ kind: "test", mode: "words-10", at: NOON, saved: true }));
  });

  it("adds the XP the run earned to that day", async () => {
    const done = await completeRun({ kind: "test", mode: "words-10", run: sixSeconds(), at: NOON });
    expect(done.award.xp).toBe(12);
    expect(await getDays()).toEqual([{ day: localDay(NOON), activeMs: 6000, runs: 1, chars: 7, xp: 12 }]);
  });

  it("shows the header today's time from the saved day: each run counted once", async () => {
    await completeRun({ kind: "test", mode: "words-10", run: sixSeconds(), at: NOON });
    expect(useToday.getState()).toEqual(expect.objectContaining({ day: localDay(NOON), activeMs: 6000 }));
    // 6 s + 6 s
    await completeRun({ kind: "test", mode: "words-10", run: sixSeconds(), at: NOON + 10_000 });
    expect(useToday.getState().activeMs).toBe(12_000);
    expect((await getDays())[0]).toMatchObject({ activeMs: 12_000, runs: 2 });
  });

  it("keeps the header's time in step with a saved run even when nothing could be awarded", async () => {
    vi.spyOn(awards, "awardForRun").mockResolvedValueOnce({
      xp: 0,
      level: 1,
      leveledUp: false,
      streak: getProgress().streak,
      newBadges: [],
    });
    await completeRun({ kind: "test", mode: "words-10", run: sixSeconds(), at: NOON });
    expect(await recentResults({})).toHaveLength(1);
    expect(useToday.getState()).toEqual(expect.objectContaining({ day: localDay(NOON), activeMs: 6000 }));
  });

  it("still returns the saved run when the day's XP could not be written", async () => {
    vi.spyOn(store, "addDayXp").mockRejectedValueOnce(new Error("the disk is full"));
    const done = await completeRun({ kind: "test", mode: "words-10", run: sixSeconds(), at: NOON });
    expect(done.row.id).toBe((await recentResults({}))[0].id);
    expect(getProgress().xp).toBe(12);
  });

  it("records one run at a time, so a second run is never saved in between", async () => {
    const order: string[] = [];
    const save = store.saveRun;
    const award = awards.awardForRun;
    vi.spyOn(store, "saveRun").mockImplementation((input) => {
      order.push(`save ${input.mode}`);
      return save(input);
    });
    vi.spyOn(awards, "awardForRun").mockImplementation((input) => {
      order.push(`award ${input.mode}`);
      return award(input);
    });

    await Promise.all([
      completeRun({ kind: "practice", mode: "first", run: sixSeconds(), at: NOON }),
      completeRun({ kind: "practice", mode: "second", run: sixSeconds(), at: NOON + 1 }),
    ]);
    expect(order).toEqual(["save first", "award first", "save second", "award second"]);
  });

  it("stamps a run with the moment it ended, even when it had to wait its turn", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(NOON);
      const first = completeRun({ kind: "practice", mode: "first", run: sixSeconds() });
      const second = completeRun({ kind: "practice", mode: "second", run: sixSeconds() });
      vi.setSystemTime(NOON + 60_000);
      expect((await first).row.at).toBe(NOON);
      expect((await second).row.at).toBe(NOON);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("madeOfListedWords", () => {
  const LIST = ["ask", "dad", "quiet", "sad"];

  it("is true when every word of the run is in a word list, whatever its capitals", () => {
    expect(madeOfListedWords(run("sad dad ask", "sad dad ask").stats, [LIST])).toBe(true);
    expect(madeOfListedWords(run("Quiet dad", "Quiet dad").stats, [LIST])).toBe(true);
  });

  it("is false as soon as one word is made up, or has a mark or a number stuck to it", () => {
    expect(madeOfListedWords(run("sad jfj dad", "sad jfj dad").stats, [LIST])).toBe(false);
    expect(madeOfListedWords(run("sad; dad", "sad; dad").stats, [LIST])).toBe(false);
    expect(madeOfListedWords(run("sad5 dad", "sad5 dad").stats, [LIST])).toBe(false);
  });

  it("looks in every list it is given", () => {
    expect(madeOfListedWords(run("ask dad", "ask dad").stats, [["ask"], ["dad"]])).toBe(true);
    expect(madeOfListedWords(run("ask dad", "ask dad").stats, [["ask"], []])).toBe(false);
  });

  it("judges a word however it was typed", () => {
    // "dad" typed "dxd" is still the word "dad".
    expect(madeOfListedWords(run("sad dad", "sad dxd").stats, [LIST])).toBe(true);
  });
});

describe("isWrittenWord", () => {
  it("is true for a word as it stands in a sentence", () => {
    for (const word of ["cat", "Dad", "a", "A", "I", "isn't", "Sam's", "self-made", "father-in-law", "o'clock", "dogs'"]) {
      expect(isWrittenWord(word), word).toBe(true);
    }
  });

  it("keeps the marks a sentence puts around a word", () => {
    for (const word of ["day.", "tidy,", "ask;", "Date:", "Stop!", "Who?", '"stop"', '"quote".', "'yes'"]) {
      expect(isWrittenWord(word), word).toBe(true);
    }
  });

  it("is false for a letter on its own, apart from the words a and I", () => {
    for (const word of ["f", "j", "F", "x", '"H"', "J,", "L.", ";", "i"]) {
      expect(isWrittenWord(word), word).toBe(false);
    }
  });

  it("is false for numbers, marks on their own and anything joined by a symbol", () => {
    for (const word of ["7", "477", "10:15", "14:45.", "555-0142", "3-2", "-", "&", "rise/large", "kim@work", "user_name", "x=5", "(why)", "<p>", "$40", "50%", "win32", ""]) {
      expect(isWrittenWord(word), word).toBe(false);
    }
  });
});

describe("inWordLists", () => {
  it("makes a test that is true for the words of the lists, whatever their capitals", () => {
    const listed = inWordLists([["ask", "dad"], ["quiet"]]);
    expect(["ask", "dad", "Dad", "Quiet"].map(listed)).toEqual([true, true, true, true]);
  });

  it("is false for a made-up group, and for a word with a mark or a number stuck to it", () => {
    const listed = inWordLists([["ask", "dad"]]);
    expect(["jfj", "fjdk", "dad;", "ask5", "f", ""].map(listed)).toEqual([false, false, false, false, false, false]);
  });

  it("counts the real words of a drill that mixes them with made-up groups", async () => {
    await wipeData();
    // "dad" typed "dxd" and "jfj" typed "jfk": the drill was filled up with a key group.
    const drill = run("sad dad jfj ask", "sad dxd jfk ask");
    expect(madeOfListedWords(drill.stats, [["ask", "dad", "sad"]])).toBe(false);
    await completeRun({ kind: "practice", mode: "today-weak", run: drill, at: NOON, missedWords: inWordLists([["ask", "dad", "sad"]]) });
    expect(await getMissedWords()).toEqual([{ word: "dad", count: 1, lastAt: NOON }]);
  });
});
