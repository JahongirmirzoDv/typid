import { describe, expect, it } from "vitest";
import { UNIT_LIST } from "@/content/curriculum";
import { VIM_STAGES, VIM_UNITS } from "@/content/vim/units";
import { consistencyFromVariation } from "@/engine/math";
import { computeStats } from "@/engine/stats";
import { session, type } from "@/engine/testing";
import { GUIDES, getGuide, guideNeighbours } from "./index";
import { blockTexts, guideWordCount, plainText, readingMinutes, sectionId } from "./text";
import type { Guide } from "./types";

/** The fifteen topics, in reading order. */
const SLUGS = [
  "posture",
  "home-row",
  "how-to-practise",
  "shift-keys",
  "eyes-on-screen",
  "rhythm",
  "plateaus",
  "relearning",
  "numbers-and-symbols",
  "typing-code",
  "learn-vim",
  "scores",
  "layouts",
  "breaks",
  "shortcuts",
];

/** Pages a "Try it now" button may open, besides the units of the course. */
const PAGES = new Set(["/", "/learn/", "/recall/", "/recall/find/", "/practice/", "/settings/", "/chart/", "/stats/", "/vim/"]);

function allTexts(guide: Guide): string[] {
  const texts = [guide.title, guide.summary, guide.tryIt.label];
  for (const section of guide.sections) {
    texts.push(section.heading);
    for (const block of section.blocks) texts.push(...blockTexts(block));
  }
  return texts;
}

function body(guide: Guide): string {
  return allTexts(guide).map(plainText).join(" ");
}

