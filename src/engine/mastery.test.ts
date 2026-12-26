import { describe, expect, it } from "vitest";
import {
  FINGER_DAYS,
  FLUENCY_DAYS,
  FLUENCY_OFF_PERCENT,
  FLUENCY_ON_PERCENT,
  FLUENCY_WINDOW,
  HINT_DOWN_AFTER,
  HINT_UP_AFTER,
  PLACE_DAYS,
  PLACE_MAX_MS,
  dayKey,
  isLearned,
  isUnhinted,
  lights,
  newKnowledge,
  recordFinger,
  recordPlace,
  recordPress,
  summarize,
  type HintLevel,
  type KeyKnowledge,
} from "./mastery";

/** An arbitrary instant for `introduced`; no rule depends on its value. */
const T0 = 1_000_000;

// Six calendar days in a row (2 March 2026 is a Monday).
const MON = "2026-03-02";
const TUE = "2026-03-03";
const WED = "2026-03-04";
const THU = "2026-03-05";
const FRI = "2026-03-06";
const SAT = "2026-03-07";

const fresh = (): KeyKnowledge => newKnowledge("e", T0);
const at = (hint: HintLevel): KeyKnowledge => ({ ...fresh(), hint });

/** A placement that counts: correct and well under 3 seconds. */
const FAST = { correct: true, ms: 1200 };
const WRONG = { correct: false, ms: 1200 };

const RIGHT = { correct: true, hinted: false };
const MISS = { correct: false, hinted: false };

/** Records `n` identical presses on one day. */
function press(k: KeyKnowledge, n: number, correct: boolean, day: string, hinted = false): KeyKnowledge {
  for (let i = 0; i < n; i++) k = recordPress(k, { correct, hinted }, day);
  return k;
}

/** Place, Finger and Fluency all lit, earned through the record functions. */
function learned(key: string): KeyKnowledge {
  let k = newKnowledge(key, T0);
  for (const day of [MON, TUE, WED]) k = recordPlace(k, FAST, day);
  for (const day of [MON, TUE]) k = recordFinger(k, true, day);
  return press(press(k, 30, true, MON), 1, true, TUE);
}

/** Freezes every nested object, so a function that mutates its input throws. */
function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const inner of Object.values(value)) deepFreeze(inner);
  }
  return value;
}

describe("the numbers behind the rules", () => {
  it("match the product spec", () => {
    expect(PLACE_MAX_MS).toBe(3000);
    expect(PLACE_DAYS).toBe(3);
    expect(FINGER_DAYS).toBe(2);
    expect(FLUENCY_WINDOW).toBe(30);
    expect(FLUENCY_ON_PERCENT).toBe(95);
    expect(FLUENCY_OFF_PERCENT).toBe(90);
    expect(FLUENCY_DAYS).toBe(2);
    expect(HINT_UP_AFTER).toBe(8);
    expect(HINT_DOWN_AFTER).toBe(2);
  });
});

describe("dayKey", () => {
  it("is available here too, for the `day` arguments below", () => {
    expect(dayKey(0)).toBe("1970-01-01");
    // 20:00 UTC on 1 March is 03:00 on 2 March in UTC+7 (+420 minutes).
    expect(dayKey(Date.UTC(2026, 2, 1, 20, 0), 420)).toBe(MON);
  });
});

describe("newKnowledge", () => {
  it("starts with no lights, full hints, and a first review a day away", () => {
    expect(newKnowledge("e", T0)).toEqual({
      key: "e",
      introduced: T0,
      place: { streak: 0, lastDay: null, lit: false },
      finger: { streak: 0, lastDay: null, lit: false },
      fluency: { recent: [], days: [], lit: false },
      hint: 0,
      hintRight: 0,
      hintMisses: 0,
      // One day after T0: 1 000 000 + 86 400 000. A key met today is not reviewed today.
      review: { box: 0, due: 87_400_000, last: null },
    });
  });

  it("gives every key its own lists", () => {
    const a = newKnowledge("a", T0);
    const b = newKnowledge("b", T0);
    expect(a.fluency.recent).not.toBe(b.fluency.recent);
    expect(a.fluency.days).not.toBe(b.fluency.days);
  });
});

