import { describe, expect, it } from "vitest";
import { instructionFor } from "@/content/keyboard";
import { qwerty } from "@/content/layouts";
import { createRng } from "@/engine/rng";
import type { Token } from "@/engine/types";
import { homeCharOf, keyLabel, keyLessonSteps, rivalsOf, type DraftStep, type KeyLessonInput } from "./teach";
import type { TypeStep } from "./types";

const HOME_ROW = [..."fjdksla;"];
const TOP_SO_FAR = [...HOME_ROW, "g", "h"];

const text = (tokens: readonly Token[]) => tokens.map((t) => t.text);

function lesson(over: Partial<KeyLessonInput> = {}): DraftStep[] {
  return keyLessonSteps({
    unitId: "top-ei",
    newKeys: ["e", "i"],
    knownBefore: TOP_SO_FAR,
    words: ["she", "he", "seal", "like", "hike", "side", "feel", "life", "idea", "fig", "his", "kid", "is", "if"],
    phrases: ["she had a glass flask", "he said she is glad", "she likes safe hikes", "his kid fed a seal", "he hid a seed"],
    warmUp: ["dad", "glad", "half", "flag", "shall", "flash", "glass", "has", "gas", "lads", "ask", "fall", "sag", "hall"],
    rng: (label) => createRng(`top-ei:${label}`),
    ...over,
  });
}

type DraftType = Omit<TypeStep, "id">;
const typeSteps = (steps: DraftStep[]) => steps.filter((s): s is DraftType => s.kind === "type");
const byPurpose = (steps: DraftStep[], purpose: TypeStep["purpose"]) => typeSteps(steps).filter((s) => s.purpose === purpose);

describe("homeCharOf", () => {
  it("gives the home key a finger returns to", () => {
    expect(homeCharOf("e")).toBe("d");
    expect(homeCharOf("4")).toBe("f");
    expect(homeCharOf("7")).toBe("j");
    expect(homeCharOf("b")).toBe("f");
  });

  it("is the key itself for a home key", () => {
    expect(homeCharOf("f")).toBe("f");
    expect(homeCharOf(";")).toBe(";");
  });

  it("follows the physical key for a character that needs Shift", () => {
    // "?" is on the / key, which the right pinky reaches from ";".
    expect(homeCharOf("?")).toBe(";");
    // "@" is on the 2 key, which the left ring finger reaches from "s".
    expect(homeCharOf("@")).toBe("s");
  });
});

describe("keyLabel", () => {
  it("shows letters as capitals and everything else as it is", () => {
    expect(keyLabel("e")).toBe("E");
    expect(keyLabel(";")).toBe(";");
    expect(keyLabel("4")).toBe("4");
  });
});

describe("rivalsOf", () => {
  it("has nothing to offer for the very first key", () => {
    expect(rivalsOf("f", [])).toEqual([]);
  });

  it("uses the other known keys of the same finger", () => {
    // E is the left middle finger's; of its keys (3, e, d, c) only d is known.
    expect(rivalsOf("e", TOP_SO_FAR)).toEqual(["d"]);
  });

  it("adds physical neighbours that are known", () => {
    // G: same finger f; its neighbours are f (left) and h (right).
    expect(rivalsOf("g", HOME_ROW)).toEqual(["f"]);
    expect(rivalsOf("h", [...HOME_ROW, "g"])).toEqual(["j", "g"]);
  });

  it("never offers a key that is not known yet, or the key itself", () => {
    const known = [..."fjdksla;ghei"];
    for (const key of ["r", "u"]) {
      const rivals = rivalsOf(key, known);
      expect(rivals).not.toContain(key);
      for (const r of rivals) expect(known).toContain(r);
    }
  });

  it("puts the key beside it on the same row first", () => {
    const known = [..."abcdefghijklmnopqrstuvwxyz;,./", "4", "7", "5"];
    // 6: 7 is the same finger on the same row, 5 is its left-hand neighbour.
    expect(rivalsOf("6", known).slice(0, 2)).toEqual(["7", "5"]);
  });

  it("starts a shifted character with the plain character of its own key", () => {
    const known = [..."abcdefghijklmnopqrstuvwxyz;,./"];
    expect(rivalsOf("?", known)[0]).toBe("/");
  });

  it("leaves capitals out and offers at most five rivals", () => {
    const known = [..."abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ;,./?:'\"-!"];
    const rivals = rivalsOf("4", known);
    expect(rivals.length).toBeLessThanOrEqual(5);
    expect(rivals.join("")).toMatch(/^[a-z]+$/);
  });

  it("tops up from the fallback keys when fewer than two rivals are known", () => {
    expect(rivalsOf("j", ["f"], ["f"])).toEqual(["f"]);
    expect(rivalsOf("d", ["f", "j"], ["j", "f"])).toEqual(["f", "j"]);
  });
});

