import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { newKnowledge, type KeyKnowledge } from "@/engine/mastery";
import { DAY_MS } from "@/engine/review";
import { db, getKnowledge, updateKnowledge, wipeData } from "@/store/db";
import {
  KnowledgeRecorder,
  applyKnowledgeEvents,
  dueKeys,
  groupByKey,
  introduceKeys,
  resolveHint,
  taughtAt,
  type KnowledgeEvent,
} from "./knowledge";

const NOW = Date.UTC(2026, 11, 26, 12);
const DAY = "2026-12-26";

describe("applyKnowledgeEvents", () => {
  it("applies presses in order, so eight right presses in a row raise the hint level", () => {
    const events: KnowledgeEvent[] = Array.from({ length: 8 }, () => ({ kind: "press", key: "e", correct: true, hinted: true }));
    const k = applyKnowledgeEvents(newKnowledge("e", NOW), events, NOW, DAY);
    expect(k.hint).toBe(1);
  });

  it("leaves the hint level alone for presses in a step that sets its own hints", () => {
    // Eight right presses with the key lit the whole time ("Reach for E"): the level was never in use.
    const lit: KnowledgeEvent[] = Array.from({ length: 8 }, () => ({ kind: "press", key: "e", correct: true, hinted: true, fade: false }));
    const k = applyKnowledgeEvents(newKnowledge("e", NOW), lit, NOW, DAY);
    expect(k.hint).toBe(0);
    expect(k.hintRight).toBe(0);

    // Two misses with the keyboard hidden by the step do not bring hints back either.
    const start = { ...newKnowledge("e", NOW), hint: 2 as const };
    const missed: KnowledgeEvent[] = Array.from({ length: 2 }, () => ({ kind: "press", key: "e", correct: false, hinted: false, fade: false }));
    expect(applyKnowledgeEvents(start, missed, NOW, DAY).hint).toBe(2);
  });

  it("still counts those presses towards Fluency when the keyboard was hidden", () => {
    const hidden: KnowledgeEvent[] = Array.from({ length: 8 }, () => ({ kind: "press", key: "e", correct: true, hinted: false, fade: false }));
    const k = applyKnowledgeEvents(newKnowledge("e", NOW), hidden, NOW, DAY);
    expect(k.fluency.recent).toHaveLength(8);
    expect(k.hint).toBe(0);
  });

  it("moves the hint level for presses that say `fade: true`, as for those that say nothing", () => {
    const auto: KnowledgeEvent[] = Array.from({ length: 8 }, () => ({ kind: "press", key: "e", correct: true, hinted: true, fade: true }));
    expect(applyKnowledgeEvents(newKnowledge("e", NOW), auto, NOW, DAY).hint).toBe(1);
  });

  it("records a correct quick placement towards the Place light", () => {
    const k = applyKnowledgeEvents(newKnowledge("e", NOW), [{ kind: "place", key: "e", correct: true, ms: 1200 }], NOW, DAY);
    expect(k.place.streak).toBe(1);
    expect(k.place.lit).toBe(false);
  });

  it("records a finger answer towards the Finger light", () => {
    const k = applyKnowledgeEvents(newKnowledge("e", NOW), [{ kind: "finger", key: "e", correct: true }], NOW, DAY);
    expect(k.finger.streak).toBe(1);
  });

  it("schedules the next review a day later after a correct review", () => {
    const k = applyKnowledgeEvents(newKnowledge("e", NOW), [{ kind: "review", key: "e", correct: true }], NOW, DAY);
    expect(k.review.due).toBe(NOW + DAY_MS);
  });

  it("makes a missed review due again at once", () => {
    const start = applyKnowledgeEvents(newKnowledge("e", NOW), [{ kind: "review", key: "e", correct: true }], NOW, DAY);
    const k = applyKnowledgeEvents(start, [{ kind: "review", key: "e", correct: false }], NOW + 5, DAY);
    expect(k.review.due).toBe(NOW + 5);
    expect(k.review.box).toBe(0);
  });

  it("leaves the input untouched", () => {
    const before = newKnowledge("e", NOW);
    const copy = structuredClone(before);
    applyKnowledgeEvents(before, [{ kind: "finger", key: "e", correct: true }], NOW, DAY);
    expect(before).toEqual(copy);
  });
});

