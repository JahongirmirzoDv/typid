import { describe, expect, it } from "vitest";
import { KEY_BY_CODE, keyOn } from "@/content/keys";
import { qwerty, qwertyUk } from "@/content/layouts";
import type { KeyDef } from "@/content/types";
import {
  newKnowledge,
  recordFinger,
  recordPlace,
  recordPress,
  type KeyKnowledge,
} from "@/engine/mastery";
import { DAY_MS, applyReview, dayKey } from "@/engine/review";
import {
  LIGHTS,
  LIGHT_INFO,
  TOTAL_CHARACTERS,
  charDetails,
  charName,
  charsOfKey,
  extraCharOf,
  groupByLight,
  headline,
  keyView,
  lightWords,
  lightsGainedOn,
  mapSummary,
  missingWords,
  needsAttention,
  reviewWords,
  taughtKeys,
  viewOfChar,
} from "./mastery-view";

/** Noon UTC on Saturday 26 December 2026; the tests use UTC days (offset 0). */
const NOW = Date.UTC(2026, 11, 26, 12);
const THU = "2026-12-24";
const FRI = "2026-12-25";
const SAT = "2026-12-26";

const FAST = { correct: true, ms: 1200 };

function key(code: string): KeyDef {
  return KEY_BY_CODE.get(code) as KeyDef;
}

function fresh(name: string): KeyKnowledge {
  return newKnowledge(name, NOW);
}

function presses(k: KeyKnowledge, right: number, wrong: number, day: string): KeyKnowledge {
  for (let i = 0; i < wrong; i++) k = recordPress(k, { correct: false, hinted: false }, day);
  for (let i = 0; i < right; i++) k = recordPress(k, { correct: true, hinted: false }, day);
  return k;
}

/** All three lights lit, the last of them on `lastDay`'s date. */
function learned(name: string): KeyKnowledge {
  let k = fresh(name);
  for (const day of [THU, FRI, SAT]) k = recordPlace(k, FAST, day);
  for (const day of [FRI, SAT]) k = recordFinger(k, true, day);
  return presses(presses(k, 30, 0, FRI), 1, 0, SAT);
}

function byKey(...list: KeyKnowledge[]): Record<string, KeyKnowledge> {
  return Object.fromEntries(list.map((k) => [k.key, k]));
}

describe("the three lights", () => {
  it("lists them in the order they are drawn, each with one line and the exercise that lights it", () => {
    expect(LIGHTS).toEqual(["place", "finger", "fluency"]);
    expect(LIGHT_INFO.place.href).toBe("/recall/place/");
    expect(LIGHT_INFO.finger.href).toBe("/recall/finger/");
    expect(LIGHT_INFO.fluency.href).toBe("/trainer/");
    expect(LIGHT_INFO.place.legend).toBe(
      "You found the key on a blank keyboard in under 3 seconds, on 3 different days with no miss in between.",
    );
    expect(LIGHT_INFO.finger.legend).toBe(
      "You picked the right finger for the key, on 2 different days with no miss in between.",
    );
    expect(LIGHT_INFO.fluency.legend).toBe("95% of your last 30 presses with no hints were right, on 2 days.");
  });
});

describe("charsOfKey", () => {
  it("gives the plain character in the lower-case view and the shifted one in the upper-case view", () => {
    expect(charsOfKey(qwerty, key("KeyE"), "lower")).toEqual(["e"]);
    expect(charsOfKey(qwerty, key("KeyE"), "upper")).toEqual(["E"]);
    expect(charsOfKey(qwerty, key("Slash"), "upper")).toEqual(["?"]);
  });

  it("gives both characters of a key in the all view", () => {
    expect(charsOfKey(qwerty, key("Digit1"), "all")).toEqual(["1", "!"]);
  });

  it("leaves out the marks of a UK keyboard that are not in the course, and names them apart", () => {
    const on = (code: string) => keyOn(qwertyUk, code)!;
    expect(charsOfKey(qwertyUk, on("Digit3"), "all")).toEqual(["3"]);
    expect(charsOfKey(qwertyUk, on("Digit3"), "upper")).toEqual([]);
    expect(charsOfKey(qwertyUk, on("IntlBackslash"), "all")).toEqual(["\\", "|"]);
    expect(extraCharOf(qwertyUk, on("Digit3"), "upper")).toBe("£");
    expect(extraCharOf(qwertyUk, on("Backquote"), "upper")).toBe("¬");
    expect(extraCharOf(qwertyUk, on("Digit3"), "lower")).toBeNull();
    expect(extraCharOf(qwertyUk, on("ShiftLeft"), "upper")).toBeNull();
    expect(extraCharOf(qwerty, key("Digit3"), "upper")).toBeNull();
  });

  it("gives nothing for keys that print no character", () => {
    expect(charsOfKey(qwerty, key("ShiftLeft"), "all")).toEqual([]);
    expect(charsOfKey(qwerty, key("Space"), "lower")).toEqual([]);
  });
});

