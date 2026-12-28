import { describe, expect, it } from "vitest";
import { fingerFor, handFor, instructionFor, instructionForCode, locate, reachFor, reachForCode } from "@/content/keyboard";
import { CLUSTER_KEY_BY_CODE, HOME_CODES, KEYS, KEY_BY_CODE, NAV_KEYS, NUMPAD_KEYS, fingerOfCode } from "@/content/keys";
import { qwerty } from "@/content/layouts";
import { STAGE_WORDS } from "@/content/phrases";
import { FINGERS, PRINTABLE } from "@/content/types";
import type { Token } from "@/engine/types";
import { matchesGoal, parseMarked } from "@/features/editor-sim/marked";
import { buildAllUnits, buildUnit, estimateMinutes } from "./build";
import { UNIT_LIST } from "./meta";
import { HAND_WRITTEN } from "./texts";
import type { Block, CheckStep, EditorStep, PressStep, ReadStep, Step, TypeStep, Unit } from "./types";

const units = buildAllUnits();
const byId = new Map(units.map((u) => [u.id, u]));
const unit = (id: string): Unit => byId.get(id) as Unit;

const allSteps = units.flatMap((u) => u.steps.map((step) => ({ unit: u, step })));
const stepsOf = <K extends Step["kind"]>(u: Unit, kind: K) =>
  u.steps.filter((s): s is Extract<Step, { kind: K }> => s.kind === kind);
const typeSteps = (u: Unit): TypeStep[] => stepsOf(u, "type");

/** Characters of the words themselves; spaces and Enter between them are not counted. */
const textLength = (tokens: readonly Token[]) => tokens.reduce((n, t) => n + t.text.length, 0);
const isPromptDrill = (tokens: readonly Token[]) => tokens.every((t) => t.text.length === 1);

/** Number-pad key for a character typed on it, the way the lesson player resolves it. */
const PAD_CODE = new Map<string, string>([
  ...NUMPAD_KEYS.filter((k) => k.label.length === 1).map((k) => [k.label, k.code] as const),
  ["\n", "NumpadEnter"],
]);

const SPECIAL_KEYS_IN_THE_PLAN = [
  "ShiftLeft",
  "ShiftRight",
  "Space",
  "Enter",
  "Backspace",
  "Tab",
  "CapsLock",
  "Delete",
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Home",
  "End",
  "Escape",
];

describe("the built course", () => {
  it("builds all 81 units in course order", () => {
    expect(units.map((u) => u.id)).toEqual(UNIT_LIST.map((u) => u.id));
    expect(units).toHaveLength(81);
  });

  it("copies each unit's details from its definition", () => {
    for (const meta of UNIT_LIST) {
      const { steps, knownKeys, uk, ...rest } = unit(meta.id);
      expect(rest).toEqual(meta);
      expect(uk).not.toEqual([]);
      expect(steps.length).toBeGreaterThan(0);
      expect(knownKeys.length).toBeGreaterThanOrEqual(meta.newKeys.length);
    }
  });

  it("builds one unit on its own exactly as it appears in the whole course", () => {
    for (const id of ["keyboard-tour", "home-fj", "top-review-1", "caps-left-shift", "symbols-checkpoint", "mastery-final-exam"]) {
      expect(buildUnit(id)).toEqual(unit(id));
    }
    expect(() => buildUnit("no-such-unit")).toThrow();
  });

  it("gives identical output when built twice", () => {
    expect(buildAllUnits()).toEqual(units);
    expect(JSON.stringify(buildAllUnits())).toBe(JSON.stringify(units));
  });

  it("is plain data that survives being sent to the browser as JSON", () => {
    expect(JSON.parse(JSON.stringify(units))).toEqual(units);
  });

  it("adds each unit's new keys to everything known before it", () => {
    let known: string[] = [];
    for (const u of units) {
      known = [...known, ...u.newKeys];
      expect(u.knownKeys, u.id).toEqual(known);
    }
    expect(new Set(known)).toEqual(new Set(PRINTABLE));
  });

  it("has at least 450 steps, and at least 3 in every unit", () => {
    expect(allSteps.length).toBeGreaterThanOrEqual(450);
    for (const u of units) expect(u.steps.length, u.id).toBeGreaterThanOrEqual(3);
  });

  it("numbers steps <unitId>.<n>, unique across the course", () => {
    const seen = new Set<string>();
    for (const u of units) {
      u.steps.forEach((step, i) => {
        expect(step.id).toBe(`${u.id}.${i + 1}`);
        expect(seen.has(step.id), step.id).toBe(false);
        seen.add(step.id);
      });
    }
  });

  it("gives every step a short title and a plain instruction", () => {
    for (const { step } of allSteps) {
      expect(step.title.length, step.id).toBeGreaterThan(1);
      expect(step.title.length, step.id).toBeLessThanOrEqual(48);
      expect(step.instruction.length, step.id).toBeGreaterThan(10);
      expect(step.instruction.length, step.id).toBeLessThanOrEqual(230);
      expect(step.instruction, step.id).toMatch(/[.!?)]$/);
      // No emoji, and nothing left over from a template.
      expect(step.title + step.instruction, step.id).not.toMatch(/undefined|NaN|\{[a-z]+\}|[\u{1F300}-\u{1FAFF}]/u);
    }
  });

  it("estimates each unit's length close to the minutes on the course map", () => {
    for (const u of units) {
      const estimate = estimateMinutes(u);
      // Within 30%, or two minutes for the short ones.
      const slack = Math.max(2, estimate * 0.3);
      expect(Math.abs(u.minutes - estimate), `${u.id}: says ${u.minutes}, estimated ${estimate.toFixed(1)}`).toBeLessThanOrEqual(slack);
    }
  });
});