describe("recordPlace: the Place light", () => {
  it("counts a correct placement made in under 3000 ms", () => {
    const k = recordPlace(fresh(), { correct: true, ms: 2999 }, MON);
    expect(k.place).toEqual({ streak: 1, lastDay: MON, lit: false });
  });

  it("does not count a correct placement that took 3000 ms", () => {
    const k = recordPlace(fresh(), { correct: true, ms: 3000 }, MON);
    expect(k.place).toEqual({ streak: 0, lastDay: null, lit: false });
  });

  it("ignores a second and third count on the same day", () => {
    let k = recordPlace(fresh(), FAST, MON);
    k = recordPlace(k, FAST, MON);
    k = recordPlace(k, FAST, MON);
    // Three good placements, one calendar day: a streak of 1, not 3.
    expect(k.place).toEqual({ streak: 1, lastDay: MON, lit: false });
  });

  it("lights up on the third counted day in a row, not the second", () => {
    let k = recordPlace(fresh(), FAST, MON);
    k = recordPlace(k, FAST, TUE);
    expect(k.place).toEqual({ streak: 2, lastDay: TUE, lit: false });
    k = recordPlace(k, FAST, WED);
    expect(k.place).toEqual({ streak: 3, lastDay: WED, lit: true });
  });

  it("does not mind days off between the counted days", () => {
    // Monday, Wednesday, Saturday: three practice days running, none missed.
    let k = recordPlace(fresh(), FAST, MON);
    k = recordPlace(k, FAST, WED);
    k = recordPlace(k, FAST, SAT);
    expect(k.place).toEqual({ streak: 3, lastDay: SAT, lit: true });
  });

  it("stays lit while placements keep counting", () => {
    let k = fresh();
    for (const day of [MON, TUE, WED, THU]) k = recordPlace(k, FAST, day);
    expect(k.place).toEqual({ streak: 4, lastDay: THU, lit: true });
  });

  it("resets the streak and turns the light off on a wrong placement", () => {
    let k = fresh();
    for (const day of [MON, TUE, WED]) k = recordPlace(k, FAST, day);
    k = recordPlace(k, WRONG, THU);
    // `lastDay` still names the last day that counted.
    expect(k.place).toEqual({ streak: 0, lastDay: WED, lit: false });
  });

  it("keeps the streak and the light when the key is found, but slowly", () => {
    let k = fresh();
    for (const day of [MON, TUE, WED]) k = recordPlace(k, FAST, day);
    k = recordPlace(k, { correct: true, ms: 4000 }, THU);
    // Found is not forgotten: Thursday does not count, and nothing is taken away.
    expect(k.place).toEqual({ streak: 3, lastDay: WED, lit: true });
  });

  it("does not let a slow find break a streak that is still being built", () => {
    let k = recordPlace(fresh(), FAST, MON); // 1
    k = recordPlace(k, { correct: true, ms: 3300 }, TUE); // still 1: Tuesday has not counted
    expect(k.place).toEqual({ streak: 1, lastDay: MON, lit: false });
    k = recordPlace(k, FAST, TUE); // 2: a quick find later the same day counts
    expect(k.place).toEqual({ streak: 2, lastDay: TUE, lit: false });
    k = recordPlace(k, FAST, WED); // 3
    expect(k.place).toEqual({ streak: 3, lastDay: WED, lit: true });
  });

  it("still resets on a wrong click, however slow", () => {
    let k = fresh();
    for (const day of [MON, TUE, WED]) k = recordPlace(k, FAST, day);
    k = recordPlace(k, { correct: false, ms: 4000 }, THU);
    expect(k.place).toEqual({ streak: 0, lastDay: WED, lit: false });
  });

  it("needs three more counted days after a miss in between", () => {
    let k = recordPlace(fresh(), FAST, MON); // 1
    k = recordPlace(k, FAST, TUE); // 2
    k = recordPlace(k, WRONG, WED); // 0
    k = recordPlace(k, FAST, THU); // 1
    k = recordPlace(k, FAST, FRI); // 2: four good days in all, but only two since the miss
    expect(k.place).toEqual({ streak: 2, lastDay: FRI, lit: false });
    k = recordPlace(k, FAST, SAT); // 3
    expect(k.place).toEqual({ streak: 3, lastDay: SAT, lit: true });
  });

  it("lets a good placement count on the day of a miss, if none had counted yet", () => {
    let k = recordPlace(fresh(), FAST, MON); // 1
    k = recordPlace(k, WRONG, TUE); // 0, nothing counted on Tuesday
    k = recordPlace(k, FAST, TUE); // 1
    expect(k.place).toEqual({ streak: 1, lastDay: TUE, lit: false });
  });

  it("does not count a day twice, even with a miss between the two", () => {
    let k = recordPlace(fresh(), FAST, MON); // 1, Monday has counted
    k = recordPlace(k, WRONG, MON); // 0
    k = recordPlace(k, FAST, MON); // still 0: Monday cannot count again
    expect(k.place).toEqual({ streak: 0, lastDay: MON, lit: false });
    k = recordPlace(k, FAST, TUE); // 1
    expect(k.place).toEqual({ streak: 1, lastDay: TUE, lit: false });
  });

  it("changes nothing but the Place light", () => {
    const k = fresh();
    expect(recordPlace(k, FAST, MON)).toEqual({ ...k, place: { streak: 1, lastDay: MON, lit: false } });
  });
});