describe("taughtAt: a key's first review once its unit is finished", () => {
  const MET = NOW - 3 * DAY_MS;

  it("is a day after the unit, for a key first met while doing it", () => {
    const k = taughtAt(newKnowledge("J", NOW - 60_000), NOW);
    expect(k.review).toEqual({ box: 0, due: NOW + DAY_MS, last: null });
  });

  it("is a day after the unit, however long ago the key was first met", () => {
    // Typed ahead of the course three days ago: its first review fell due two days ago.
    const met = newKnowledge("J", MET);
    expect(met.review.due).toBe(MET + DAY_MS);
    const k = taughtAt(met, NOW);
    expect(k.review).toEqual({ box: 0, due: NOW + DAY_MS, last: null });
    expect(dueKeys([k], NOW)).toEqual([]);
    expect(dueKeys([k], NOW + DAY_MS)).toEqual([k]);
  });

  it("leaves a key missed in the unit due now", () => {
    const missed = applyKnowledgeEvents(newKnowledge("j", MET), [{ kind: "review", key: "j", correct: false }], NOW, DAY);
    const k = taughtAt(missed, NOW);
    expect(k).toBe(missed);
    expect(k.review).toEqual({ box: 0, due: NOW, last: NOW });
    expect(dueKeys([k], NOW)).toEqual([k]);
  });

  it("leaves a key that has passed a review on its own schedule", () => {
    // Passed the key check a minute ago: box 1, due tomorrow. Finishing the unit changes nothing.
    const passed = applyKnowledgeEvents(newKnowledge("j", MET), [{ kind: "review", key: "j", correct: true }], NOW - 60_000, DAY);
    expect(taughtAt(passed, NOW)).toBe(passed);
    // Reviewed a week ago and due in a week: doing the unit again does not pull it forward or push it back.
    const later: KeyKnowledge = { ...newKnowledge("j", MET), review: { box: 4, due: NOW + 7 * DAY_MS, last: NOW - 7 * DAY_MS } };
    expect(taughtAt(later, NOW)).toBe(later);
  });

  it("keeps everything else the key has earned and does not change its input", () => {
    const before = applyKnowledgeEvents(newKnowledge("J", MET), [{ kind: "press", key: "J", correct: true, hinted: false }], MET, DAY);
    const copy = structuredClone(before);
    const k = taughtAt(before, NOW);
    expect(before).toEqual(copy);
    expect({ ...k, review: before.review }).toEqual(before);
  });
});

