import { describe, expect, it } from "vitest";
import { modeInfo } from "@/features/practice/catalog";
import { ACCURACY_BAR } from "@/features/stats/coach";
import { CLEAN_ACCURACY, DRILL_MODES, bandOf, chooseDrills, usualAccuracy, type TypistNumbers } from "./fast";

const DAY = "2026-12-29";
const NEXT = "2026-12-30";
const AFTER = "2026-12-31";

const typist = (over: Partial<TypistNumbers> = {}): TypistNumbers => ({ wpm: 64, accuracy: 97, slowPairs: ["ed", "ol"], ...over });
/** Every speed drill, or every steady drill, that this typist meets in twelve days. */
const met = (part: "speed" | "steady", numbers: TypistNumbers) =>
  new Set(Array.from({ length: 12 }, (_, i) => chooseDrills(`2026-12-${String(i + 1).padStart(2, "0")}`, numbers)[part].mode));

describe("bandOf", () => {
  it("picks the section of the plateau guide nearest to a speed", () => {
    // The guide speaks of about 40, 60, 80 and 100 WPM: halfway between two, the faster one begins.
    expect([20, 49.9, 50, 69.9, 70, 89.9, 90, 140].map(bandOf)).toEqual([40, 40, 60, 60, 80, 80, 100, 100]);
  });

  it("takes the middle road for someone whose speed is not known yet", () => {
    expect(bandOf(null)).toBe(60);
  });
});

describe("usualAccuracy", () => {
  const run = (accuracy: number, over = {}) => ({ accuracy, kind: "test", ...over });

  it("is the middle value of the last ten finished tests and practice runs", () => {
    expect(usualAccuracy([run(98), run(90), run(96)])).toBe(96);
    expect(usualAccuracy([run(98), run(94)])).toBe(96);
    // The eleventh is too long ago to count: ten times 97, then a bad one.
    expect(usualAccuracy([...Array.from({ length: 10 }, () => run(97)), run(20)])).toBe(97);
  });

  it("leaves out failed runs and other kinds, and is null without any", () => {
    expect(usualAccuracy([run(20, { failed: true }), run(30, { kind: "vim" }), run(96, { kind: "practice" })])).toBe(96);
    expect(usualAccuracy([])).toBeNull();
  });

  it("leaves out free writing, which has no accuracy", () => {
    const free = (mode: string, kind: string) => ({ ...run(100, { kind }), mode });
    expect(usualAccuracy([free("zen", "test"), free("practice-your-words", "practice"), run(91)])).toBe(91);
    expect(usualAccuracy([free("zen", "test")])).toBeNull();
  });
});

