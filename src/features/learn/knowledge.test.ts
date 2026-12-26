import { describe, expect, it } from "vitest";
import { newKnowledge, type KeyKnowledge } from "@/engine/mastery";
import { DAY_MS } from "@/engine/review";
import { applyKnowledgeEvents, groupByKey, resolveHint, type KnowledgeEvent } from "./knowledge";

const NOW = Date.UTC(2026, 11, 26, 12);
const DAY = "2026-12-26";

describe("applyKnowledgeEvents", () => {
  it("applies presses in order, so eight right presses in a row raise the hint level", () => {
    const events: KnowledgeEvent[] = Array.from({ length: 8 }, () => ({ kind: "press", key: "e", correct: true, hinted: true }));
    const k = applyKnowledgeEvents(newKnowledge("e", NOW), events, NOW, DAY);
    expect(k.hint).toBe(1);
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