describe("what gets typed", () => {
  it("never asks for a character that has not been taught", () => {
    for (const u of units) {
      const known = new Set(u.knownKeys);
      for (const step of u.steps) {
        if (step.kind !== "type" && step.kind !== "check") continue;
        for (const token of step.tokens) {
          for (const ch of token.text) expect(known.has(ch), `${step.id} "${token.text}" uses "${ch}"`).toBe(true);
        }
      }
    }
  });

  it("makes tokens the engine can use: no whitespace inside, a separator after each but the last", () => {
    for (const { step } of allSteps) {
      if (step.kind !== "type" && step.kind !== "check") continue;
      expect(step.tokens.length, step.id).toBeGreaterThan(0);
      step.tokens.forEach((token, i) => {
        expect(token.text, step.id).toMatch(/^\S+$/);
        const last = i === step.tokens.length - 1;
        if (last) expect(token.sep, step.id).toBe("");
        else expect([" ", "\n"], step.id).toContain(token.sep);
      });
    }
  });

  it("uses Enter only where the instruction says so", () => {
    for (const { step } of allSteps) {
      if (step.kind !== "type") continue;
      if (step.tokens.some((t) => t.sep === "\n")) expect(step.instruction, step.id).toMatch(/Enter/);
    }
  });

  it("gives every type step at least 40 characters (20 for single-key prompts)", () => {
    for (const { step } of allSteps) {
      if (step.kind !== "type") continue;
      const least = isPromptDrill(step.tokens) ? 20 : 40;
      expect(textLength(step.tokens), `${step.id} ${step.title}`).toBeGreaterThanOrEqual(least);
    }
  });

  it("shows 2 lines for drills and 3 for text", () => {
    const drills = new Set<TypeStep["purpose"]>(["warmup", "reach", "hintsOff", "tellApart", "mixed", "words", "drill"]);
    for (const { step } of allSteps) {
      if (step.kind !== "type") continue;
      expect(step.lines, `${step.id} ${step.purpose}`).toBe(drills.has(step.purpose) ? 2 : 3);
    }
  });

  it("hides the keyboard for quizzes, tests, warm-ups and hints-off drills", () => {
    for (const { step } of allSteps) {
      if (step.kind !== "type") continue;
      if (["quiz", "test", "warmup", "hintsOff"].includes(step.purpose)) expect(step.hint, step.id).toBe("hidden");
      if (step.scored && step.seconds !== undefined) expect(step.hint, step.id).toBe("hidden");
    }
  });

  it("shows full hints only for the first practice of a new key", () => {
    for (const { unit: u, step } of allSteps) {
      if (step.kind !== "type" || step.hint !== "full") continue;
      expect(step.focus.length, step.id).toBeGreaterThan(0);
      if (u.newKeys.length > 0) for (const key of step.focus) expect(u.newKeys, step.id).toContain(key);
    }
    // Every other step is hidden or follows the learner's own progress.
    for (const { step } of allSteps) {
      if (step.kind === "type") expect(["full", "auto", "hidden"], step.id).toContain(step.hint);
    }
  });

  it("stops on a wrong letter in drills on new keys, and carries on in sentences, quizzes and tests", () => {
    for (const { step } of allSteps) {
      if (step.kind !== "type") continue;
      if (["reach", "hintsOff", "tellApart", "mixed"].includes(step.purpose)) expect(step.onError, step.id).toBe("stopLetter");
      if (["sentences", "quiz", "test", "text", "code"].includes(step.purpose)) expect(step.onError, step.id).toBe("continue");
    }
  });

  it("names characters the step really contains as its focus", () => {
    for (const { unit: u, step } of allSteps) {
      if (step.kind !== "type") continue;
      const typed = new Set(step.tokens.flatMap((t) => [...t.text]));
      for (const key of step.focus) {
        expect(u.knownKeys, step.id).toContain(key);
        if (["reach", "hintsOff", "tellApart"].includes(step.purpose)) expect(typed.has(key), `${step.id} ${key}`).toBe(true);
      }
    }
  });

  it("gives timed steps more text than anyone can finish", () => {
    const timed = allSteps.filter(({ step }) => step.kind === "type" && step.seconds !== undefined);
    expect(timed.length).toBeGreaterThanOrEqual(10);
    for (const { step } of timed) {
      const s = step as TypeStep;
      // 10 characters a second is 120 WPM.
      expect(textLength(s.tokens), s.id).toBeGreaterThanOrEqual((s.seconds as number) * 10);
      expect(s.scored, s.id).toBe(true);
    }
  });
});