describe("keyLessonSteps", () => {
  const steps = lesson();

  it("follows the script: warm-up, each key in turn, then mixed keys, words, phrases and the key check", () => {
    expect(steps.map((s) => (s.kind === "type" ? s.purpose : s.kind))).toEqual([
      "warmup",
      "meet",
      "reach",
      "hintsOff",
      "tellApart",
      "meet",
      "reach",
      "hintsOff",
      "tellApart",
      "mixed",
      "words",
      "phrases",
      "check",
    ]);
  });

  it("warms up with keys from earlier units only, with no hints", () => {
    const [warm] = byPurpose(steps, "warmup");
    expect(warm.hint).toBe("hidden");
    expect(warm.scored).toBe(false);
    for (const word of text(warm.tokens)) for (const ch of word) expect(TOP_SO_FAR).toContain(ch);
  });

  it("introduces each key with the instruction from keyboard.ts and five guided presses", () => {
    const meets = steps.filter((s) => s.kind === "meet");
    expect(meets.map((m) => m.key)).toEqual(["e", "i"]);
    expect(meets[0].instruction).toBe(instructionFor(qwerty, "e"));
    expect(meets[0].presses).toBe(5);
    expect(meets[0].title).toBe("Meet E");
  });

  it("drills the path from the home key and back, with full hints", () => {
    const [reachE, reachI] = byPurpose(steps, "reach");
    expect(new Set(text(reachE.tokens))).toEqual(new Set(["ded"]));
    expect(new Set(text(reachI.tokens))).toEqual(new Set(["kik"]));
    // 14 groups of 3 = 42 characters.
    expect(reachE.tokens).toHaveLength(14);
    expect(reachE).toMatchObject({ hint: "full", onError: "stopLetter", lines: 2, focus: ["e"], scored: false });
  });

  it("repeats the reach with the keyboard hidden", () => {
    const [off] = byPurpose(steps, "hintsOff");
    expect(off.hint).toBe("hidden");
    for (const group of text(off.tokens)) {
      expect(group).toMatch(/^[de]+$/);
      expect(group).toContain("e");
    }
  });

  it("mixes each key with its rivals in 20 single-key prompts, 8 of them the key", () => {
    const [apartE, apartI] = byPurpose(steps, "tellApart");
    const prompts = text(apartE.tokens);
    expect(prompts).toHaveLength(20);
    for (const p of prompts) expect(p).toHaveLength(1);
    // 40% of 20 = 8.
    expect(prompts.filter((p) => p === "e")).toHaveLength(8);
    // Only d is a true rival of e here, so the newest keys fill in.
    expect(new Set(prompts)).toEqual(new Set(["e", "d", "h"]));
    // By the time I is taught, E is known too.
    expect(new Set(text(apartI.tokens))).toEqual(new Set(["i", "k", "e"]));
  });

  it("mixes the new keys into every known key: 30 prompts, 12 of them new", () => {
    const [mixed] = byPurpose(steps, "mixed");
    const prompts = text(mixed.tokens);
    expect(prompts).toHaveLength(30);
    // 40% of 30 = 12, shared equally: 6 each.
    expect(prompts.filter((p) => p === "e")).toHaveLength(6);
    expect(prompts.filter((p) => p === "i")).toHaveLength(6);
    expect(mixed.hint).toBe("auto");
  });

  it("uses real words that contain a new key, then phrases", () => {
    const [words] = byPurpose(steps, "words");
    expect(words.title).toBe("Real words");
    for (const word of text(words.tokens)) expect(word).toMatch(/[ei]/);
    const [phrases] = byPurpose(steps, "phrases");
    expect(phrases).toMatchObject({ onError: "continue", lines: 3, hint: "auto" });
    expect(text(phrases.tokens).join(" ")).toMatch(/she|he/);
  });

  it("ends with the key check for the new keys", () => {
    const check = steps[steps.length - 1];
    expect(check.kind).toBe("check");
    if (check.kind !== "check") return;
    expect(check.keys).toEqual(["e", "i"]);
    expect(check.tokens.length).toBeGreaterThan(5);
    const typed = text(check.tokens).join("");
    expect(typed).toContain("e");
    expect(typed).toContain("i");
  });

  it("never uses a character that is not known", () => {
    const allowed = new Set([...TOP_SO_FAR, "e", "i"]);
    for (const step of steps) {
      if (step.kind !== "type" && step.kind !== "check") continue;
      for (const word of text(step.tokens)) for (const ch of word) expect(allowed.has(ch), `${step.title}: ${word}`).toBe(true);
    }
  });

  it("gives the same lesson every time", () => {
    expect(lesson()).toEqual(steps);
  });

  it("falls back to made-up key groups when no real words fit", () => {
    const first = lesson({
      unitId: "home-dk",
      newKeys: ["d", "k"],
      knownBefore: ["f", "j"],
      words: [],
      phrases: [],
      warmUp: [],
      rng: (label) => createRng(`home-dk:${label}`),
    });
    const [words] = byPurpose(first, "words");
    expect(words.title).toBe("Key groups");
    for (const group of text(words.tokens)) {
      expect(group).toMatch(/^[fjdk]+$/);
      expect(group).toMatch(/[dk]/);
    }
    const [phrases] = byPurpose(first, "phrases");
    expect(phrases.onError).toBe("stopLetter");
    // With no words to warm up on, the warm-up is groups of the keys known so far.
    const [warm] = byPurpose(first, "warmup");
    for (const group of text(warm.tokens)) expect(group).toMatch(/^[fj]+$/);
  });

  it("opens the very first key unit by pressing the home keys, and skips a tell-apart with no rivals", () => {
    const first = lesson({
      unitId: "home-fj",
      newKeys: ["f", "j"],
      knownBefore: [],
      words: [],
      phrases: [],
      warmUp: [],
      rng: (label) => createRng(`home-fj:${label}`),
    });
    expect(first[0].kind).toBe("press");
    expect(first.map((s) => (s.kind === "type" ? s.purpose : s.kind))).toEqual([
      "press",
      "meet",
      "reach",
      "hintsOff",
      "meet",
      "reach",
      "hintsOff",
      "tellApart",
      "mixed",
      "words",
      "phrases",
      "check",
    ]);
    // A home key has nowhere to reach: it is simply pressed, with a tap of Space after each press.
    const [reachF] = byPurpose(first, "reach");
    expect(text(reachF.tokens)).toEqual(Array.from({ length: 20 }, () => "f"));
    expect(reachF.title).toBe("Press F");
    // The same again with the picture hidden.
    const [offF] = byPurpose(first, "hintsOff");
    expect(text(offF.tokens)).toEqual(Array.from({ length: 20 }, () => "f"));
    expect(offF.hint).toBe("hidden");
  });

  it("keeps a two-key lesson to about ten minutes of typing", () => {
    const presses = steps.reduce((n, s) => {
      if (s.kind === "meet") return n + s.presses;
      if (s.kind !== "type" && s.kind !== "check") return n;
      // Every character, and the space after each word but the last.
      return n + s.tokens.reduce((m, t) => m + t.text.length, 0) + s.tokens.length - 1;
    }, 0);
    // About 600 key presses: ten minutes at 12 WPM, the pace of a beginner's drill.
    expect(presses).toBeGreaterThanOrEqual(520);
    expect(presses).toBeLessThanOrEqual(680);
  });

  it("holds the right Shift key in mind for a shifted character", () => {
    const known = [..."abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ;,./"];
    const punctuation = lesson({
      unitId: "caps-question-colon",
      newKeys: ["?", ":"],
      knownBefore: known,
      words: ["who", "what", "why"],
      phrases: ["Where are you going?", "Note: bring a coat.", "What time is it?", "Time: half past nine."],
      warmUp: ["Sam", "Kim", "the", "and"],
      rng: (label) => createRng(`caps-question-colon:${label}`),
    });
    const [reach] = byPurpose(punctuation, "reach");
    expect(new Set(text(reach.tokens))).toEqual(new Set([";?;"]));
    expect(reach.instruction).toContain("left Shift");
  });
});