describe("recordFinger: the Finger light", () => {
  it("counts a correct answer, but one day is not enough", () => {
    expect(recordFinger(fresh(), true, MON).finger).toEqual({ streak: 1, lastDay: MON, lit: false });
  });

  it("ignores a second count on the same day", () => {
    let k = recordFinger(fresh(), true, MON);
    k = recordFinger(k, true, MON);
    expect(k.finger).toEqual({ streak: 1, lastDay: MON, lit: false });
  });

  it("lights up on the second correct day", () => {
    let k = recordFinger(fresh(), true, MON);
    k = recordFinger(k, true, TUE);
    expect(k.finger).toEqual({ streak: 2, lastDay: TUE, lit: true });
  });

  it("resets the streak and turns the light off on a miss", () => {
    let k = recordFinger(fresh(), true, MON);
    k = recordFinger(k, true, TUE);
    k = recordFinger(k, false, WED);
    expect(k.finger).toEqual({ streak: 0, lastDay: TUE, lit: false });
  });

  it("needs two more correct days after a miss in between", () => {
    let k = recordFinger(fresh(), true, MON); // 1
    k = recordFinger(k, false, TUE); // 0
    k = recordFinger(k, true, WED); // 1: two good days in all, one since the miss
    expect(k.finger).toEqual({ streak: 1, lastDay: WED, lit: false });
    k = recordFinger(k, true, THU); // 2
    expect(k.finger).toEqual({ streak: 2, lastDay: THU, lit: true });
  });

  it("does not count a day twice, even with a miss between the two", () => {
    let k = recordFinger(fresh(), true, MON); // 1
    k = recordFinger(k, false, MON); // 0
    k = recordFinger(k, true, MON); // still 0
    expect(k.finger).toEqual({ streak: 0, lastDay: MON, lit: false });
  });

  it("changes nothing but the Finger light", () => {
    const k = fresh();
    expect(recordFinger(k, true, MON)).toEqual({ ...k, finger: { streak: 1, lastDay: MON, lit: false } });
  });
});