describe("stage 0: know your keyboard", () => {
  const stage = units.filter((u) => u.stage === "keyboard");

  it("has five untimed, unscored units that teach no character", () => {
    expect(stage).toHaveLength(5);
    for (const u of stage) {
      expect(u.kind).toBe("intro");
      expect(u.newKeys).toEqual([]);
      for (const step of u.steps) {
        expect(["read", "press", "place", "finger"], step.id).toContain(step.kind);
      }
    }
  });

  it("has nothing scored and nothing timed", () => {
    for (const u of stage) {
      expect(u.speedGoal, u.id).toBeNull();
      expect(typeSteps(u), u.id).toEqual([]);
      expect(stepsOf(u, "check"), u.id).toEqual([]);
      expect(JSON.stringify(u.steps), u.id).not.toMatch(/"scored":true|"seconds":/);
    }
  });

  it("opens with the hands-on script: nothing timed, bumps, F, J, home row, eyes up, find home again, blank keyboard", () => {
    const steps = unit("keyboard-tour").steps;
    const first = steps[0] as ReadStep;
    expect(first.kind).toBe("read");
    expect(JSON.stringify(first.blocks)).toMatch(/Nothing here is timed/);

    const kinds = steps.slice(0, 10).map((s) => s.kind);
    expect(kinds).toEqual(["read", "read", "press", "press", "read", "press", "read", "press", "press", "place"]);

    expect(JSON.stringify(steps[1])).toMatch(/bump/);
    expect((steps[2] as PressStep).codes).toEqual(["KeyF"]);
    expect(steps[2].instruction).toBe("Rest your left index finger on F and press it.");
    expect((steps[3] as PressStep).codes).toEqual(["KeyJ"]);
    expect(steps[3].instruction).toBe("Rest your right index finger on J and press it.");
    expect(JSON.stringify(steps[4])).toMatch(/Every finger starts here and returns here/);
    expect(JSON.stringify(steps[4])).toMatch(/thumbs rest on Space/i);
    // Every home key and the space bar, each pressed as its finger lights up.
    expect(new Set((steps[5] as PressStep).codes)).toEqual(new Set([...HOME_CODES, "Space"]));
    expect(steps[6].instruction).toBe("Now look at the screen, not your hands.");
    // Lift, shake, find home by the bumps: three times.
    expect((steps[8] as PressStep).codes).toEqual(["KeyF", "KeyJ", "KeyF", "KeyJ", "KeyF", "KeyJ"]);
    expect(steps[8].instruction).toMatch(/three times/);
    expect(steps[9]).toMatchObject({ kind: "place", keys: ["f", "j"] });
  });

  it("asks for all eight home keys and their fingers on a blank keyboard, twice", () => {
    const home = [..."asdfjkl;"].sort();
    const rounds = (kind: "place" | "finger") =>
      stage.flatMap((u) => stepsOf(u, kind)).filter((s) => [...s.keys].sort().join("") === home.join(""));
    expect(rounds("place").length).toBeGreaterThanOrEqual(2);
    expect(rounds("finger").length).toBeGreaterThanOrEqual(2);
  });

  it("has the learner press Space, Enter and Backspace", () => {
    const pressed = new Set(stepsOf(unit("keyboard-space-enter-backspace"), "press").flatMap((s) => s.codes));
    for (const code of ["Space", "Enter", "Backspace"]) expect(pressed.has(code), code).toBe(true);
  });

  it("covers posture: sitting, wrists, screen height, eyes on the screen, short sessions and breaks", () => {
    const words = JSON.stringify(unit("keyboard-posture").steps).toLowerCase();
    for (const topic of ["feet", "wrists", "eye level", "eyes", "minutes a day", "break"]) {
      expect(words, topic).toContain(topic);
    }
  });
});