describe("the guides", () => {
  it("are the fifteen topics, in order", () => {
    expect(GUIDES.map((g) => g.slug)).toEqual(SLUGS);
    expect(GUIDES).toHaveLength(15);
  });

  it("have unique slugs that are safe in a URL", () => {
    expect(new Set(GUIDES.map((g) => g.slug)).size).toBe(GUIDES.length);
    for (const guide of GUIDES) expect(guide.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("have unique titles", () => {
    expect(new Set(GUIDES.map((g) => g.title)).size).toBe(GUIDES.length);
  });

  it.each(GUIDES.map((g) => [g.slug, g] as const))("%s is 350 to 700 words long", (_slug, guide) => {
    const words = guideWordCount(guide);
    expect(words).toBeGreaterThanOrEqual(350);
    expect(words).toBeLessThanOrEqual(700);
  });

  it.each(GUIDES.map((g) => [g.slug, g] as const))("%s states the reading time its length gives", (_slug, guide) => {
    expect(guide.minutes).toBe(readingMinutes(guideWordCount(guide)));
  });

  it.each(GUIDES.map((g) => [g.slug, g] as const))("%s has at least three sections, each with text", (_slug, guide) => {
    expect(guide.sections.length).toBeGreaterThanOrEqual(3);
    for (const section of guide.sections) {
      expect(section.heading.trim()).not.toBe("");
      expect(section.blocks.length).toBeGreaterThan(0);
      for (const block of section.blocks) {
        const texts = blockTexts(block);
        expect(texts.length).toBeGreaterThan(0);
        for (const text of texts) expect(text.trim()).not.toBe("");
      }
    }
  });

  it.each(GUIDES.map((g) => [g.slug, g] as const))("%s has a different link target for each section", (_slug, guide) => {
    const ids = guide.sections.map((s) => sectionId(s.heading));
    for (const id of ids) expect(id).not.toBe("");
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("keep key marks out of headings, titles and summaries, which are shown as plain text", () => {
    for (const guide of GUIDES) {
      for (const text of [guide.title, guide.summary, guide.tryIt.label, ...guide.sections.map((s) => s.heading)]) {
        expect(text, guide.slug).not.toContain("`");
      }
    }
  });

  it("have a summary short enough for a page description", () => {
    for (const guide of GUIDES) {
      expect(guide.summary.length).toBeGreaterThanOrEqual(50);
      expect(guide.summary.length).toBeLessThanOrEqual(160);
    }
  });

  it("send 'Try it now' to a page that exists", () => {
    const units = new Set(UNIT_LIST.map((u) => `/learn/${u.id}/`));
    for (const guide of GUIDES) {
      const { href, label } = guide.tryIt;
      expect(label.trim()).not.toBe("");
      expect(PAGES.has(href) || units.has(href), `${guide.slug}: ${href}`).toBe(true);
    }
  });

  it("close every key mark they open, and keep the text tidy", () => {
    for (const guide of GUIDES) {
      for (const text of allTexts(guide)) {
        const marks = text.split("`").length - 1;
        expect(marks % 2, `${guide.slug}: ${text}`).toBe(0);
        expect(text, guide.slug).not.toMatch(/ {2}|^\s|\s$/);
        // The voice is plain: no long dashes, no emoji.
        expect(text, guide.slug).not.toMatch(/[\u2013\u2014]|\p{Extended_Pictographic}/u);
      }
    }
  });
});

describe("getGuide", () => {
  it("finds a guide by slug", () => {
    expect(getGuide("plateaus")?.title).toBe(GUIDES[6].title);
  });

  it("returns undefined for a slug that is not a guide", () => {
    expect(getGuide("no-such-guide")).toBeUndefined();
  });
});

describe("guideNeighbours", () => {
  it("has no previous guide at the start and no next guide at the end", () => {
    expect(guideNeighbours(SLUGS[0])).toEqual({ previous: null, next: GUIDES[1] });
    expect(guideNeighbours(SLUGS[14])).toEqual({ previous: GUIDES[13], next: null });
  });

  it("gives the guides either side of one in the middle", () => {
    expect(guideNeighbours("rhythm")).toEqual({ previous: GUIDES[4], next: GUIDES[6] });
  });

  it("gives nothing for a slug that is not a guide", () => {
    expect(guideNeighbours("no-such-guide")).toEqual({ previous: null, next: null });
  });
});

describe("what the guides say", () => {
  it("the scores guide's worked example agrees with the engine", () => {
    // The test in the guide, typed for real: 30 seconds, 26 words finished.
    // 24 are correct: 20 of four letters, 2 of five and 2 of eight = 106 letters + 24 spaces = 130 characters.
    // 2 keep one wrong letter each ("wrote" for "write", "horse" for "house"): 10 letters + 2 spaces = 12 more.
    // 4 other wrong keys are fixed with Backspace ("<") on the way.
    const target =
      "that with have this from they will what when make " +
      "that with have this from they will what when make " +
      "there about together children write house never";
    const typed =
      "thr<at with have this from they will what when make " +
      "that wk<ith have this from they will whay<t when make " +
      "there about together chj<ildren wrote horse ";
    const run = session(target, { end: { kind: "time", seconds: 30 } });
    // 146 presses and 4 deletions, one every 200 ms: the last lands at 29.8 s.
    type(run, typed, 0, 200);
    run.tick(30_000);
    const stats = computeStats(run.record());

    expect(stats.durationMs).toBe(30_000);
    expect(stats.wpm).toBe(52); // 130 / 5 / 0.5
    expect(stats.raw).toBe(56.8); // 142 / 5 / 0.5
    // Wrong presses: 2 letters left in, the 2 spaces after those words, 4 fixed = 8 of 146.
    expect(stats.keystrokes).toEqual({ correct: 138, incorrect: 8 });
    expect(stats.accuracy).toBe(94.52); // 138 / 146 = 0.94520...

    // Speed that varies by a fifth of its average: 100 * (1 - tanh(0.2 + 0.2^3/3 + 0.2^5/5)) = 80.0
    expect(Math.round(consistencyFromVariation(12 / 60))).toBe(80);

    const text = body(getGuide("scores")!);
    for (const number of ["30-second", "26 words", "130", "142", "= 52", "56.8", "138", "146", "94.52%", "about 80"]) {
      expect(text).toContain(number);
    }
  });

  it("the research is named where it is used", () => {
    expect(body(getGuide("rhythm")!)).toMatch(/Aalto University/);
    expect(body(getGuide("rhythm")!)).toMatch(/136 million/);
    expect(body(getGuide("how-to-practise")!)).toMatch(/Baddeley and Longman/);
    expect(body(getGuide("how-to-practise")!)).toMatch(/1978/);
  });

  it("the strain guide sends pain to a medical professional", () => {
    expect(body(getGuide("breaks")!)).toMatch(/doctor|medical professional/);
  });

  it("the layouts guide covers every layout Typid offers and says QWERTY is fine", () => {
    const text = body(getGuide("layouts")!);
    for (const name of ["QWERTY", "Dvorak", "Colemak", "Colemak-DH", "Workman"]) expect(text).toContain(name);
  });

  it("the plateau guide covers the four speeds", () => {
    const headings = getGuide("plateaus")!.sections.map((s) => s.heading).join(" ");
    for (const speed of ["40", "60", "80", "100"]) expect(headings).toContain(speed);
  });
});

describe("the guide about Vim", () => {
  const text = JSON.stringify(GUIDES.find((g) => g.slug === "learn-vim"));
  const minutes = (upTo: number) => VIM_UNITS.filter((u) => VIM_STAGES.findIndex((s) => s.id === u.stage) < upTo).reduce((sum, u) => sum + u.minutes, 0);

  it("says how long the course is, and where one can stop", () => {
    // 62 minutes and the 11 of vim-lines are 73 for the first stage, and 846 in all.
    expect(minutes(1)).toBe(73);
    expect(text).toContain("After stage 1, about 75 minutes");
    // 73 + 72 + 41 + 78 + 46 + 79 = 389, which is 6.5 hours.
    expect(Math.round(minutes(6) / 30) / 2).toBe(6.5);
    expect(text).toContain("After stage 6, about six and a half hours");
    expect(Math.round(minutes(VIM_STAGES.length) / 60)).toBe(14);
    expect(text).toContain(`${VIM_UNITS.length} units, about 14 hours`);
  });
});