describe("recordPress: the Fluency light", () => {
  it("keeps unhinted presses, newest last, and leaves hinted ones out", () => {
    let k = recordPress(fresh(), { correct: true, hinted: false }, MON);
    k = recordPress(k, { correct: false, hinted: true }, MON); // hinted: not kept
    k = recordPress(k, { correct: false, hinted: false }, MON);
    k = recordPress(k, { correct: true, hinted: true }, MON); // hinted: not kept
    expect(k.fluency.recent).toEqual([true, false]);
  });

  it("keeps only the last 30 unhinted presses", () => {
    // 1 miss then 29 right fills the list; the miss is the oldest entry.
    let k = press(recordPress(fresh(), MISS, MON), 29, true, MON);
    expect(k.fluency.recent).toHaveLength(30);
    expect(k.fluency.recent[0]).toBe(false);
    // Press 31 pushes the miss out.
    k = recordPress(k, RIGHT, MON);
    expect(k.fluency.recent).toHaveLength(30);
    expect(k.fluency.recent.every(Boolean)).toBe(true);
  });

  it("never qualifies with fewer than 30 presses, however accurate", () => {
    const k = press(fresh(), 29, true, MON);
    // 29 of 29 is 100%, but the list is not full.
    expect(k.fluency).toMatchObject({ days: [], lit: false });
  });

  it("qualifies a day at 29 of 30, not at 28 of 30", () => {
    // 2 misses then 28 right: 28 / 30 = 93.3%, under 95%.
    let k = press(press(fresh(), 2, false, MON), 28, true, MON);
    expect(k.fluency).toMatchObject({ days: [], lit: false });
    // One more right pushes the oldest miss out: 29 / 30 = 96.7%, over 95%.
    k = recordPress(k, RIGHT, MON);
    expect(k.fluency).toMatchObject({ days: [MON], lit: false });
  });

  it("records a qualifying day once, and stays off on the first day", () => {
    let k = press(fresh(), 30, true, MON);
    expect(k.fluency).toMatchObject({ days: [MON], lit: false });
    k = press(k, 12, true, MON);
    expect(k.fluency).toMatchObject({ days: [MON], lit: false });
  });

  it("turns on only on the second qualifying day", () => {
    let k = press(fresh(), 30, true, MON);
    expect(k.fluency.lit).toBe(false);
    // Hinted presses are no evidence of fluency: Tuesday does not qualify yet.
    k = press(k, 5, true, TUE, true);
    expect(k.fluency).toMatchObject({ days: [MON], lit: false });
    // An unhinted press on Tuesday leaves the last 30 at 30 / 30: second day.
    k = recordPress(k, RIGHT, TUE);
    expect(k.fluency).toMatchObject({ days: [MON, TUE], lit: true });
  });

  it("judges the last 30, not the newest press", () => {
    // 29 right then 1 miss: 29 / 30 = 96.7%, so the day qualifies.
    const k = recordPress(press(fresh(), 29, true, MON), MISS, MON);
    expect(k.fluency).toMatchObject({ days: [MON], lit: false });
  });

  it("does not turn on while the second day is under 95%", () => {
    // Monday ends at 29 / 30 with the miss newest.
    let k = recordPress(press(fresh(), 29, true, MON), MISS, MON);
    // Tuesday opens with a miss: 28 right, 2 misses = 93.3%.
    k = recordPress(k, MISS, TUE);
    expect(k.fluency).toMatchObject({ days: [MON], lit: false });
    // The 2 misses are the newest entries, so 28 more presses only move them
    // to the front of the list: still 28 / 30.
    k = press(k, 28, true, TUE);
    expect(k.fluency).toMatchObject({ days: [MON], lit: false });
    // Press 29 pushes one miss out: 29 / 30 = 96.7%. Tuesday qualifies.
    k = recordPress(k, RIGHT, TUE);
    expect(k.fluency).toMatchObject({ days: [MON, TUE], lit: true });
  });

  it("keeps a qualifying day even if accuracy drops before the second one", () => {
    let k = press(fresh(), 30, true, MON);
    // 10 misses on Monday: 20 / 30 = 66.7%. Monday still qualified earlier.
    k = press(k, 10, false, MON);
    expect(k.fluency).toMatchObject({ days: [MON], lit: false });
    // 30 right on Tuesday refill the list: 30 / 30.
    k = press(k, 30, true, TUE);
    expect(k.fluency).toMatchObject({ days: [MON, TUE], lit: true });
  });

  it("records no more days once it has the two it needs", () => {
    let k = press(press(fresh(), 30, true, MON), 1, true, TUE);
    k = recordPress(k, RIGHT, WED);
    expect(k.fluency).toMatchObject({ days: [MON, TUE], lit: true });
  });

  it("stays on at exactly 90% and turns off below it", () => {
    let k = press(press(fresh(), 30, true, MON), 1, true, TUE);
    expect(k.fluency.lit).toBe(true);
    // 3 misses: 27 / 30 = 90%, not below 90%.
    k = press(k, 3, false, TUE);
    expect(k.fluency.lit).toBe(true);
    // A 4th miss: 26 / 30 = 86.7%.
    k = recordPress(k, MISS, TUE);
    expect(k.fluency.lit).toBe(false);
  });

  it("comes back on at 95%, not at 90%", () => {
    let k = press(press(fresh(), 30, true, MON), 1, true, TUE);
    k = press(k, 4, false, WED); // off: 26 right, then the 4 misses newest
    // 26 presses move the misses to the front of the list; the 27th pushes
    // one out: 27 / 30 = 90%. Back at the turn-off line, but still off.
    k = press(k, 27, true, WED);
    expect(k.fluency.lit).toBe(false);
    // 28 / 30 = 93.3%: still off.
    k = recordPress(k, RIGHT, WED);
    expect(k.fluency.lit).toBe(false);
    // 29 / 30 = 96.7%: on again. The two days were already earned.
    k = recordPress(k, RIGHT, WED);
    expect(k.fluency).toMatchObject({ days: [MON, TUE], lit: true });
  });
});