describe("chooseDrills", () => {
  it("is the same all day long, and another one the next day", () => {
    expect(chooseDrills(DAY, typist())).toEqual(chooseDrills(DAY, typist()));
    for (const wpm of [42, 64, 82, 104, null]) {
      for (const accuracy of [90, 97, null]) {
        for (const slowPairs of [[], ["ed"]]) {
          const [one, two] = [DAY, NEXT].map((day) => chooseDrills(day, { wpm, accuracy, slowPairs }));
          const name = (d: { mode: string; options: object }) => JSON.stringify([d.mode, d.options]);
          expect(name(one.speed), `speed at ${wpm}`).not.toBe(name(two.speed));
          expect(name(one.steady), `steady at ${wpm}`).not.toBe(name(two.steady));
        }
      }
    }
  });

  it("agrees with the plateau guide: common words and letter groups at 60, a bigger list at 80, bursts at 100", () => {
    expect(met("speed", typist({ wpm: 60 }))).toEqual(new Set(["top-words", "bigrams", "trigrams"]));
    expect(met("steady", typist({ wpm: 60 }))).toEqual(new Set(["read-ahead", "slow-pairs", "slow-steady"]));
    for (const day of [DAY, NEXT, AFTER]) {
      const { mode, options } = chooseDrills(day, typist({ wpm: 80 })).speed;
      expect(mode).toBe("top-words");
      expect(["1k", "5k", "10k"]).toContain(options.tier);
    }
    expect(met("speed", typist({ wpm: 100 }))).toEqual(new Set(["bursts", "top-words"]));
    expect(met("steady", typist({ wpm: 100 }))).toEqual(new Set(["slow-pairs", "slow-steady"]));
  });

  it("puts accuracy first below 95%, at any speed", () => {
    expect(CLEAN_ACCURACY).toBe(ACCURACY_BAR);
    for (const wpm of [42, 64, 82, 104]) {
      expect(met("steady", typist({ wpm, accuracy: 93.8 }))).toEqual(new Set(["must-correct", "slow-steady"]));
      expect(met("speed", typist({ wpm, accuracy: 93.8 }))).toEqual(new Set(["top-words", "bigrams"]));
    }
    // Rounded down, as on every result screen.
    expect(chooseDrills(DAY, typist({ accuracy: 93.8 })).steady.why).toContain("Your accuracy is about 93%");
    expect(met("steady", typist({ accuracy: 95 }))).not.toContain("must-correct");
  });

  it("does not offer the slowest pairs to someone who has none yet", () => {
    for (const wpm of [42, 64, 82, 104, null]) expect(met("steady", typist({ wpm, slowPairs: [] }))).not.toContain("slow-pairs");
  });

  it("says in one sentence why each one was chosen, with the learner's speed when it is known", () => {
    for (const wpm of [42, 64.4, 82, 104, null]) {
      for (const accuracy of [90, 97, null]) {
        for (const day of [DAY, NEXT, AFTER]) {
          for (const drill of Object.values(chooseDrills(day, typist({ wpm, accuracy })))) {
            expect(drill.why, drill.mode).toMatch(/^[A-Z][^.!?]*\.$/);
            expect(drill.why).not.toMatch(/null|NaN|undefined/);
          }
        }
      }
    }
    // Day 362 of the year after 1 January, 362 % 3 = 2: the third speed drill at 60.
    expect(chooseDrills(DAY, typist({ wpm: 64.4 })).speed.why).toBe(
      "At about 64 WPM it helps to practise common endings and groups of three letters, such as ing.",
    );
    expect(chooseDrills(DAY, typist({ wpm: null, accuracy: null })).speed.why).toBe(
      "It helps to practise common endings and groups of three letters, such as ing.",
    );
  });

  it("asks for about three minutes of each drill and two of text, at the learner's own speed", () => {
    const drills = chooseDrills(DAY, typist({ wpm: 70 }));
    // 3 minutes at 70 words a minute are 210 words.
    expect(drills.speed).toMatchObject({ minutes: 3, words: 210 });
    expect(drills.steady).toMatchObject({ minutes: 3, words: 210 });
    expect(drills.text).toMatchObject({ mode: "quotes", minutes: 2 });
    // Someone fast does not get a page without end, and an unknown speed counts as 60.
    expect(chooseDrills(DAY, typist({ wpm: 160 })).steady.words).toBe(360);
    expect(chooseDrills(DAY, typist({ wpm: null })).steady.words).toBe(180);
    // Ten bursts of ten words are two minutes with the breaths between them.
    const burst = [DAY, NEXT].map((day) => chooseDrills(day, typist({ wpm: 100 })).speed).find((d) => d.mode === "bursts");
    expect(burst).toMatchObject({ minutes: 2 });
  });

  it("gives a longer passage to those who type faster, so that it lasts about as long", () => {
    expect(chooseDrills(DAY, typist({ wpm: 45 })).text.options).toEqual({ length: "long" });
    expect(chooseDrills(DAY, typist({ wpm: 60 })).text.options).toEqual({ length: "epic" });
  });

  it("uses only modes and options of the practice pages", () => {
    for (const wpm of [42, 64, 82, 104, null]) {
      for (const accuracy of [90, 97]) {
        for (const day of [DAY, NEXT, AFTER]) {
          for (const drill of Object.values(chooseDrills(day, typist({ wpm, accuracy })))) {
            expect(DRILL_MODES).toContain(drill.mode);
            const info = modeInfo(drill.mode);
            expect(info, drill.mode).toBeDefined();
            for (const [id, value] of Object.entries(drill.options)) {
              const option = info!.options.find((o) => o.id === id);
              expect(option && "choices" in option && option.choices.map((c) => c.value), `${drill.mode} ${id}`).toContain(value);
            }
          }
        }
      }
    }
  });
});
