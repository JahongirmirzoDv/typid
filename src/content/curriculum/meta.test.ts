import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PRINTABLE } from "@/content/types";
import * as publicApi from "./index";
import { UNIT_LIST, firstUnitFor, knownKeysAfter, nextUnitId, unitMeta, unitsOfStage } from "./meta";
import { STAGES, stageById } from "./stages";
import type { StageId } from "./types";
import { UNIT_DEFS } from "./units";

/** Units per stage, straight from the course table in docs/PLAN.md. */
const UNITS_PER_STAGE: Record<StageId, number> = {
  keyboard: 5,
  home: 7,
  top: 8,
  bottom: 8,
  capitals: 8,
  editing: 7,
  fluency: 8,
  numbers: 7,
  symbols: 9,
  code: 5,
  numpad: 4,
  mastery: 5,
};

const SPEED_STAGES: readonly StageId[] = ["fluency", "numbers", "symbols", "code", "numpad", "mastery"];

describe("stages", () => {
  it("lists the 12 stages in course order", () => {
    expect(STAGES).toHaveLength(12);
    expect(STAGES.map((s) => s.id)).toEqual(Object.keys(UNITS_PER_STAGE));
    expect(STAGES.map((s) => s.number)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it("marks stages 0 to 4 as the core path", () => {
    expect(STAGES.filter((s) => s.core).map((s) => s.number)).toEqual([0, 1, 2, 3, 4]);
  });

  it("gives every stage a title and a one-sentence summary", () => {
    for (const stage of STAGES) {
      expect(stage.title.length, stage.id).toBeGreaterThan(3);
      expect(stage.summary, stage.id).toMatch(/^[A-Z][^.!?]*\.$/);
    }
  });

  it("finds a stage by id", () => {
    expect(stageById("top").title).toBe("Top row");
  });
});

describe("unit definitions", () => {
  it("has exactly 81 units", () => {
    // 5 + 7 + 8 + 8 + 8 + 7 + 8 + 7 + 9 + 5 + 4 + 5 = 81
    expect(UNIT_DEFS).toHaveLength(81);
    expect(UNIT_LIST).toHaveLength(81);
  });

  it("has unique, URL-safe ids", () => {
    const ids = UNIT_DEFS.map((u) => u.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("keeps the units of a stage together, in stage order, with the planned count", () => {
    const order = UNIT_DEFS.map((u) => u.stage).filter((s, i, all) => s !== all[i - 1]);
    expect(order).toEqual(STAGES.map((s) => s.id));
    for (const stage of STAGES) {
      expect(unitsOfStage(stage.id), stage.id).toHaveLength(UNITS_PER_STAGE[stage.id]);
    }
  });

  it("teaches every printable character in exactly one unit", () => {
    const taughtBy = new Map<string, string[]>();
    for (const unit of UNIT_DEFS) {
      for (const ch of unit.newKeys) taughtBy.set(ch, [...(taughtBy.get(ch) ?? []), unit.id]);
    }
    for (const ch of PRINTABLE) expect(taughtBy.get(ch), `"${ch}"`).toHaveLength(1);
    // Nothing outside the 94 printable characters is listed as a new key.
    expect([...taughtBy.keys()].filter((ch) => !PRINTABLE.includes(ch))).toEqual([]);
    expect(taughtBy.size).toBe(94);
  });

  it("gives every unit a title, a one-sentence summary and a sensible length", () => {
    for (const unit of UNIT_DEFS) {
      expect(unit.title.length, unit.id).toBeGreaterThan(1);
      expect(unit.summary, unit.id).toMatch(/^[A-Z][^.!?]*[.!?]$/);
      expect(Number.isInteger(unit.minutes), unit.id).toBe(true);
      expect(unit.minutes, unit.id).toBeGreaterThanOrEqual(3);
      expect(unit.minutes, unit.id).toBeLessThanOrEqual(25);
    }
  });

  it("names the units of the examples in the brief", () => {
    for (const id of ["home-fj", "top-ei", "bottom-checkpoint", "caps-left-shift", "numbers-47"]) {
      expect(unitMeta(id), id).toBeDefined();
    }
  });
});

describe("UNIT_LIST", () => {
  it("numbers the units 1 to 81 in course order", () => {
    expect(UNIT_LIST.map((u) => u.number)).toEqual(Array.from({ length: 81 }, (_, i) => i + 1));
    expect(UNIT_LIST.map((u) => u.id)).toEqual(UNIT_DEFS.map((u) => u.id));
  });

  it("has no speed goal before the Fluency stage", () => {
    for (const unit of UNIT_LIST) {
      if (SPEED_STAGES.includes(unit.stage)) expect(unit.speedGoal, unit.id).not.toBeNull();
      else expect(unit.speedGoal, unit.id).toBeNull();
    }
  });

  it("starts speed goals at 15 WPM and raises them to 40 at the final exam", () => {
    const goals = UNIT_LIST.filter((u) => u.speedGoal !== null).map((u) => u.speedGoal as number);
    expect(goals[0]).toBe(15);
    expect(goals[goals.length - 1]).toBe(40);
    for (let i = 1; i < goals.length; i++) {
      expect(goals[i], `goal ${i}`).toBeGreaterThanOrEqual(goals[i - 1]);
      // "A few WPM" at a time: never a jump of more than 3.
      expect(goals[i] - goals[i - 1], `goal ${i}`).toBeLessThanOrEqual(3);
    }
  });
});

describe("unitMeta and unitsOfStage", () => {
  it("looks a unit up by id", () => {
    expect(unitMeta("home-fj")).toMatchObject({ stage: "home", number: 6, kind: "keys", newKeys: ["f", "j"] });
    expect(unitMeta("no-such-unit")).toBeUndefined();
  });

  it("lists a stage's units in course order", () => {
    expect(unitsOfStage("home").map((u) => u.id)).toEqual([
      "home-fj",
      "home-dk",
      "home-sl",
      "home-a-semicolon",
      "home-review",
      "home-gh",
      "home-checkpoint",
    ]);
  });
});

describe("nextUnitId", () => {
  const first = UNIT_DEFS[0].id;
  const second = UNIT_DEFS[1].id;
  const third = UNIT_DEFS[2].id;

  it("starts at the first unit", () => {
    expect(nextUnitId(new Set())).toBe(first);
  });

  it("gives the first unit in course order that is not completed", () => {
    expect(nextUnitId(new Set([first]))).toBe(second);
    // A gap comes before anything later that happens to be done.
    expect(nextUnitId(new Set([first, third]))).toBe(second);
    expect(nextUnitId(new Set(["home-fj"]))).toBe(first);
  });

  it("is null once every unit is completed", () => {
    expect(nextUnitId(new Set(UNIT_DEFS.map((u) => u.id)))).toBeNull();
  });
});

describe("knownKeysAfter", () => {
  it("knows only Space before any unit", () => {
    expect(knownKeysAfter([])).toEqual([" "]);
  });

  it("collects the characters of the completed units, plus Space", () => {
    expect(knownKeysAfter(["home-fj"])).toEqual(["f", "j", " "]);
    // Course order, whatever order the ids arrive in.
    expect(knownKeysAfter(new Set(["home-dk", "home-fj"]))).toEqual(["f", "j", "d", "k", " "]);
  });

  it("ignores ids it does not know and units that teach no character", () => {
    expect(knownKeysAfter(["keyboard-tour", "nope", "home-fj", "home-fj"])).toEqual(["f", "j", " "]);
  });

  it("knows all 94 characters and Space after the whole course", () => {
    const all = knownKeysAfter(UNIT_DEFS.map((u) => u.id));
    expect(all).toHaveLength(95);
    expect(new Set(all)).toEqual(new Set([...PRINTABLE, " "]));
  });
});

describe("firstUnitFor", () => {
  it("starts a new typist at the very beginning", () => {
    expect(firstUnitFor("new")).toBe("keyboard-tour");
    expect(firstUnitFor(null)).toBe("keyboard-tour");
  });

  it("starts someone relearning at the home position", () => {
    expect(firstUnitFor("relearner")).toBe("keyboard-home-position");
  });

  it("starts an experienced typist at the Fluency stage", () => {
    expect(firstUnitFor("experienced")).toBe(unitsOfStage("fluency")[0].id);
  });
});

describe("what client pages import", () => {
  const here = path.join(import.meta.dirname);
  const importsOf = (file: string): string[] =>
    [...readFileSync(path.join(here, file), "utf8").matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]);

  /** Modules small enough to ship to the browser with the course map. */
  const LIGHT = ["./types", "./stages", "./units", "./meta", "@/content/types", "@/store/progress"];

  it("keeps meta.ts, stages.ts, units.ts and index.ts free of heavy imports", () => {
    for (const file of ["meta.ts", "stages.ts", "units.ts", "index.ts"]) {
      for (const source of importsOf(file)) expect(LIGHT, `${file} imports ${source}`).toContain(source);
    }
  });

  it("does not import build.ts from meta.ts", () => {
    expect(importsOf("meta.ts")).not.toContain("./build");
  });

  it("re-exports stages and meta, and nothing that builds text", () => {
    expect(publicApi.STAGES).toBe(STAGES);
    expect(publicApi.UNIT_LIST).toBe(UNIT_LIST);
    expect(Object.keys(publicApi)).not.toContain("buildUnit");
  });
});