describe("recordPress: hint fading", () => {
  it("moves up one level after exactly 8 correct presses in a row", () => {
    let k = press(fresh(), 7, true, MON, true);
    expect(k).toMatchObject({ hint: 0, hintRight: 7, hintMisses: 0 });
    k = recordPress(k, { correct: true, hinted: true }, MON);
    expect(k).toMatchObject({ hint: 1, hintRight: 0, hintMisses: 0 });
  });

  it("starts a new run of 8 at each level", () => {
    // 8 per level: 16 presses reach level 2, 23 are one short of level 3.
    let k = press(fresh(), 16, true, MON);
    expect(k).toMatchObject({ hint: 2, hintRight: 0 });
    k = press(k, 7, true, MON);
    expect(k).toMatchObject({ hint: 2, hintRight: 7 });
    k = recordPress(k, RIGHT, MON);
    expect(k).toMatchObject({ hint: 3, hintRight: 0 });
  });

  it("stays at level 3 after 8 more", () => {
    expect(press(at(3), 8, true, MON)).toMatchObject({ hint: 3, hintRight: 0, hintMisses: 0 });
  });

  it("starts the run again after a miss", () => {
    // 7 right, 1 miss, 7 right: 14 right in all, but never 8 in a row.
    let k = press(fresh(), 7, true, MON);
    k = recordPress(k, MISS, MON);
    expect(k).toMatchObject({ hint: 0, hintRight: 0, hintMisses: 1 });
    k = press(k, 7, true, MON);
    expect(k).toMatchObject({ hint: 0, hintRight: 7, hintMisses: 0 });
    k = recordPress(k, RIGHT, MON);
    expect(k).toMatchObject({ hint: 1, hintRight: 0 });
  });

  it("moves down one level after exactly 2 misses in a row", () => {
    let k = recordPress(at(2), MISS, MON);
    expect(k).toMatchObject({ hint: 2, hintRight: 0, hintMisses: 1 });
    k = recordPress(k, MISS, MON);
    expect(k).toMatchObject({ hint: 1, hintRight: 0, hintMisses: 0 });
  });

  it("forgets a miss once the next press is right", () => {
    // Miss, right, miss: two misses, but not in a row.
    let k = recordPress(at(2), MISS, MON);
    k = recordPress(k, RIGHT, MON);
    k = recordPress(k, MISS, MON);
    expect(k).toMatchObject({ hint: 2, hintRight: 0, hintMisses: 1 });
  });

  it("needs two more misses to move down again", () => {
    let k = press(at(3), 2, false, MON);
    expect(k).toMatchObject({ hint: 2, hintMisses: 0 });
    k = recordPress(k, MISS, MON);
    expect(k).toMatchObject({ hint: 2, hintMisses: 1 });
    k = recordPress(k, MISS, MON);
    expect(k).toMatchObject({ hint: 1, hintMisses: 0 });
  });

  it("stays at level 0 after 2 misses", () => {
    expect(press(at(0), 2, false, MON)).toMatchObject({ hint: 0, hintRight: 0, hintMisses: 0 });
  });

  it("counts hinted and unhinted presses in the same run", () => {
    // 4 hinted + 4 unhinted = 8 in a row.
    const k = press(press(fresh(), 4, true, MON, true), 4, true, MON, false);
    expect(k).toMatchObject({ hint: 1, hintRight: 0 });
    expect(k.fluency.recent).toHaveLength(4);
  });

  it("carries a run across days", () => {
    const k = press(press(fresh(), 5, true, MON), 3, true, TUE);
    expect(k).toMatchObject({ hint: 1, hintRight: 0 });
  });

  describe("in a drill that sets its own hints (`fade: false`)", () => {
    const LIT = { correct: true, hinted: true, fade: false };
    const HIDDEN = { correct: true, hinted: false, fade: false };

    it("does not move a new key up, however many presses are right", () => {
      // "Press F": 20 presses with the key lit. Then the hints-off drill: 10 with it hidden.
      // 30 right in a row would be three moves (8 + 8 + 8), but none was typed at the key's own level.
      let k = fresh();
      for (let i = 0; i < 20; i++) k = recordPress(k, LIT, MON);
      expect(k).toMatchObject({ hint: 0, hintRight: 0, hintMisses: 0 });
      for (let i = 0; i < 10; i++) k = recordPress(k, HIDDEN, MON);
      expect(k).toMatchObject({ hint: 0, hintRight: 0, hintMisses: 0 });
    });

    it("still counts the presses made without hints towards Fluency", () => {
      let k = fresh();
      for (let i = 0; i < 20; i++) k = recordPress(k, LIT, MON);
      for (let i = 0; i < 10; i++) k = recordPress(k, HIDDEN, MON);
      // Only the 10 hidden ones are unhinted.
      expect(k.fluency.recent).toEqual(new Array(10).fill(true));
    });

    it("does not move a key down on two misses, or break the run it had", () => {
      let k = press(at(2), 5, true, MON); // five right in a row at level 2
      k = recordPress(k, { correct: false, hinted: false, fade: false }, MON);
      k = recordPress(k, { correct: false, hinted: false, fade: false }, MON);
      expect(k).toMatchObject({ hint: 2, hintRight: 5, hintMisses: 0 });
    });

    it("lets practice at the key's own level show every level in turn afterwards", () => {
      let k = fresh();
      for (let i = 0; i < 20; i++) k = recordPress(k, LIT, MON);
      for (let i = 0; i < 10; i++) k = recordPress(k, HIDDEN, MON);
      const seen: HintLevel[] = [];
      // 24 right presses at the key's own level: 8 at each of levels 0, 1 and 2, ending on 3.
      for (let i = 0; i < 24; i++) {
        seen.push(k.hint);
        k = recordPress(k, { correct: true, hinted: !isUnhinted(k.hint) }, MON);
      }
      expect(seen).toEqual([...new Array(8).fill(0), ...new Array(8).fill(1), ...new Array(8).fill(2)]);
      expect(k.hint).toBe(3);
    });

    it("fades as before when `fade` is left out or true", () => {
      expect(press(fresh(), 8, true, MON, true).hint).toBe(1);
      let k = fresh();
      for (let i = 0; i < 8; i++) k = recordPress(k, { correct: true, hinted: true, fade: true }, MON);
      expect(k.hint).toBe(1);
    });
  });
});