describe("viewOfChar", () => {
  it("says which view a character belongs to", () => {
    expect(viewOfChar(qwerty, "e")).toBe("lower");
    expect(viewOfChar(qwerty, "E")).toBe("upper");
    expect(viewOfChar(qwerty, ";")).toBe("lower");
    expect(viewOfChar(qwerty, ":")).toBe("upper");
  });

  it("is null for anything that is not one of the 94 characters", () => {
    expect(viewOfChar(qwerty, " ")).toBeNull();
    expect(viewOfChar(qwerty, "ShiftLeft")).toBeNull();
  });
});

describe("charName", () => {
  it("names letters the way the rest of the site does", () => {
    expect(charName("e")).toBe("E");
    expect(charName("E")).toBe("Capital E");
    expect(charName("?")).toBe("?");
  });
});

describe("keyView", () => {
  it("draws an untaught key with no lights", () => {
    const view = keyView(["e"], {}, new Set());
    expect(view).toEqual({ taught: false, learned: false, lights: { place: "off", finger: "off", fluency: "off" } });
  });

  it("is taught as soon as one of its characters is", () => {
    expect(keyView(["1", "!"], {}, new Set(["1"])).taught).toBe(true);
  });

  it("shows a light as on only when every character in view has it", () => {
    const one = recordFinger(recordFinger(fresh("1"), true, FRI), true, SAT);
    const view = keyView(["1", "!"], byKey(one), new Set(["1", "!"]));
    // Finger is lit for "1" but not for "!": one of two, so the light is half on.
    expect(view.lights).toEqual({ place: "off", finger: "part", fluency: "off" });
    expect(keyView(["1"], byKey(one), new Set(["1"])).lights.finger).toBe("on");
  });

  it("is learned when every character in view has all three lights", () => {
    const known = byKey(learned("e"), learned("E"));
    expect(keyView(["e", "E"], known, new Set(["e", "E"])).learned).toBe(true);
    expect(keyView(["e", "E"], byKey(learned("e")), new Set(["e", "E"])).learned).toBe(false);
    expect(keyView([], known, new Set()).learned).toBe(false);
  });
});

describe("mapSummary and headline", () => {
  it("counts lights over the 94 printable characters only", () => {
    const special = { ...learned("e"), key: "ShiftLeft" };
    const half = recordPlace(recordPlace(recordPlace(fresh("j"), FAST, THU), FAST, FRI), FAST, SAT);
    const summary = mapSummary([learned("e"), learned("?"), half, special]);
    expect(TOTAL_CHARACTERS).toBe(94);
    // e and ? have every light, j has Place only, Left Shift is not a character.
    expect(summary).toEqual({ total: 94, learned: 2, place: 3, finger: 2, fluency: 2 });
    expect(headline(summary)).toBe("2 of 94 characters learned");
  });
});