describe("introduceKeys", () => {
  const MET = NOW - 3 * DAY_MS;
  const stored = async (key: string) => (await getKnowledge("qwerty")).find((k) => k.key === key);

  beforeEach(async () => {
    await wipeData();
  });

  it("makes a new key first due tomorrow, not today", async () => {
    await introduceKeys("qwerty", ["J", "K"], NOW);
    const list = await getKnowledge("qwerty");
    expect(list.map((k) => k.key).sort()).toEqual(["J", "K"]);
    expect((await stored("J"))?.review).toEqual({ box: 0, due: NOW + DAY_MS, last: null });
    expect(dueKeys(list, NOW)).toEqual([]);
    // 23 hours 59 minutes later it still waits; a day later both are due.
    expect(dueKeys(list, NOW + DAY_MS - 60_000)).toEqual([]);
    expect(dueKeys(list, NOW + DAY_MS).map((k) => k.key).sort()).toEqual(["J", "K"]);
  });

  it("starts the day's wait when the unit is finished, for a key met days before", async () => {
    await updateKnowledge("qwerty", "J", MET, (k) => k);
    expect((await stored("J"))?.review.due).toBe(MET + DAY_MS);
    await introduceKeys("qwerty", ["J"], NOW);
    expect((await stored("J"))?.review).toEqual({ box: 0, due: NOW + DAY_MS, last: null });
    expect((await stored("J"))?.introduced).toBe(MET);
  });

  it("leaves a key missed in the unit's key check due now", async () => {
    const recorder = new KnowledgeRecorder("qwerty");
    recorder.add({ kind: "review", key: "j", correct: false });
    recorder.add({ kind: "review", key: "f", correct: true });
    await recorder.flush(NOW);
    await introduceKeys("qwerty", ["f", "j"], NOW);

    expect((await stored("j"))?.review).toEqual({ box: 0, due: NOW, last: NOW });
    expect((await stored("f"))?.review).toEqual({ box: 1, due: NOW + DAY_MS, last: NOW });
    expect(dueKeys(await getKnowledge("qwerty"), NOW).map((k) => k.key)).toEqual(["j"]);
  });

  it("saves nothing for Space or Enter", async () => {
    await introduceKeys("qwerty", [" ", "\n", "J"], NOW);
    expect((await getKnowledge("qwerty")).map((k) => k.key)).toEqual(["J"]);
  });

  describe("when the unit was learned before and is finished again", () => {
    // Learned yesterday at 09:00. Today at 08:30 the unit is played again, for more stars.
    const LEARNED = NOW - 27 * 3_600_000;
    const AGAIN = LEARNED + 23.5 * 3_600_000;
    const row = async (key: string) => (await db().knowledge.get(["qwerty", key]))!;

    it("does not push back the first review of a key that has had no answer yet", async () => {
      // A Shift unit has no key check, so its capitals are never answered inside the unit.
      await introduceKeys("qwerty", ["J", "K"], LEARNED);
      await introduceKeys("qwerty", ["J", "K"], AGAIN, { again: true });

      // Still first due a day after the unit was learned: 09:00 today, not 08:30 tomorrow.
      expect((await stored("J"))?.review).toEqual({ box: 0, due: LEARNED + DAY_MS, last: null });
      expect((await stored("K"))?.review).toEqual({ box: 0, due: LEARNED + DAY_MS, last: null });
      // By the end of today both are in the session's reviews.
      expect(dueKeys(await getKnowledge("qwerty"), LEARNED + DAY_MS).map((k) => k.key).sort()).toEqual(["J", "K"]);
    });

    it("leaves a key that is already due as it is, down to the stored record", async () => {
      await introduceKeys("qwerty", ["J"], LEARNED);
      const before = await row("J");
      // Two days on, the review is a day overdue.
      await introduceKeys("qwerty", ["J"], LEARNED + 2 * DAY_MS, { again: true });
      expect(await row("J")).toEqual(before);
      expect(dueKeys(await getKnowledge("qwerty"), LEARNED + 2 * DAY_MS).map((k) => k.key)).toEqual(["J"]);
    });

    it("still creates the record of a key that has none, first due a day later", async () => {
      await introduceKeys("qwerty", ["J"], LEARNED);
      await introduceKeys("qwerty", ["J", "K"], AGAIN, { again: true });
      expect((await stored("K"))?.review).toEqual({ box: 0, due: AGAIN + DAY_MS, last: null });
      expect((await stored("K"))?.introduced).toBe(AGAIN);
      expect((await stored("J"))?.review.due).toBe(LEARNED + DAY_MS);
    });

    it("starts the wait as before when the unit is learned for the first time", async () => {
      // Met in a unit opened ahead of the course; the unit itself is learned only now.
      await updateKnowledge("qwerty", "J", MET, (k) => k);
      await introduceKeys("qwerty", ["J"], NOW, { again: false });
      expect((await stored("J"))?.review).toEqual({ box: 0, due: NOW + DAY_MS, last: null });
    });
  });
});

describe("groupByKey", () => {
  it("groups events per key, keeping their order and skipping whitespace", () => {
    const events: KnowledgeEvent[] = [
      { kind: "press", key: "e", correct: true, hinted: false },
      { kind: "press", key: " ", correct: true, hinted: false },
      { kind: "press", key: "i", correct: false, hinted: false },
      { kind: "press", key: "e", correct: false, hinted: false },
    ];
    const g = groupByKey(events);
    expect([...g.keys()]).toEqual(["e", "i"]);
    expect(g.get("e")!.map((e) => e.correct)).toEqual([true, false]);
  });
});

