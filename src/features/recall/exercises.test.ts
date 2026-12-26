import { describe, expect, it } from "vitest";
import { EXERCISES, EXERCISE_IDS, getExercise, isExerciseId } from "./exercises";

describe("the eight recall exercises", () => {
  it("lists them in order, by URL slug", () => {
    expect(EXERCISE_IDS).toEqual(["find", "place", "name", "finger", "sweep", "neighbours", "fill", "dictation"]);
    expect(EXERCISES.map((e) => e.id)).toEqual(EXERCISE_IDS);
  });

  it("gives every exercise a name, one line on what it trains, and how to play", () => {
    for (const e of EXERCISES) {
      expect(e.name.length, e.id).toBeGreaterThan(3);
      expect(e.about.length, e.id).toBeGreaterThan(10);
      expect(e.about.length, e.id).toBeLessThanOrEqual(70);
      expect(e.how.length, e.id).toBeGreaterThan(0);
      expect(e.description.length, e.id).toBeGreaterThan(30);
    }
    expect(new Set(EXERCISES.map((e) => e.name)).size).toBe(8);
  });

  it("says which light each exercise moves", () => {
    const light = Object.fromEntries(EXERCISES.map((e) => [e.id, e.light]));
    expect(light).toEqual({
      find: "fluency",
      place: "place",
      name: "place",
      finger: "finger",
      sweep: "finger",
      neighbours: "place",
      fill: "place",
      dictation: "fluency",
    });
  });

  it("looks an exercise up by slug", () => {
    expect(getExercise("sweep")?.name).toBe("Finger sweep");
    expect(getExercise("nope")).toBeUndefined();
    expect(isExerciseId("fill")).toBe(true);
    expect(isExerciseId("toString")).toBe(false);
  });
});
