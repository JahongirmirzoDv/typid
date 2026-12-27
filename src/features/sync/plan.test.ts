import { describe, expect, it } from "vitest";
import { waitForNext, type Situation } from "./plan";

const [SECOND, MINUTE] = [1000, 60_000];
const now = 1_000_000_000;
const calm: Situation = { cameAt: null, dirty: false, typing: false, hidden: false, changedAt: null, firstChangeAt: null, syncedAt: now, triedAt: now, failures: 0, problem: null };
const wait = (over: Partial<Situation>) => waitForNext({ ...calm, ...over }, now);

describe("when the next round is due", () => {
  it("looks for news every ten minutes while the page is in view, and not while it is hidden", () => {
    expect(wait({})).toBe(10 * MINUTE);
    expect(wait({ syncedAt: now - 4 * MINUTE })).toBe(6 * MINUTE);
    expect(wait({ syncedAt: now - 60 * MINUTE })).toBe(0);
    expect(wait({ hidden: true })).toBeNull();
  });

  it("looks within a minute of the last time when the page was just opened or came back into view", () => {
    expect(wait({ cameAt: now, syncedAt: now - 5 * MINUTE })).toBe(0);
    expect(wait({ cameAt: now, syncedAt: now - 20 * SECOND })).toBe(40 * SECOND);
    // It has looked since then: back to every ten minutes.
    expect(wait({ cameAt: now - 2 * MINUTE, syncedAt: now - MINUTE })).toBe(9 * MINUTE);
    expect(wait({ cameAt: now, syncedAt: now - 5 * MINUTE, hidden: true })).toBeNull();
  });

  it("sends what is new twenty seconds after the last change, and two minutes after the first at the latest", () => {
    expect(wait({ dirty: true, changedAt: now, firstChangeAt: now })).toBe(20 * SECOND);
    expect(wait({ dirty: true, changedAt: now - 5 * SECOND, firstChangeAt: now - 30 * SECOND })).toBe(15 * SECOND);
    expect(wait({ dirty: true, changedAt: now, firstChangeAt: now - 110 * SECOND })).toBe(10 * SECOND);
    // Left over from an earlier visit.
    expect(wait({ dirty: true })).toBe(0);
  });

  it("sends at once when the learner leaves the page", () => {
    expect(wait({ dirty: true, hidden: true, changedAt: now, firstChangeAt: now })).toBe(0);
  });

  it("never gets in the way of typing", () => {
    expect(wait({ dirty: true, typing: true, changedAt: now - 60 * MINUTE, firstChangeAt: now - 60 * MINUTE })).toBeNull();
    expect(wait({ typing: true, syncedAt: null })).toBeNull();
  });

  it("starts right away on a device that has never finished a round", () => {
    expect(wait({ syncedAt: null, triedAt: null, dirty: true })).toBe(0);
  });

  it("waits longer after each failure, up to an hour", () => {
    const failed = (failures: number) => wait({ failures, problem: "offline", dirty: true, syncedAt: null });
    expect([1, 2, 3, 4, 9].map(failed)).toEqual([1, 5, 15, 60, 60].map((m) => m * MINUTE));
    expect(wait({ failures: 1, problem: "offline", dirty: true, triedAt: now - 2 * MINUTE })).toBe(0);
  });

  it("waits ten minutes after too many requests", () => {
    expect(wait({ failures: 1, problem: "often", dirty: true })).toBe(10 * MINUTE);
    expect(wait({ failures: 7, problem: "often", dirty: true })).toBe(10 * MINUTE);
  });

  it("waits an hour when trying again soon cannot help", () => {
    for (const problem of ["full", "size", "newer", "damaged", "unavailable"] as const) expect(wait({ failures: 1, problem, dirty: true })).toBe(60 * MINUTE);
  });
});