describe("lightWords", () => {
  it("says what to do for a Place light that has not been started", () => {
    expect(lightWords("place", undefined, SAT)).toBe(
      "Place: not found yet. Find it on a blank keyboard in under 3 seconds, on 3 different days with no miss in between.",
    );
  });

  it("counts the days found and the days to go", () => {
    const one = recordPlace(fresh("e"), FAST, THU);
    const two = recordPlace(one, FAST, FRI);
    // 3 days are needed: after 1 there are 2 to go, after 2 there is one.
    expect(lightWords("place", one, SAT)).toBe("Place: found 1 day, 2 more to go.");
    expect(lightWords("place", two, SAT)).toBe("Place: found on 2 different days, one more to go.");
  });

  it("counts days that do not follow each other, as the light does", () => {
    // Monday 7, Thursday 10 and Tuesday 15 December: three different days, with days off in between.
    const two = recordPlace(recordPlace(fresh("e"), FAST, "2026-12-07"), FAST, "2026-12-10");
    expect(lightWords("place", two, "2026-12-12")).toBe("Place: found on 2 different days, one more to go.");
    const three = recordPlace(two, FAST, "2026-12-15");
    expect(three.place.lit).toBe(true);
    expect(lightWords("place", three, "2026-12-15")).toBe("Place: lit. Found on 3 different days.");
  });

  it("sends the learner away until tomorrow once today has been counted", () => {
    const two = recordPlace(recordPlace(fresh("e"), FAST, FRI), FAST, SAT);
    expect(lightWords("place", two, SAT)).toBe("Place: found on 2 different days, one more to go. Come back tomorrow.");
  });

  it("says a lit Place light is lit, with the run it stands on", () => {
    let k = fresh("e");
    for (const day of ["2026-12-23", THU, FRI, SAT]) k = recordPlace(k, FAST, day);
    expect(lightWords("place", k, SAT)).toBe("Place: lit. Found on 4 different days.");
  });

  it("words the Finger light the same way", () => {
    const one = recordFinger(fresh("e"), true, FRI);
    expect(lightWords("finger", undefined, SAT)).toBe(
      "Finger: not picked yet. Pick the right finger on 2 different days with no miss in between.",
    );
    expect(lightWords("finger", one, SAT)).toBe("Finger: right on 1 day, one more to go.");
    expect(lightWords("finger", recordFinger(one, true, SAT), SAT)).toBe("Finger: lit. Right on 2 different days.");
  });

  it("counts presses until Fluency has its 30", () => {
    expect(lightWords("fluency", fresh("e"), SAT)).toBe(
      "Fluency: no presses without hints yet. It needs 95% of 30 right, on 2 days.",
    );
    expect(lightWords("fluency", presses(fresh("e"), 12, 0, SAT), SAT)).toBe(
      "Fluency: 12 of 30 presses without hints so far.",
    );
  });

  it("gives the share right once the 30 are in", () => {
    // 27 right of 30 is exactly 90%, under the 95% the light needs.
    expect(lightWords("fluency", presses(fresh("e"), 27, 3, SAT), SAT)).toBe(
      "Fluency: 90% of your last 30 presses were right. It needs 95%.",
    );
  });

  it("says one good day is in the bag", () => {
    const friday = presses(fresh("e"), 30, 0, FRI);
    expect(lightWords("fluency", friday, SAT)).toBe("Fluency: one good day, one more to go.");
    expect(lightWords("fluency", friday, FRI)).toBe("Fluency: one good day, one more to go. Come back tomorrow.");
    // Three more misses that same Friday push the last 30 down to 27 right: 90%.
    expect(lightWords("fluency", presses(friday, 0, 3, FRI), SAT)).toBe(
      "Fluency: one good day, one more to go. Now at 90%: it needs 95%.",
    );
  });

  it("keeps a lit Fluency light lit while the last 30 stay at 90% or more", () => {
    // The first Saturday miss leaves 29 of 30 right (96%), a second good day, so the light turns on.
    // Two more misses make it 27 of 30: exactly 90%, which still holds it.
    const lit = presses(presses(fresh("e"), 30, 0, FRI), 0, 3, SAT);
    expect(lightWords("fluency", lit, SAT)).toBe("Fluency: lit. 90% of your last 30 presses were right.");
  });

  it("says a lit Fluency light is lit", () => {
    const lit = presses(presses(fresh("e"), 30, 0, FRI), 1, 0, SAT);
    expect(lightWords("fluency", lit, SAT)).toBe("Fluency: lit. 100% of your last 30 presses were right.");
  });
});

describe("reviewWords", () => {
  const at = (due: number): KeyKnowledge => ({ ...fresh("e"), review: { box: 1, due, last: NOW } });

  it("says when the next review is due, by calendar day", () => {
    expect(reviewWords(undefined, NOW)).toBe("Review: not started yet.");
    expect(reviewWords(at(NOW - 1), NOW)).toBe("Review: due now.");
    // Noon plus 5 hours is still Saturday; noon plus 13 hours is Sunday.
    expect(reviewWords(at(NOW + 5 * 3_600_000), NOW)).toBe("Review: due later today.");
    expect(reviewWords(at(NOW + 13 * 3_600_000), NOW)).toBe("Review: due tomorrow.");
    expect(reviewWords(at(NOW + 4 * DAY_MS), NOW)).toBe("Review: due in 4 days.");
  });

  it("uses the learner's own day, not the UTC day", () => {
    // 11 hours after noon UTC is 23:00 UTC on Saturday, but already Sunday at UTC+2.
    expect(reviewWords(at(NOW + 11 * 3_600_000), NOW, (t) => dayKey(t, 120))).toBe("Review: due tomorrow.");
  });
});