describe("resolveHint", () => {
  const known = (key: string, hint: 0 | 1 | 2 | 3): KeyKnowledge => ({ ...newKnowledge(key, NOW), hint });

  it("passes fixed modes straight through", () => {
    expect(resolveHint("full", {}, ["e"])).toBe("full");
    expect(resolveHint("hidden", {}, ["e"])).toBe("hidden");
  });

  it("gives full hints for a key the learner has never seen", () => {
    expect(resolveHint("auto", {}, ["e"])).toBe("full");
  });

  it("uses the least-known key when several are in play", () => {
    const byKey = { e: known("e", 3), i: known("i", 1) };
    expect(resolveHint("auto", byKey, ["e", "i"])).toBe("finger");
  });

  it("maps hint levels 0 to 3 onto full, finger, blank and hidden", () => {
    expect(resolveHint("auto", { e: known("e", 0) }, ["e"])).toBe("full");
    expect(resolveHint("auto", { e: known("e", 1) }, ["e"])).toBe("finger");
    expect(resolveHint("auto", { e: known("e", 2) }, ["e"])).toBe("blank");
    expect(resolveHint("auto", { e: known("e", 3) }, ["e"])).toBe("hidden");
  });
});

describe("shareKeyLights", () => {
  const lit = { streak: 3, lastDay: DAY, lit: true };
  const half = { streak: 1, lastDay: DAY, lit: false };

  it("gives a capital its lower-case letter's Place and Finger lights", async () => {
    const { shareKeyLights } = await import("./knowledge");
    const { getLayout } = await import("@/content/layouts");
    const e: KeyKnowledge = { ...newKnowledge("e", NOW), place: lit, finger: lit };
    const E: KeyKnowledge = newKnowledge("E", NOW);
    const out = shareKeyLights(getLayout("qwerty"), [e, E]);
    const cap = out.find((k) => k.key === "E")!;
    expect(cap.place.lit).toBe(true);
    expect(cap.finger.lit).toBe(true);
  });

  it("works both ways, so a symbol learned before its digit lights the digit's key too", async () => {
    const { shareKeyLights } = await import("./knowledge");
    const { getLayout } = await import("@/content/layouts");
    const bang: KeyKnowledge = { ...newKnowledge("!", NOW), place: lit, finger: half };
    const one: KeyKnowledge = newKnowledge("1", NOW);
    const out = shareKeyLights(getLayout("qwerty"), [one, bang]);
    const digit = out.find((k) => k.key === "1")!;
    expect(digit.place.lit).toBe(true);
    expect(digit.finger).toEqual(half);
  });

  it("never shares Fluency: each character has to be typed well itself", async () => {
    const { shareKeyLights } = await import("./knowledge");
    const { getLayout } = await import("@/content/layouts");
    const e: KeyKnowledge = { ...newKnowledge("e", NOW), fluency: { recent: [true], days: [DAY, DAY], lit: true } };
    const E: KeyKnowledge = newKnowledge("E", NOW);
    const out = shareKeyLights(getLayout("qwerty"), [e, E]);
    expect(out.find((k) => k.key === "E")!.fluency.lit).toBe(false);
  });

  it("leaves keys on other physical keys untouched and does not change its input", async () => {
    const { shareKeyLights } = await import("./knowledge");
    const { getLayout } = await import("@/content/layouts");
    const e: KeyKnowledge = { ...newKnowledge("e", NOW), place: lit };
    const i: KeyKnowledge = newKnowledge("i", NOW);
    const input = [e, i];
    const copy = structuredClone(input);
    const out = shareKeyLights(getLayout("qwerty"), input);
    expect(out.find((k) => k.key === "i")!.place.lit).toBe(false);
    expect(input).toEqual(copy);
  });
});