describe("key units", () => {
  const keyUnits = units.filter((u) => u.kind === "keys");

  it("covers the letter rows, punctuation, numbers, symbols and the number pad", () => {
    // 5 + 5 + 5 letter units, 3 punctuation, 5 numbers, 7 symbols, 3 number pad = 33.
    expect(keyUnits).toHaveLength(33);
  });

  it("contains a meet step for every key it teaches and ends with their key check", () => {
    for (const u of keyUnits) {
      const meets = stepsOf(u, "meet").map((s) => s.key);
      const last = u.steps[u.steps.length - 1];
      expect(last.kind, u.id).toBe("check");
      const check = last as CheckStep;
      expect(meets.length, u.id).toBeGreaterThan(0);
      expect(check.keys, u.id).toEqual(meets);
      if (u.stage !== "numpad") expect(check.keys, u.id).toEqual(u.newKeys);
      expect(stepsOf(u, "check"), u.id).toHaveLength(1);
    }
  });

  it("gives every key in a check step a finger and a reach instruction in keyboard.ts", () => {
    for (const u of keyUnits) {
      for (const key of (u.steps[u.steps.length - 1] as CheckStep).keys) {
        if (u.stage === "numpad") {
          const code = PAD_CODE.get(key) as string;
          expect(code, `${u.id} ${JSON.stringify(key)}`).toBeDefined();
          expect(fingerOfCode(code), code).not.toBeNull();
          expect(instructionForCode(qwerty, code).length, code).toBeGreaterThan(10);
          expect(reachForCode(qwerty, code).text.length, code).toBeGreaterThan(3);
        } else {
          expect(fingerFor(qwerty, key), `${u.id} ${key}`).not.toBeNull();
          expect(instructionFor(qwerty, key).length, key).toBeGreaterThan(10);
          expect(reachFor(qwerty, key).text.length, key).toBeGreaterThan(3);
        }
      }
    }
  });

  it("starts with a warm-up that uses only keys from earlier units", () => {
    for (const u of keyUnits) {
      const before = new Set(u.knownKeys.filter((k) => !u.newKeys.includes(k)));
      const first = u.stage === "numpad" ? u.steps.find((s) => s.kind !== "read") : u.steps[0];
      expect(first?.title, u.id).toBe("Warm-up");
      if (first?.kind === "type") {
        expect(first.purpose, u.id).toBe("warmup");
        for (const token of first.tokens) for (const ch of token.text) expect(before.has(ch), `${u.id} ${token.text}`).toBe(true);
      } else {
        expect(first?.kind, u.id).toBe("press");
      }
    }
  });

  it("runs the whole script for every key outside the number pad", () => {
    for (const u of keyUnits.filter((k) => k.stage !== "numpad")) {
      const purposes = typeSteps(u).map((s) => s.purpose);
      for (const key of u.newKeys) {
        const about = typeSteps(u).filter((s) => s.focus.length === 1 && s.focus[0] === key).map((s) => s.purpose);
        expect(about.slice(0, 2), `${u.id} ${key}`).toEqual(["reach", "hintsOff"]);
      }
      // Only the very first key of the course has nothing to be told apart from.
      const apart = purposes.filter((p) => p === "tellApart").length;
      expect(apart, u.id).toBe(u.id === "home-fj" ? 1 : u.newKeys.length);
      expect(purposes.slice(-3), u.id).toEqual(["mixed", "words", "phrases"]);
    }
  });

  it("presses each new key roughly 60 times in a two-key unit", () => {
    for (const u of keyUnits.filter((k) => k.newKeys.length === 2)) {
      for (const key of u.newKeys) {
        let presses = stepsOf(u, "meet").filter((s) => s.key === key).reduce((n, s) => n + s.presses, 0);
        for (const step of u.steps) {
          if (step.kind !== "type" && step.kind !== "check") continue;
          for (const token of step.tokens) for (const ch of token.text) if (ch === key) presses += 1;
        }
        expect(presses, `${u.id} ${key}`).toBeGreaterThanOrEqual(45);
        // On the home row there is little else to type yet, so the new keys fill every drill.
        expect(presses, `${u.id} ${key}`).toBeLessThanOrEqual(u.stage === "home" ? 160 : 100);
      }
    }
  });

  it("brings letters and digits two at a time, the same finger on each hand", () => {
    const pairs = keyUnits.filter((u) => ["home", "top", "bottom", "numbers"].includes(u.stage));
    expect(pairs).toHaveLength(20);
    for (const u of pairs) {
      expect(u.newKeys, u.id).toHaveLength(2);
      const [a, b] = u.newKeys.map((k) => fingerFor(qwerty, k) as string);
      expect(a.split("-")[1], u.id).toBe(b.split("-")[1]);
      expect(a.split("-")[0], u.id).not.toBe(b.split("-")[0]);
    }
  });

  it("teaches the characters named in each symbol and number unit", () => {
    const want: Record<string, string> = {
      "numbers-47": "47",
      "numbers-56": "56",
      "numbers-38": "38",
      "numbers-29": "29",
      "numbers-10": "10",
      "symbols-at-hash-dollar": "@#$",
      "symbols-percent-caret-ampersand-star": "%^&*",
      "symbols-round-brackets": "()",
      "symbols-underscore-equals-plus": "_=+",
      "symbols-square-curly-brackets": "[]{}",
      "symbols-backslash-pipe-backtick-tilde": "\\|`~",
      "symbols-angle-brackets": "<>",
      "caps-question-colon": "?:",
      "caps-apostrophe-quote": "'\"",
      "caps-hyphen-exclamation": "-!",
    };
    for (const [id, keys] of Object.entries(want)) expect(unit(id).newKeys, id).toEqual([...keys]);
  });

  it("uses real words as soon as the known keys can spell them", () => {
    const real = new Set(STAGE_WORDS.flatMap((s) => s.words));
    const letterUnits = keyUnits.filter((u) => ["home", "top", "bottom"].includes(u.stage));
    // From "a ;" on there are real words; the three units before it have no vowel to spell with.
    for (const u of letterUnits.slice(3)) {
      const words = typeSteps(u).find((s) => s.purpose === "words") as TypeStep;
      expect(words.title, u.id).toBe("Real words");
      for (const token of words.tokens) {
        // A new punctuation key is hung on a word ("sad;", "us,", "and/or").
        for (const word of token.text.replace(/[;,.]$/, "").split("/")) expect(real.has(word), `${u.id} ${token.text}`).toBe(true);
      }
    }
    for (const u of letterUnits.slice(0, 3)) {
      expect((typeSteps(u).find((s) => s.purpose === "words") as TypeStep).title, u.id).toBe("Key groups");
    }
  });

  it("writes numbers a learner would really see in the number units' phrases", () => {
    for (const u of keyUnits.filter((k) => k.stage === "numbers")) {
      const phrases = typeSteps(u).find((s) => s.purpose === "phrases") as TypeStep;
      const digits = new Set(u.knownKeys.filter((k) => /\d/.test(k)));
      const numbers = phrases.tokens.map((t) => t.text.replace(/,$/, "")).filter((t) => /^\d+$/.test(t));
      expect(numbers.length, u.id).toBeGreaterThanOrEqual(4);
      for (const n of numbers) {
        // No "1 apples" or "floor 0", no leading zero, and only digits taught so far.
        expect(["0", "1"], `${u.id} ${n}`).not.toContain(n);
        expect(n, u.id).not.toMatch(/^0\d/);
        for (const d of n) expect(digits.has(d), `${u.id} ${n}`).toBe(true);
      }
      expect(numbers.some((n) => u.newKeys.some((k) => n.includes(k))), u.id).toBe(true);
    }
  });

  it("keeps the numbers stage free of symbols that come later", () => {
    for (const u of units.filter((x) => x.stage === "numbers")) {
      const typed = typeSteps(u).flatMap((s) => s.tokens.map((t) => t.text)).join("");
      expect(typed, u.id).not.toMatch(/[$%@#^&*()_=+[\]{}\\|`~<>]/);
    }
  });
});

describe("the number pad", () => {
  const pad = units.filter((u) => u.stage === "numpad");

  it("teaches every key of the pad except Num Lock", () => {
    const met = new Set(pad.flatMap((u) => stepsOf(u, "meet").map((s) => PAD_CODE.get(s.key))));
    for (const key of NUMPAD_KEYS) {
      if (key.code === "NumLock") continue;
      expect(met.has(key.code), key.code).toBe(true);
    }
  });

  it("opens by explaining the pad's home row: 4 5 6, the bump on 5, right hand only", () => {
    const first = pad[0].steps[0] as ReadStep;
    expect(first.kind).toBe("read");
    const words = JSON.stringify(first.blocks);
    expect(words).toMatch(/bump/);
    expect(words).toMatch(/right hand/i);
    expect(words).toMatch(/Numpad4/);
  });

  it("says in every typing instruction that the step is meant for the number pad", () => {
    for (const u of pad) {
      for (const step of typeSteps(u)) {
        expect(step.instruction, step.id).toMatch(/number pad/);
        for (const token of step.tokens) expect(token.text, step.id).toMatch(/^[0-9.+\-*/]+$/);
      }
    }
  });

  it("types only pad keys that have been met so far", () => {
    const met = new Set<string>();
    for (const u of pad) {
      for (const step of u.steps) {
        if (step.kind === "meet") met.add(step.key);
        if (step.kind !== "type" && step.kind !== "check") continue;
        for (const token of step.tokens) for (const ch of token.text) expect(met.has(ch), `${step.id} ${token.text}`).toBe(true);
      }
    }
  });
});

describe("reviews and checkpoints", () => {
  it("reviews with a warm-up, mixed keys, words, text, a place and finger round and a scored quiz", () => {
    const reviews = units.filter((u) => u.kind === "review");
    expect(reviews.map((u) => u.id)).toEqual([
      "home-review",
      "top-review-1",
      "top-review-2",
      "bottom-review",
      "bottom-pangrams",
      "caps-review",
    ]);
    for (const u of reviews) {
      const purposes = typeSteps(u).map((s) => s.purpose);
      for (const p of ["warmup", "mixed", "words", "quiz"]) expect(purposes, `${u.id} ${p}`).toContain(p);
      expect(purposes.some((p) => p === "phrases" || p === "sentences"), u.id).toBe(true);
      expect(stepsOf(u, "place").length, u.id).toBeGreaterThanOrEqual(1);
      expect(stepsOf(u, "finger").length, u.id).toBeGreaterThanOrEqual(1);
      const last = u.steps[u.steps.length - 1] as TypeStep;
      expect(last).toMatchObject({ kind: "type", purpose: "quiz", scored: true, hint: "hidden" });
    }
  });

  it("checks with a read step, a place and finger round, a longer scored text and a timed scored test", () => {
    const checkpoints = units.filter((u) => u.kind === "checkpoint");
    expect(checkpoints.map((u) => u.id)).toEqual([
      "home-checkpoint",
      "top-checkpoint",
      "bottom-checkpoint",
      "caps-checkpoint",
      "fluency-checkpoint",
      "numbers-checkpoint",
      "symbols-checkpoint",
      "code-checkpoint",
      "numpad-checkpoint",
      "mastery-final-exam",
    ]);
    const seconds: Record<string, number> = { "fluency-checkpoint": 120, "mastery-final-exam": 180 };
    for (const u of checkpoints) {
      expect(u.steps[0].kind, u.id).toBe("read");
      expect(stepsOf(u, "place"), u.id).toHaveLength(1);
      expect(stepsOf(u, "finger"), u.id).toHaveLength(1);
      const text = typeSteps(u).filter((s) => s.scored && s.seconds === undefined);
      expect(text.length, u.id).toBeGreaterThanOrEqual(1);
      expect(textLength(text[0].tokens), u.id).toBeGreaterThanOrEqual(200);
      const timed = typeSteps(u).filter((s) => s.seconds !== undefined);
      expect(timed, u.id).toHaveLength(1);
      expect(timed[0]).toMatchObject({ purpose: "test", scored: true, hint: "hidden", onError: "continue" });
      expect(timed[0].seconds, u.id).toBe(seconds[u.id] ?? 60);
      expect(u.steps[u.steps.length - 1], u.id).toBe(timed[0]);
    }
  });

  it("asks for every key so far on a blank keyboard at the three letter-row checkpoints", () => {
    const expected: Record<string, number> = { "home-checkpoint": 10, "top-checkpoint": 20, "bottom-checkpoint": 30 };
    for (const [id, count] of Object.entries(expected)) {
      const u = unit(id);
      expect(new Set(stepsOf(u, "place")[0].keys), id).toEqual(new Set(u.knownKeys));
      expect(new Set(stepsOf(u, "finger")[0].keys), id).toEqual(new Set(u.knownKeys));
      expect(u.knownKeys, id).toHaveLength(count);
    }
  });

  it("only asks the learner to place or pick fingers for keys already taught", () => {
    for (const u of units) {
      if (u.stage === "keyboard") continue;
      const known = new Set(u.knownKeys);
      for (const step of [...stepsOf(u, "place"), ...stepsOf(u, "finger")]) {
        expect(step.keys.length, step.id).toBeGreaterThan(0);
        expect(new Set(step.keys).size, step.id).toBe(step.keys.length);
        for (const key of step.keys) {
          if (u.stage === "numpad") expect(PAD_CODE.has(key), `${step.id} ${key}`).toBe(true);
          else expect(known.has(key), `${step.id} ${key}`).toBe(true);
        }
      }
    }
  });

  it("uses every letter in the alphabet checkpoint and the pangram unit", () => {
    for (const id of ["bottom-checkpoint", "bottom-pangrams"]) {
      const typed = new Set(typeSteps(unit(id)).flatMap((s) => s.tokens.flatMap((t) => [...t.text])));
      for (const ch of "abcdefghijklmnopqrstuvwxyz") expect(typed.has(ch), `${id} ${ch}`).toBe(true);
    }
  });
});

describe("capitals", () => {
  const left = unit("caps-left-shift");
  const right = unit("caps-right-shift");

  it("teaches right-hand capitals with left Shift and left-hand capitals with right Shift", () => {
    // 11 letters under the right hand, 15 under the left.
    expect(left.newKeys).toHaveLength(11);
    expect(right.newKeys).toHaveLength(15);
    for (const ch of left.newKeys) {
      expect(ch).toMatch(/^[A-Z]$/);
      expect(handFor(qwerty, ch), ch).toBe("right");
    }
    for (const ch of right.newKeys) {
      expect(ch).toMatch(/^[A-Z]$/);
      expect(handFor(qwerty, ch), ch).toBe("left");
    }
  });

  it("explains the opposite-hand rule, has the Shift key pressed, then checks Shift in every typing step", () => {
    for (const [u, code] of [
      [left, "ShiftLeft"],
      [right, "ShiftRight"],
    ] as const) {
      expect(u.steps[0].kind, u.id).toBe("read");
      expect(JSON.stringify(stepsOf(u, "read")).toLowerCase(), u.id).toMatch(/opposite hand|other hand/);
      expect(stepsOf(u, "press").flatMap((s) => s.codes), u.id).toContain(code);
      const typing = typeSteps(u);
      expect(typing.length, u.id).toBeGreaterThanOrEqual(4);
      for (const step of typing) expect(step.shiftCheck, step.id).toBe(true);
      // Single capitals, then capitalised words, then sentences.
      const firstSentence = typing.findIndex((s) => s.purpose === "sentences");
      const firstWords = typing.findIndex((s) => s.purpose === "words");
      expect(firstWords).toBeGreaterThan(0);
      expect(firstSentence).toBeGreaterThan(firstWords);
      expect(typing[0].tokens.every((t) => t.text.length <= 4), u.id).toBe(true);
    }
  });

  it("practises every new capital in its unit", () => {
    for (const u of [left, right]) {
      const typed = new Set(typeSteps(u).flatMap((s) => s.tokens.flatMap((t) => [...t.text])));
      for (const ch of u.newKeys) expect(typed.has(ch), `${u.id} ${ch}`).toBe(true);
    }
  });

  it("types every new capital at least 25 times in its unit, 21 of them with the keyboard picture hidden", () => {
    for (const u of [left, right]) {
      const drills = typeSteps(u).filter((s) => s.purpose === "hintsOff");
      expect(drills, u.id).toHaveLength(3);
      for (const ch of u.newKeys) {
        const count = (steps: TypeStep[]) => steps.reduce((n, s) => n + s.tokens.reduce((m, t) => m + t.text.split(ch).length - 1, 0), 0);
        // Only presses made without the picture count towards the Fluency light: 3 drills of 7 are 21.
        expect(count(drills), `${u.id} ${ch} in the drills`).toBe(21);
        // With at least 2 in "Small and capital" and 2 names: 21 + 2 + 2 = 25.
        expect(count(typeSteps(u)), `${u.id} ${ch}`).toBeGreaterThanOrEqual(25);
      }
    }
  });

  it("brings every capital back three times in a drill of its own, in two later units", () => {
    for (const id of ["caps-sentences", "caps-review"]) {
      const [drill] = typeSteps(unit(id)).filter((s) => s.title === "Every capital letter");
      const typed = drill.tokens.map((t) => t.text);
      // 26 capitals, 3 times each: 78 prompts.
      expect(typed, id).toHaveLength(78);
      for (const ch of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") expect(typed.filter((t) => t === ch), `${id} ${ch}`).toHaveLength(3);
      // Names for every capital follow in "Switching sides".
      if (id === "caps-sentences") {
        const [names] = typeSteps(unit(id)).filter((s) => s.title === "Switching sides");
        const initials = new Set(names.tokens.map((t) => t.text[0]));
        expect(initials.size).toBe(26);
      }
    }
  });

  it("checks the Shift key wherever capitals are the point", () => {
    for (const id of ["caps-sentences", "caps-review", "caps-checkpoint"]) {
      expect(typeSteps(unit(id)).some((s) => s.shiftCheck === true), id).toBe(true);
    }
  });
});

describe("the Shift check", () => {
  /** True when typing the step takes a Shift key: it has a capital, or the upper character of a key. */
  const hasShifted = (step: TypeStep) => step.tokens.some((t) => [...t.text].some((ch) => locate(qwerty, ch)?.shift === true));
  const offThePad = units.filter((u) => u.stage !== "numpad");

  it("is on in every typing step with a character that needs Shift", () => {
    const shifted = offThePad.flatMap(typeSteps).filter(hasShifted);
    // Capitals, punctuation, symbols and code: most of the course from stage 4 on.
    expect(shifted.length).toBeGreaterThan(150);
    for (const step of shifted) expect(step.shiftCheck, `${step.id} ${step.title}`).toBe(true);
  });

  it("is on wherever a punctuation or symbol unit practises a new key that needs Shift", () => {
    const shiftedKey = (ch: string) => locate(qwerty, ch)?.shift === true;
    const taught = offThePad.filter((u) => u.kind === "keys" && u.newKeys.some(shiftedKey));
    // ? : " ! and the seven symbol units.
    expect(taught.map((u) => u.id)).toHaveLength(10);
    for (const u of taught) {
      const about = typeSteps(u).filter((s) => s.focus.some(shiftedKey) && hasShifted(s));
      expect(about.length, u.id).toBeGreaterThanOrEqual(5);
      for (const step of about) expect(step.shiftCheck, `${step.id} ${step.title}`).toBe(true);
    }
  });

  it("is left off on the number pad, where + and * are keys of their own", () => {
    const pad = units.filter((u) => u.stage === "numpad").flatMap(typeSteps);
    expect(pad.some(hasShifted)).toBe(true);
    for (const step of pad) expect(step.shiftCheck, step.id).toBeUndefined();
  });
});

describe("editing keys", () => {
  const stage = units.filter((u) => u.stage === "editing");
  const editors = stage.flatMap((u) => stepsOf(u, "editor"));
  const allTasks = editors.flatMap((s: EditorStep) => s.tasks);

  it("is built from read, press and editor steps only", () => {
    expect(stage).toHaveLength(7);
    for (const u of stage) {
      expect(u.kind).toBe("editing");
      expect(u.steps[0].kind, u.id).toBe("read");
      for (const step of u.steps) expect(["read", "press", "editor"], step.id).toContain(step.kind);
    }
  });

  it("gives each editor step 3 to 6 small tasks that change something", () => {
    expect(editors.length).toBeGreaterThanOrEqual(10);
    for (const step of editors) {
      expect(step.tasks.length, step.id).toBeGreaterThanOrEqual(3);
      expect(step.tasks.length, step.id).toBeLessThanOrEqual(6);
      for (const task of step.tasks) {
        expect(task.start, step.id).not.toBe(task.goal);
        expect(task.keys.length, step.id).toBeGreaterThan(0);
        expect(task.explain.length, step.id).toBeGreaterThan(20);
        // One cursor or one selection at most, so the notation stays readable.
        for (const marked of [task.start, task.goal]) {
          expect((marked.match(/\|/g) ?? []).length, `${step.id} ${marked}`).toBeLessThanOrEqual(1);
          expect((marked.match(/\[/g) ?? []).length, `${step.id} ${marked}`).toBeLessThanOrEqual(1);
          expect((marked.match(/\[/g) ?? []).length, `${step.id} ${marked}`).toBe((marked.match(/\]/g) ?? []).length);
        }
        expect(task.start, `${step.id} start needs a cursor or a selection`).toMatch(/[|[]/);
      }
    }
  });

  it("teaches every editing skill in the plan", () => {
    const has = (...keys: string[]) => allTasks.some((t) => keys.every((k) => t.keys.includes(k)));
    const chord = (a: string, b: string) => allTasks.some((t) => t.keys.some((k, i) => k === a && t.keys[i + 1] === b));
    expect(has("Backspace")).toBe(true);
    expect(has("Delete")).toBe(true);
    expect(has("Enter")).toBe(true);
    expect(has("Tab")).toBe(true);
    expect(has("Caps Lock")).toBe(true);
    for (const arrow of ["←", "→", "↑", "↓"]) expect(has(arrow), arrow).toBe(true);
    expect(has("Home")).toBe(true);
    expect(has("End")).toBe(true);
    // Select all, copy, cut, paste, undo, redo.
    for (const letter of ["A", "C", "X", "V", "Z", "Y"]) expect(chord("Mod", letter), letter).toBe(true);
    // Move and delete by word.
    expect(chord("Mod", "→")).toBe(true);
    expect(chord("Mod", "←")).toBe(true);
    expect(chord("Mod", "Backspace")).toBe(true);
    expect(chord("Mod", "Delete")).toBe(true);
    // Ctrl and Cmd are never written out: "Mod" stands for whichever the device has.
    for (const task of allTasks) for (const key of task.keys) expect(key).not.toMatch(/^(ctrl|cmd|control|command)$/i);
  });

  /** True when the task lists the shortcut `held` + `key`, such as Mod + Z. */
  const hasChord = (task: EditorStep["tasks"][number], held: string, key: string) =>
    task.keys.some((k, i) => k === held && task.keys[i + 1] === key);
  const cursorAtEnd = (text: string) => ({ text, selectionStart: text.length, selectionEnd: text.length });

  it("finishes a task that ends with undo wherever undo leaves the cursor", () => {
    // Delete, then undo: the text is back as it started, so only the text can be judged.
    const undone = allTasks.filter((t) => hasChord(t, "Mod", "Z") && parseMarked(t.start).text === parseMarked(t.goal).text);
    expect(undone.length).toBeGreaterThanOrEqual(1);
    for (const task of undone) {
      const { text } = parseMarked(task.goal);
      // Chromium selects the text that undo brings back; other browsers put the cursor after it.
      expect(matchesGoal({ text, selectionStart: 0, selectionEnd: text.length }, task.goal), task.goal).toBe(true);
      expect(matchesGoal(cursorAtEnd(text), task.goal), task.goal).toBe(true);
      // The start matches the goal as well, so the practice box counts it only after the text has changed:
      // moving the cursor is not enough.
      expect(matchesGoal(parseMarked(task.start), task.goal), task.goal).toBe(true);
      expect(task.explain, task.goal).not.toMatch(/cursor/i);
    }
  });

  it("leaves the redo task unfinished until undo and redo have had their turn", () => {
    const redo = allTasks.filter((t) => hasChord(t, "Mod", "Y"));
    expect(redo).toHaveLength(1);
    const [task] = redo;
    // What the task asks for, in order: add eggs, undo, redo, then add tea.
    expect(task.explain).toMatch(/eggs.*undo.*redo.*tea/i);
    expect(parseMarked(task.start).text).toBe("Shopping: milk");
    // With eggs typed the box is not at the goal yet, so it still takes undo and redo.
    expect(matchesGoal(cursorAtEnd("Shopping: milk, eggs"), task.goal)).toBe(false);
    // Undone, then redone: still not there.
    expect(matchesGoal(cursorAtEnd("Shopping: milk"), task.goal)).toBe(false);
    expect(matchesGoal(cursorAtEnd("Shopping: milk, eggs"), task.goal)).toBe(false);
    // The last word finishes it.
    expect(matchesGoal(cursorAtEnd("Shopping: milk, eggs, tea"), task.goal)).toBe(true);
  });

  it("explains why Shift is usually better than Caps Lock", () => {
    expect(JSON.stringify(unit("editing-caps-lock").steps)).toMatch(/Shift/);
  });

  it("has the learner find Esc, the function row, the arrows, Home, End, Delete, Tab and Caps Lock", () => {
    const pressed = new Set(stage.flatMap((u) => stepsOf(u, "press").flatMap((s) => s.codes)));
    for (const code of ["Escape", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "Delete", "Tab", "CapsLock"]) {
      expect(pressed.has(code), code).toBe(true);
    }
    expect([...pressed].some((code) => /^F\d+$/.test(code))).toBe(true);
  });
});

describe("later stages", () => {
  it("covers the fluency topics in order", () => {
    expect(units.filter((u) => u.stage === "fluency").map((u) => u.id)).toEqual([
      "fluency-top-100",
      "fluency-bigrams",
      "fluency-trigrams-endings",
      "fluency-top-500",
      "fluency-one-hand",
      "fluency-doubles-tricky",
      "fluency-rhythm",
      "fluency-checkpoint",
    ]);
  });

  it("ends every skill unit from the Fluency stage on with a scored step", () => {
    for (const u of units.filter((x) => x.kind === "skill" && x.speedGoal !== null)) {
      const scored = typeSteps(u).filter((s) => s.scored);
      expect(scored.length, u.id).toBeGreaterThanOrEqual(1);
    }
  });

  it("types code line by line, with Enter and indentation", () => {
    for (const id of ["code-html-css", "code-javascript", "code-python", "code-checkpoint"]) {
      const code = typeSteps(unit(id)).filter((s) => s.purpose === "code" || s.purpose === "test");
      expect(code.length, id).toBeGreaterThanOrEqual(1);
      expect(code.some((s) => s.tokens.some((t) => t.sep === "\n")), id).toBe(true);
      expect(code.some((s) => s.tokens.some((t) => (t.indent ?? 0) > 0)), id).toBe(true);
    }
    const python = typeSteps(unit("code-python")).flatMap((s) => s.tokens);
    // Python is indented four spaces a level.
    expect(python.some((t) => t.indent === 4)).toBe(true);
  });

  it("practises operators and all five naming styles", () => {
    const typed = typeSteps(unit("code-operators-naming")).flatMap((s) => s.tokens.map((t) => t.text));
    for (const sample of ["===", "=>", "userName", "UserProfile", "user_name", "MAX_RETRIES", "font-size"]) {
      expect(typed, sample).toContain(sample);
    }
  });

  it("builds the endurance text for five minutes from several paragraphs", () => {
    const timed = typeSteps(unit("mastery-endurance")).filter((s) => s.seconds !== undefined);
    expect(timed).toHaveLength(1);
    expect(timed[0].seconds).toBe(300);
    // 300 s at 10 characters a second.
    expect(textLength(timed[0].tokens)).toBeGreaterThanOrEqual(3000);
  });

  it("mixes capitals, punctuation and numbers into the final exam", () => {
    const exam = typeSteps(unit("mastery-final-exam")).find((s) => s.seconds === 180) as TypeStep;
    const typed = exam.tokens.map((t) => t.text).join(" ");
    expect(typed).toMatch(/[A-Z]/);
    expect(typed).toMatch(/[,.;:?!'"-]/);
    expect(typed).toMatch(/[0-9]/);
  });
});

describe("coverage of the whole keyboard", () => {
  const pressed = new Set(allSteps.flatMap(({ step }) => (step.kind === "press" ? step.codes : [])));
  const blocks: Block[] = allSteps.flatMap(({ step }) => (step.kind === "read" ? step.blocks : []));
  const pictured = new Set(blocks.flatMap((b) => (b.type === "keyboard" ? b.highlight : [])));

  it("uses only real key codes and fingers in pictures and press steps", () => {
    const known = (code: string) => KEY_BY_CODE.has(code) || CLUSTER_KEY_BY_CODE.has(code);
    for (const code of [...pressed, ...pictured]) expect(known(code), code).toBe(true);
    for (const block of blocks) {
      if (block.type === "hands") for (const finger of block.highlight) expect(FINGERS, finger).toContain(finger);
      // One picture shows one part of the keyboard: main block, navigation keys or number pad.
      if (block.type === "keyboard" && block.highlight.length > 0) {
        const boards = new Set(
          block.highlight.map((code) =>
            KEY_BY_CODE.has(code) ? "main" : NAV_KEYS.some((k) => k.code === code) ? "nav" : "numpad",
          ),
        );
        expect(boards.size, JSON.stringify(block.highlight)).toBe(1);
      }
    }
  });

  it("has a find-and-press step for every special key the plan lists, and the whole function row", () => {
    for (const code of SPECIAL_KEYS_IN_THE_PLAN) expect(pressed.has(code), code).toBe(true);
    for (let n = 1; n <= 12; n++) expect(pressed.has(`F${n}`) || pictured.has(`F${n}`), `F${n}`).toBe(true);
  });

  it("shows, presses or teaches every key of the main block and the navigation keys", () => {
    const taught = new Set(units.flatMap((u) => u.newKeys.map((ch) => locate(qwerty, ch)?.key.code)));
    for (const key of [...KEYS, ...NAV_KEYS]) {
      expect(pressed.has(key.code) || pictured.has(key.code) || taught.has(key.code), key.code).toBe(true);
    }
  });

  it("meets every printable character once, with the instruction from keyboard.ts", () => {
    const met = allSteps.flatMap(({ unit: u, step }) => (step.kind === "meet" && u.stage !== "numpad" ? [step] : []));
    const capitals = [...PRINTABLE].filter((ch) => /[A-Z]/.test(ch));
    // 94 characters less the 26 capitals, which are taught through the two Shift keys.
    expect(met.map((m) => m.key).sort()).toEqual([...PRINTABLE].filter((ch) => !capitals.includes(ch)).sort());
    for (const step of met) {
      expect(step.instruction, step.id).toBe(instructionFor(qwerty, step.key));
      expect(step.presses, step.id).toBe(5);
    }
  });
});

describe("hand-written lines", () => {
  it("can all be typed in the unit they were written for", () => {
    const entries = Object.entries(HAND_WRITTEN);
    expect(entries.length).toBeGreaterThan(10);
    for (const [id, lines] of entries) {
      const u = unit(id);
      expect(u, id).toBeDefined();
      const known = new Set([...u.knownKeys, " "]);
      expect(lines.length, id).toBeGreaterThanOrEqual(8);
      for (const line of lines) {
        for (const ch of line) expect(known.has(ch), `${id}: "${line}" uses "${ch}"`).toBe(true);
      }
    }
  });

  it("uses each new key of a key unit in at least three of its lines", () => {
    for (const [id, lines] of Object.entries(HAND_WRITTEN)) {
      const u = unit(id);
      if (u.kind !== "keys") continue;
      for (const key of u.newKeys) {
        expect(lines.filter((l) => l.includes(key)).length, `${id} ${key}`).toBeGreaterThanOrEqual(3);
      }
    }
  });
});