describe("reviewWords around a change of the clocks", () => {
  it("asks for the day of each moment, not for one shift of the clock", () => {
    // UTC+1, and UTC+2 from Sunday on: 22:30 UTC on Sunday is 00:30 on Monday.
    const dayOf = (t: number) => dayKey(t, t < Date.UTC(2026, 11, 27) ? 60 : 120);
    const due = Date.UTC(2026, 11, 27, 22, 30);
    const k: KeyKnowledge = { ...fresh("e"), review: { box: 1, due, last: NOW } };
    expect(reviewWords(k, NOW, dayOf)).toBe("Review: due in 2 days.");
    expect(reviewWords(k, NOW, (t) => dayKey(t, 60))).toBe("Review: due tomorrow.");
  });
});

describe("taughtKeys", () => {
  it("lists course keys in course order, then other keys that have been practised, without spaces", () => {
    expect(taughtKeys(["f", "j", "d", " "], [fresh("j"), fresh("q"), fresh("Enter")])).toEqual(["f", "j", "d", "q", "Enter"]);
  });
});

describe("needsAttention", () => {
  it("lists taught characters that are not learned, with the lights still missing", () => {
    const placeOnly = recordPlace(recordPlace(recordPlace(fresh("j"), FAST, THU), FAST, FRI), FAST, SAT);
    const items = needsAttention(["f", "j", "e", "Enter"], byKey(learned("e"), placeOnly));
    expect(items).toEqual([
      { key: "f", missing: ["place", "finger", "fluency"] },
      { key: "j", missing: ["finger", "fluency"] },
    ]);
  });

  it("names the missing lights in a sentence", () => {
    expect(missingWords(["place"])).toBe("Place");
    expect(missingWords(["place", "fluency"])).toBe("Place and Fluency");
    expect(missingWords(["place", "finger", "fluency"])).toBe("Place, Finger and Fluency");
  });
});

describe("groupByLight", () => {
  it("groups the keys under each missing light, with the exercise that lights it", () => {
    const groups = groupByLight([
      { key: "f", missing: ["place", "finger", "fluency"] },
      { key: "j", missing: ["fluency"] },
    ]);
    expect(groups).toEqual([
      { light: "place", keys: ["f"], href: "/recall/place/", exercise: "Place the letter" },
      { light: "finger", keys: ["f"], href: "/recall/finger/", exercise: "Which finger?" },
      { light: "fluency", keys: ["f", "j"], href: "/trainer/", exercise: "Smart trainer" },
    ]);
  });

  it("leaves out a light nobody is missing", () => {
    expect(groupByLight([{ key: "j", missing: ["fluency"] }]).map((g) => g.light)).toEqual(["fluency"]);
    expect(groupByLight([])).toEqual([]);
  });
});

describe("lightsGainedOn", () => {
  it("counts the lights that were lit on the given day", () => {
    // e: Place lit Saturday (third day), Finger lit Saturday (second day), Fluency lit Saturday (second good day).
    expect(lightsGainedOn([learned("e")], SAT)).toBe(3);
    expect(lightsGainedOn([learned("e")], FRI)).toBe(0);
  });

  it("does not count a light that was already lit and only practised again", () => {
    let k = fresh("e");
    for (const day of ["2026-12-23", THU, FRI, SAT]) k = recordPlace(k, FAST, day);
    // Lit on Friday, the third day; Saturday only made the run longer.
    expect(lightsGainedOn([k], SAT)).toBe(0);
    expect(lightsGainedOn([{ ...learned("e"), key: "Enter" }], SAT)).toBe(0);
  });
});

