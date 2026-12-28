import { describe, expect, it } from "vitest";
import { unitMeta } from "@/content/curriculum";
import { LAYOUT_IDS } from "@/content/layouts";
import { ALPHABET_CHECKPOINT, showsEverything } from "@/features/practice/hub";
import { DEFAULT_SETTINGS, type Settings } from "@/store/settings";
import { ROWS, SECTIONS, rowApplies, rowById, rowsIn, visibleRows } from "./schema";

const keys = Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[];

describe("ROWS", () => {
  it("gives every row its own id and a known section", () => {
    const ids = ROWS.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    const sections = new Set<string>(SECTIONS.map((s) => s.id));
    for (const row of ROWS) expect(sections.has(row.section), row.id).toBe(true);
  });

  it("leaves no section empty", () => {
    for (const section of SECTIONS) expect(rowsIn(section.id).length, section.id).toBeGreaterThan(0);
  });

  it("has a row for every setting, with the control its value needs", () => {
    for (const key of keys) {
      if (key === "test") continue; // The test's own bar sets these.
      const row = rowById(key);
      const value = DEFAULT_SETTINGS[key];
      const expected =
        key === "theme" || key === "font" || key === "customTheme"
          ? "custom"
          : typeof value === "boolean"
            ? "toggle"
            : typeof value === "number"
              ? "range"
              : "choice";
      expect(row.kind, key).toBe(expected);
    }
  });

  it("explains every row in one short line", () => {
    for (const row of ROWS) {
      expect(row.label.length, row.id).toBeGreaterThan(2);
      expect(row.hint.length, row.id).toBeGreaterThan(10);
      expect(row.hint.length, row.id).toBeLessThanOrEqual(120);
      expect(row.hint.includes("\n"), row.id).toBe(false);
    }
  });

  it("promises only what the voice does: it reads the line for a new key", () => {
    // Only the "Meet the key" step speaks (src/features/learn/steps/MeetStep.tsx).
    const { hint } = rowById("voice");
    expect(hint).not.toMatch(/\b(each|every|all)\b/i);
    expect(hint).toMatch(/new key/i);
  });

  it("says when the practice page shows every mode: after the alphabet checkpoint, not key by key", () => {
    const { hint } = rowById("showAllPractice");
    expect(hint).toBe("The practice page shows every mode once you pass the alphabet checkpoint. Turn on to see them all now.");
    expect(hint).not.toMatch(/as you learn keys/);
    expect(hint).not.toMatch(/lock/i);

    // The rule the sentence describes (src/features/practice/hub.ts): learning keys opens nothing by
    // itself, the unit named "Alphabet checkpoint" opens everything at once, and so does the switch.
    expect(unitMeta(ALPHABET_CHECKPOINT)?.title).toBe("Alphabet checkpoint");
    const learner = { profile: null, showAll: false };
    expect(showsEverything({ ...learner, completed: ["home-fj", "home-dk", "top-checkpoint"] })).toBe(false);
    expect(showsEverything({ ...learner, completed: [ALPHABET_CHECKPOINT] })).toBe(true);
    expect(showsEverything({ ...learner, completed: [], showAll: true })).toBe(true);
  });

  it("lists the default among each choice's options, with no option twice", () => {
    for (const row of ROWS) {
      if (row.kind !== "choice") continue;
      const values = row.options.map((o) => o.value);
      expect(new Set(values).size, row.id).toBe(values.length);
      expect(values, row.id).toContain(DEFAULT_SETTINGS[row.id]);
    }
  });

  it("offers the six layouts in the layout picker's order", () => {
    const row = rowById("layout");
    expect(row.kind === "choice" && row.options.map((o) => o.value)).toEqual([...LAYOUT_IDS]);
    expect(LAYOUT_IDS).toHaveLength(6);
  });

  it("tells a learner with an Apple UK keyboard which QWERTY is theirs", () => {
    // Apple's UK keyboard has " and @ where the US one has them; "QWERTY (UK)" is the one of Windows, Linux and ChromeOS.
    expect(rowById("layout").hint).toBe("The layout you want to learn and type in. On an Apple UK keyboard, choose QWERTY.");
    expect(visibleRows("uk").has("layout")).toBe(true);
    expect(visibleRows("british").has("layout")).toBe(true);
  });

  it("leaves out what makes no sense for a UK keyboard: the swapped letters, and a choice of shape", () => {
    const ids = (layout: Settings["layout"]) => ROWS.filter((row) => !rowApplies(row.id, { ...DEFAULT_SETTINGS, layout })).map((r) => r.id);
    expect(ids("qwerty-uk")).toEqual(["emulateLayout", "shape"]);
    for (const layout of LAYOUT_IDS) if (layout !== "qwerty-uk") expect(ids(layout), layout).toEqual([]);
  });

  it("explains each difficulty and each mistake rule in a line of its own", () => {
    for (const id of ["difficulty", "onError", "lessonOnError", "backspace"] as const) {
      const row = rowById(id);
      expect(row.kind).toBe("choice");
      if (row.kind === "choice") for (const o of row.options) expect(o.hint?.length ?? 0, `${id}:${o.value}`).toBeGreaterThan(10);
    }
  });

  it("keeps each slider's limits around its starting value", () => {
    const limits: Record<string, [number, number]> = {};
    for (const row of ROWS) if (row.kind === "range") limits[row.id] = [row.min, row.max];
    expect(limits).toEqual({
      fontSize: [1, 3],
      volume: [0, 1],
      targetWpm: [10, 150],
      dailyGoalMinutes: [5, 60],
    });
    for (const row of ROWS) {
      if (row.kind !== "range") continue;
      const value = DEFAULT_SETTINGS[row.id];
      expect(value >= row.min && value <= row.max, row.id).toBe(true);
    }
  });

  it("has the data tools and the reset", () => {
    expect(rowsIn("data").map((r) => r.id)).toEqual(["storage", "sync", "backup", "restore", "csv", "persist", "erase"]);
    expect(rowsIn("reset").map((r) => r.id)).toEqual(["reset"]);
  });
});

describe("visibleRows", () => {
  it("shows every row when the search box is empty", () => {
    expect(visibleRows("").size).toBe(ROWS.length);
    expect(visibleRows("  ").size).toBe(ROWS.length);
  });

  it("finds rows by their name", () => {
    expect([...visibleRows("caret")].sort()).toEqual(["caret", "smoothCaret"]);
    expect(visibleRows("blind").has("blind")).toBe(true);
  });

  it("finds a whole section by its title", () => {
    const found = visibleRows("goals");
    for (const row of rowsIn("goals")) expect(found.has(row.id), row.id).toBe(true);
  });

  it("finds a row by one of its choices", () => {
    expect(visibleRows("dvorak").has("layout")).toBe(true);
    expect(visibleRows("typewriter").has("sound")).toBe(true);
  });

  it("finds the backup tools", () => {
    const found = visibleRows("backup");
    expect(found.has("backup")).toBe(true);
    expect(found.has("restore")).toBe(true);
  });

  it("shows nothing when nothing matches", () => {
    expect(visibleRows("zzzz").size).toBe(0);
  });
});
