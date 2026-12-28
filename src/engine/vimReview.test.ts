import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SkillLevel } from "@/content/vim/types";
import { DAY_MS, dayKey } from "./review";
import { REVIEWS_A_DAY, planVimReviews } from "./vimReview";
import { newVimKnowledge, type VimKnowledge } from "./vimSkill";

// The learner's calendar is the one of the device. These tests bring their own.
beforeEach(() => void vi.stubEnv("TZ", "UTC"));
afterEach(() => void vi.unstubAllEnvs());

const NOON = Date.UTC(2026, 11, 28, 12);
const HOUR = 3_600_000;

/** A note met long ago and practised yesterday, due `days` before noon. */
function note(id: string, days: number, over: Partial<VimKnowledge> = {}): VimKnowledge {
  const k = newVimKnowledge(id, NOON - 40 * DAY_MS);
  return { ...k, do: { streak: 1, lastDay: "2026-12-27", lit: false }, review: { box: 1, due: NOON - days * DAY_MS, last: NOON - 5 * DAY_MS }, ...over };
}

const LEVELS: Record<string, SkillLevel> = { e: "essential", c: "common", x: "expert" };
/** "e1" is essential, "c1" common, "x1" expert, "?1" is no longer taught. */
const plan = (notes: readonly VimKnowledge[], now = NOON) => planVimReviews(notes, { now, dayOf: (at) => dayKey(at), levelOf: (id) => LEVELS[id[0]] });

describe("planVimReviews", () => {
  it("takes what is due and nothing else", () => {
    expect(plan([])).toEqual({ skills: [], welcomeBack: false });
    expect(plan([note("e1", 2), note("e2", -1), note("e3", 0)])).toEqual({ skills: ["e1", "e3"], welcomeBack: false });
  });

  it("goes by the learner's day: what falls due this evening is asked this morning", () => {
    // Met at 20:00 yesterday, so due at 20:00 today. It is noon.
    const evening = note("e1", 0, { introduced: NOON - 16 * HOUR, review: { box: 0, due: NOON + 8 * HOUR, last: null } });
    expect(plan([evening]).skills).toEqual(["e1"]);
    // At 23:00 the evening before, three hours after it was met, it is not asked.
    expect(plan([evening], NOON - 13 * HOUR).skills).toEqual([]);
    // One that is a day late comes before it.
    expect(plan([evening, note("x1", 1)]).skills).toEqual(["x1", "e1"]);
  });

  it("asks on the next day, not earlier and not later, when the clock changes in the night", () => {
    vi.stubEnv("TZ", "Europe/Berlin");
    const at = (month: number, date: number, hours: number, minutes = 0) => new Date(2026, month - 1, date, hours, minutes).getTime();
    const asked = (met: number, now: number) =>
      planVimReviews([newVimKnowledge("e1", met)], { now, dayOf: (t) => dayKey(t, -new Date(t).getTimezoneOffset()), levelOf: () => "essential" }).skills;
    // Summer time begins on 29 March, and that day has 23 hours.
    const saturday = at(3, 28, 23, 30);
    expect(asked(saturday, at(3, 28, 23, 50))).toEqual([]);
    expect(asked(saturday, at(3, 29, 9))).toEqual(["e1"]);
    // It ends on 25 October, and that day has 25.
    const sunday = at(10, 25, 0, 30);
    expect(asked(sunday, at(10, 25, 12))).toEqual([]);
    expect(asked(sunday, at(10, 26, 0, 10))).toEqual(["e1"]);
  });

  it("starts with the most overdue", () => {
    expect(plan([note("e1", 1), note("e2", 9), note("e3", 4)]).skills).toEqual(["e2", "e3", "e1"]);
  });

  it("puts essential before common before expert among those as many days overdue", () => {
    // Overdue by 3 days and some hours: all "three days", whatever the hour.
    const notes = [note("x1", 3.4), note("c1", 3.2), note("e1", 3), note("x2", 5)];
    expect(plan(notes).skills).toEqual(["x2", "e1", "c1", "x1"]);
  });

  it("asks for ten at most", () => {
    expect(REVIEWS_A_DAY).toBe(10);
    const many = Array.from({ length: 25 }, (_, i) => note(`e${i}`, i));
    // The most overdue is e24.
    expect(plan(many).skills).toEqual(["e24", "e23", "e22", "e21", "e20", "e19", "e18", "e17", "e16", "e15"]);
  });

  it("counts what was reviewed earlier today", () => {
    const done = Array.from({ length: 4 }, (_, i) => note(`c${i}`, -2, { review: { box: 2, due: NOON + 2 * DAY_MS, last: NOON - HOUR } }));
    const waiting = Array.from({ length: 12 }, (_, i) => note(`e${i}`, 1));
    // 10 - 4 = 6 are left.
    expect(plan([...done, ...waiting]).skills).toHaveLength(6);
    // Tomorrow it is ten again: the four of today are not due before the day after.
    expect(plan([...done, ...waiting], NOON + DAY_MS).skills).toHaveLength(10);
  });

  it("does not count one that was missed today and is still waiting", () => {
    const missed = note("x1", 0, { review: { box: 0, due: NOON - HOUR, last: NOON - HOUR } });
    const waiting = Array.from({ length: 12 }, (_, i) => note(`e${i}`, 1));
    expect(plan([missed, ...waiting]).skills).toHaveLength(10);
    expect(plan([missed]).skills).toEqual(["x1"]);
  });

  it("leaves out commands the course no longer teaches", () => {
    expect(plan([note("?1", 5), note("e1", 1)]).skills).toEqual(["e1"]);
  });

  it("gives the same list whatever the order of the notes", () => {
    const notes = [note("e2", 1), note("e1", 1), note("c1", 1), note("e3", 2)];
    expect(plan([...notes].reverse())).toEqual(plan(notes));
    expect(plan(notes).skills).toEqual(["e3", "e1", "e2", "c1"]);
  });
});