describe("charDetails", () => {
  it("puts everything about one character into words", () => {
    // Met at this very moment (noon on Saturday), so its first review is one day away: noon on Sunday.
    const k = recordPlace(recordPlace(fresh("e"), FAST, THU), FAST, FRI);
    expect(k.review.due).toBe(NOW + DAY_MS);
    const details = charDetails(qwerty, "e", k, { taught: true, now: NOW, today: SAT });
    expect(details).toEqual({
      key: "e",
      name: "E",
      finger: "left middle finger",
      instruction: "E — left middle finger. Reach up from D, then come back to D.",
      taught: true,
      learned: false,
      lights: [
        { light: "place", lit: false, words: "Place: found on 2 different days, one more to go." },
        {
          light: "finger",
          lit: false,
          words: "Finger: not picked yet. Pick the right finger on 2 different days with no miss in between.",
        },
        { light: "fluency", lit: false, words: "Fluency: no presses without hints yet. It needs 95% of 30 right, on 2 days." },
      ],
      review: "Review: due tomorrow.",
      unit: null,
    });
  });

  it("says a key is due now once its review day has come", () => {
    const at = { taught: true, now: NOW, today: SAT };
    // Met one day ago to the minute: the first review falls due exactly now.
    const metYesterday = newKnowledge("e", NOW - DAY_MS);
    expect(metYesterday.review.due).toBe(NOW);
    expect(charDetails(qwerty, "e", metYesterday, at).review).toBe("Review: due now.");
    // Met two days ago and never reviewed: a day overdue.
    expect(charDetails(qwerty, "e", newKnowledge("e", NOW - 2 * DAY_MS), at).review).toBe("Review: due now.");
    // Met one minute later than that, at 12:01 on Friday: due at 12:01 today, one minute from now.
    expect(charDetails(qwerty, "e", newKnowledge("e", NOW - DAY_MS + 60_000), at).review).toBe("Review: due later today.");
  });

  it("says a key missed in a review is due now, however lately it was met", () => {
    // A wrong answer brings the key back at once, even on the day it was met.
    const missed = { ...fresh("e"), review: applyReview(fresh("e").review, false, NOW) };
    expect(charDetails(qwerty, "e", missed, { taught: true, now: NOW, today: SAT }).review).toBe("Review: due now.");
    // A right answer in the first box sends it one day on: noon on Sunday.
    const passed = { ...fresh("e"), review: applyReview(fresh("e").review, true, NOW) };
    expect(charDetails(qwerty, "e", passed, { taught: true, now: NOW, today: SAT }).review).toBe("Review: due tomorrow.");
  });

  it("points an untaught character at the unit that teaches it", () => {
    const details = charDetails(qwerty, "e", undefined, { taught: false, now: NOW, today: SAT });
    expect(details.taught).toBe(false);
    expect(details.unit?.id).toBe("top-ei");
    expect(details.review).toBe("Review: not started yet.");
  });

  it("uses the learner's own finger for 6", () => {
    const left = charDetails(qwerty, "6", undefined, { taught: true, now: NOW, today: SAT, sixFinger: "left" });
    const right = charDetails(qwerty, "6", undefined, { taught: true, now: NOW, today: SAT });
    expect(left.finger).toBe("left index finger");
    expect(right.finger).toBe("right index finger");
    // The instruction names the same finger, and reaches from its home key.
    expect(left.instruction).toBe("6 — left index finger. Reach two rows up and two keys right from F, then come back to F.");
    expect(right.instruction).toBe("6 — right index finger. Reach two rows up and left from J, then come back to J.");
  });

  it("gives one answer for ^, the character above 6", () => {
    const left = charDetails(qwerty, "^", undefined, { taught: true, now: NOW, today: SAT, sixFinger: "left" });
    const right = charDetails(qwerty, "^", undefined, { taught: true, now: NOW, today: SAT });
    // The finger named beside the key is the finger named in the sentence, and Shift is on the other hand.
    expect(left.finger).toBe("left index finger");
    expect(left.instruction).toBe(
      "^ — hold the right Shift key with your right pinky, then press the 6 key with your left index finger (two rows up and two keys right from F).",
    );
    expect(right.finger).toBe("right index finger");
    expect(right.instruction).toBe(
      "^ — hold the left Shift key with your left pinky, then press the 6 key with your right index finger (two rows up and left from J).",
    );
  });

  it("leaves every other character alone, whichever finger presses 6", () => {
    for (const ch of "5%7&eE?") {
      const at = { taught: true, now: NOW, today: SAT };
      expect(charDetails(qwerty, ch, undefined, { ...at, sixFinger: "left" }), ch).toEqual(charDetails(qwerty, ch, undefined, at));
    }
  });
});