describe("isUnhinted", () => {
  it("is true for a blank or hidden keyboard only", () => {
    expect(([0, 1, 2, 3] as const).map(isUnhinted)).toEqual([false, false, true, true]);
  });
});

describe("lights and isLearned", () => {
  it("reports the three lights", () => {
    expect(lights(fresh())).toEqual({ place: false, finger: false, fluency: false });
    expect(lights(learned("e"))).toEqual({ place: true, finger: true, fluency: true });
  });

  it("calls a key learned only with all three", () => {
    const all = learned("e");
    expect(isLearned(all)).toBe(true);
    expect(isLearned(fresh())).toBe(false);
    expect(isLearned(recordPlace(all, WRONG, THU))).toBe(false);
    expect(isLearned(recordFinger(all, false, THU))).toBe(false);
    // 4 misses take the last 30 to 26 / 30 = 86.7%, under 90%.
    expect(isLearned(press(all, 4, false, THU))).toBe(false);
  });
});

describe("summarize", () => {
  it("counts each light and the learned keys", () => {
    const a = learned("a"); // place, finger, fluency
    const b = recordPress(press(learned("b"), 4, false, THU), RIGHT, THU); // place, finger
    const c = recordFinger(recordPlace(learned("c"), WRONG, THU), false, THU); // fluency
    const d = newKnowledge("d", T0); // none
    // place: a, b = 2 · finger: a, b = 2 · fluency: a, c = 2 · all three: a = 1
    expect(summarize([a, b, c, d], 94)).toEqual({ total: 94, learned: 1, place: 2, finger: 2, fluency: 2 });
  });

  it("counts nothing for an empty list", () => {
    expect(summarize([], 94)).toEqual({ total: 94, learned: 0, place: 0, finger: 0, fluency: 0 });
  });
});