describe("after a week away", () => {
  /** Last practised `days` calendar days ago. */
  const quiet = (id: string, away: number, due: number) =>
    note(id, due, { do: { streak: 1, lastDay: dayKey(NOON - away * DAY_MS), lit: false }, review: { box: 1, due: NOON - due * DAY_MS, last: NOON - away * DAY_MS } });

  it("says welcome back from the seventh day on", () => {
    expect(plan([quiet("e1", 6, 1)]).welcomeBack).toBe(false);
    expect(plan([quiet("e1", 7, 1)]).welcomeBack).toBe(true);
  });

  it("goes by the last thing done in any command, asked or used", () => {
    const old = quiet("e1", 20, 9);
    expect(plan([old, quiet("e2", 3, 1)]).welcomeBack).toBe(false);
    const answered = note("e2", -1, { do: { streak: 0, lastDay: null, lit: false }, know: { streak: 1, lastDay: "2026-12-25", lit: false }, review: { box: 0, due: NOON + DAY_MS, last: null } });
    expect(plan([old, answered]).welcomeBack).toBe(false);
    // Met yesterday, not asked yet.
    expect(plan([old, newVimKnowledge("e3", NOON - DAY_MS)]).welcomeBack).toBe(false);
  });

  it("warms up with ten: those that are due, then those that are due next", () => {
    const due = [quiet("e1", 8, 1), quiet("x1", 8, 6)];
    const later = Array.from({ length: 12 }, (_, i) => quiet(`c${String(i).padStart(2, "0")}`, 8, -1 - i));
    const { skills, welcomeBack } = plan([...later, ...due]);
    expect(welcomeBack).toBe(true);
    // Two are due. Eight more, the next one due first.
    expect(skills).toEqual(["x1", "e1", "c00", "c01", "c02", "c03", "c04", "c05", "c06", "c07"]);
  });

  it("is never said to somebody who has met no command", () => {
    expect(plan([]).welcomeBack).toBe(false);
    expect(plan([quiet("?1", 30, 5)])).toEqual({ skills: [], welcomeBack: false });
  });
});