describe("immutability", () => {
  it("returns a new object from every record function and leaves the input untouched", () => {
    const k = deepFreeze(press(recordFinger(recordPlace(fresh(), FAST, MON), true, MON), 30, true, MON));
    const before = structuredClone(k);

    const results = [
      recordPlace(k, FAST, TUE),
      recordPlace(k, FAST, MON), // same day: no count, still a new object
      recordPlace(k, WRONG, TUE),
      recordPlace(k, { correct: true, ms: 4000 }, TUE), // slow: no change, still a new object
      recordFinger(k, true, TUE),
      recordFinger(k, true, MON),
      recordFinger(k, false, TUE),
      recordPress(k, RIGHT, TUE),
      recordPress(k, MISS, TUE),
      recordPress(k, { correct: true, hinted: true }, TUE),
    ];

    for (const result of results) expect(result).not.toBe(k);
    expect(k).toEqual(before);
  });

  it("does not share the list of recent presses with the input", () => {
    const k = press(fresh(), 3, true, MON);
    const next = recordPress(k, MISS, MON);
    expect(next.fluency.recent).not.toBe(k.fluency.recent);
    expect(k.fluency.recent).toEqual([true, true, true]);
    expect(next.fluency.recent).toEqual([true, true, true, false]);
  });
});
