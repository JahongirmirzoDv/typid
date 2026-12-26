import { describe, expect, it } from "vitest";
import { createRng } from "@/engine/rng";
import {
  WORD_RAIN,
  createWordRain,
  keyWordRain,
  lengthRange,
  spawnGapMs,
  speedFactor,
  stepWordRain,
  waveOf,
  type FallingWord,
  type WordRainState,
} from "./wordRain";

const ANIMALS = [
  "ant", "bat", "cat", "dog", "eel", "fox", "gnu", "hen", "jay", "koi", "owl", "pig", "rat", "yak",
  "bear", "crab", "deer", "duck", "frog", "goat", "hare", "ibis", "kiwi", "lion", "mole", "newt", "puma", "seal", "toad", "wolf",
  "camel", "eagle", "horse", "koala", "llama", "moose", "otter", "panda", "sheep", "tiger", "zebra",
  "badger", "donkey", "falcon", "iguana", "jaguar", "monkey", "parrot", "rabbit", "turtle", "walrus",
  "buffalo", "cheetah", "dolphin", "gorilla", "hamster", "leopard", "panther", "raccoon",
  "antelope", "elephant", "flamingo", "hedgehog", "kangaroo", "mosquito", "squirrel",
  "alligator", "butterfly", "crocodile", "dragonfly", "porcupine", "wolverine",
  "chimpanzee", "salamander", "woodpecker",
];
const LETTERS = [..."abcdefghijklmnopqrstuvwxyz"];
const CONFIG = { words: ANIMALS, letters: LETTERS };

function word(id: number, text: string, y = 0.2, typed = 0): FallingWord {
  return { id, text, typed, x: 0.5, y, speed: 0, earned: 0 };
}

/** A game with exactly these words on screen and no spawn due for a long while. */
function withWords(words: FallingWord[], patch: Partial<WordRainState> = {}): WordRainState {
  return { ...createWordRain(CONFIG, createRng(1)), words, nextId: 100, spawnInMs: 1e9, ...patch };
}

function typeAll(state: WordRainState, text: string): WordRainState {
  let s = state;
  for (const ch of text) s = keyWordRain(s, ch);
  return s;
}

/**
 * Plays without mistakes: a letter of the locked (or else the lowest) word on
 * every `every`-th step of `stepMs`. Stops when the game is over.
 */
function autoplay(
  seed: number,
  steps: number,
  opts: { stepMs?: number; every?: number; config?: typeof CONFIG; each?: (s: WordRainState) => void } = {},
): WordRainState {
  const { stepMs = 50, every = 1, config = CONFIG, each } = opts;
  const rng = createRng(seed);
  let s = createWordRain(config, rng);
  for (let i = 0; i < steps && s.status === "playing"; i++) {
    s = stepWordRain(s, stepMs, rng);
    each?.(s);
    if (i % every !== 0) continue;
    const target = s.words.find((w) => w.id === s.targetId) ?? [...s.words].sort((a, b) => b.y - a.y)[0];
    if (target) s = keyWordRain(s, target.text[target.typed]);
  }
  return s;
}

/** Every word a game dropped, in order, with where it appeared. */
function drops(seed: number, steps: number): string[] {
  const seen = new Map<number, string>();
  autoplay(seed, steps, {
    each: (s) => {
      for (const w of s.words) if (!seen.has(w.id)) seen.set(w.id, `${w.text}@${w.x}`);
    },
  });
  return [...seen.values()];
}

describe("Word Rain: the ramp", () => {
  it("starts a new wave every ten words", () => {
    expect(WORD_RAIN.waveWords).toBe(10);
    expect(waveOf(0)).toBe(1);
    expect(waveOf(9)).toBe(1);
    expect(waveOf(10)).toBe(2);
    expect(waveOf(25)).toBe(3);
  });

  it("makes each wave 5% faster than the one before", () => {
    expect(speedFactor(1)).toBe(1);
    expect(speedFactor(2)).toBeCloseTo(1.05, 10);
    // 1.05 × 1.05 = 1.1025
    expect(speedFactor(3)).toBeCloseTo(1.1025, 10);
  });

  it("spawns sooner each wave", () => {
    expect(spawnGapMs(1)).toBe(3000);
    // 3000 / 1.05 = 2857.14
    expect(spawnGapMs(2)).toBeCloseTo(2857.14, 2);
    expect(spawnGapMs(3)).toBeLessThan(spawnGapMs(2));
  });

  it("uses longer words each wave, from 3 letters up to 10", () => {
    expect(lengthRange(1)).toEqual([3, 4]);
    expect(lengthRange(2)).toEqual([3, 5]);
    expect(lengthRange(3)).toEqual([4, 6]);
    expect(lengthRange(7)).toEqual([6, 10]);
    // Capped: never shorter than 3, never longer than 10.
    expect(lengthRange(40)).toEqual([7, 10]);
  });

  it("spawns words of the wave's length", () => {
    const seen = new Map<number, Set<number>>();
    const known = new Map<number, number>();
    autoplay(7, 6000, {
      each: (s) => {
        for (const w of s.words) {
          if (known.has(w.id)) continue;
          known.set(w.id, s.wave);
          const lengths = seen.get(s.wave) ?? new Set<number>();
          lengths.add(w.text.length);
          seen.set(s.wave, lengths);
        }
      },
    });
    expect(Math.max(...seen.get(1)!)).toBeLessThanOrEqual(4);
    expect(seen.size).toBeGreaterThan(5);
    for (const [wave, lengths] of seen) {
      for (const n of lengths) {
        // The tenth word of a wave is first seen once the next wave has begun, so it may be one wave "late".
        expect(n).toBeGreaterThanOrEqual(lengthRange(Math.max(1, wave - 1))[0]);
        expect(n).toBeLessThanOrEqual(lengthRange(wave)[1]);
      }
    }
    // Late waves really do bring long words.
    expect(Math.max(...[...seen.values()].flatMap((l) => [...l]))).toBe(10);
  });
});

describe("Word Rain: spawning", () => {
  it("never shows two words with the same first letter", () => {
    let most = 0;
    // A letter every 400 ms (30 WPM): slow enough for words to pile up on screen.
    const end = autoplay(3, 8000, {
      every: 8,
      each: (s) => {
        const firsts = s.words.map((w) => w.text[0]);
        expect(new Set(firsts).size).toBe(firsts.length);
        most = Math.max(most, firsts.length);
      },
    });
    expect(end.spawned).toBeGreaterThan(30);
    expect(most).toBeGreaterThan(3);
  });

  it("spawns only words made of the allowed letters", () => {
    const letters = [..."asdfjkl"];
    const allowed = new Set(letters);
    const config = { words: ["sad", "dad", "lad", "ask", "all", "fall", "salad", "flask", "cat", "dog", "zebra"], letters };
    const texts = new Set<string>();
    autoplay(11, 3000, {
      config,
      each: (s) => {
        for (const w of s.words) texts.add(w.text);
      },
    });
    expect(texts.size).toBeGreaterThan(5);
    for (const text of texts) for (const ch of text) expect(allowed.has(ch)).toBe(true);
    expect(texts.has("cat")).toBe(false);
  });

  it("makes up letter groups when no real word fits, so two keys are enough to play", () => {
    const config = { words: ANIMALS, letters: ["f", "j"] };
    const texts = new Set<string>();
    let most = 0;
    const end = autoplay(5, 2000, {
      config,
      // A letter every 800 ms: slow enough for a second group to appear before the first is typed.
      every: 16,
      each: (s) => {
        most = Math.max(most, s.words.length);
        for (const w of s.words) texts.add(w.text);
      },
    });
    expect(end.spawned).toBeGreaterThan(10);
    for (const text of texts) expect(text).toMatch(/^[fj]{3,}$/);
    // Two first letters to share: two words at once, never more.
    expect(most).toBe(2);
  });

  it("waits a moment, then drops the first word", () => {
    const rng = createRng(2);
    let s = createWordRain(CONFIG, rng);
    expect(s.words).toHaveLength(0);
    s = stepWordRain(s, WORD_RAIN.firstSpawnMs, rng);
    expect(s.words).toHaveLength(1);
    expect(s.words[0].y).toBe(0);
    expect(s.spawned).toBe(1);
  });
});

describe("Word Rain: typing", () => {
  it("locks onto the word whose first letter is typed", () => {
    let s = withWords([word(1, "cat"), word(2, "dog")]);
    s = keyWordRain(s, "d");
    expect(s.targetId).toBe(2);
    expect(s.words.find((w) => w.id === 2)?.typed).toBe(1);
    expect(s.events.map((e) => e.type)).toEqual(["lock", "hit"]);
  });

  it("stays on the locked word: another word's first letter is a wrong key", () => {
    let s = withWords([word(1, "cat"), word(2, "dog")]);
    s = typeAll(s, "dc");
    expect(s.targetId).toBe(2);
    expect(s.words.find((w) => w.id === 1)?.typed).toBe(0);
    expect(s.mistakes).toBe(1);
  });

  it("chips the word away letter by letter and clears it", () => {
    let s = withWords([word(1, "cat"), word(2, "dog")]);
    s = typeAll(s, "ca");
    expect(s.words.find((w) => w.id === 1)?.typed).toBe(2);
    s = keyWordRain(s, "t");
    expect(s.words.map((w) => w.id)).toEqual([2]);
    expect(s.targetId).toBeNull();
    expect(s.cleared).toBe(1);
    expect(s.events.at(-1)).toMatchObject({ type: "clear", id: 1, points: 3 });
  });

  it("scores letters times combo", () => {
    let s = withWords([word(1, "cat"), word(2, "horse"), word(3, "owl")]);
    s = typeAll(s, "cat");
    // 3 letters × combo 1 = 3
    expect(s.score).toBe(3);
    expect(s.combo).toBe(2);
    s = typeAll(s, "horse");
    // 3 + 5 letters × combo 2 = 13
    expect(s.score).toBe(13);
    expect(s.combo).toBe(3);
    s = typeAll(s, "owl");
    // 13 + 3 letters × combo 3 = 22
    expect(s.score).toBe(22);
    expect(s.bestCombo).toBe(4);
    expect(s.letters).toBe(11);
  });

  it("resets the combo on a wrong key", () => {
    let s = withWords([word(1, "cat"), word(2, "horse")], { combo: 4, bestCombo: 4 });
    s = keyWordRain(s, "x");
    expect(s.combo).toBe(1);
    expect(s.bestCombo).toBe(4);
    expect(s.mistakes).toBe(1);
    expect(s.events).toEqual([{ type: "wrong" }]);
    // Wrong inside a word too: "h", then "x" instead of "o".
    s = typeAll({ ...s, combo: 3 }, "hx");
    expect(s.combo).toBe(1);
    expect(s.words.find((w) => w.id === 2)?.typed).toBe(1);
    // The rest of "horse" is worth 1 a letter: 3 (the "h" at combo 3) + 4 = 7.
    s = typeAll(s, "orse");
    expect(s.score).toBe(7);
  });

  it("ignores Space and Enter", () => {
    const s = withWords([word(1, "cat")], { combo: 3 });
    const after = typeAll(s, " \n");
    expect(after.combo).toBe(3);
    expect(after.mistakes).toBe(0);
  });
});

describe("Word Rain: lives", () => {
  it("starts with three", () => {
    expect(createWordRain(CONFIG, createRng(1)).lives).toBe(3);
  });

  it("loses a life and the combo when a word reaches the bottom", () => {
    const rng = createRng(1);
    const falling = { ...word(1, "cat", 0.99, 1), speed: 0.001 };
    let s = withWords([falling, word(2, "dog")], { targetId: 1, combo: 5 });
    // 0.99 + 0.001 × 20 ms = 1.01: past the bottom.
    s = stepWordRain(s, 20, rng);
    expect(s.lives).toBe(2);
    expect(s.combo).toBe(1);
    expect(s.targetId).toBeNull();
    expect(s.words.map((w) => w.id)).toEqual([2]);
    expect(s.events).toContainEqual({ type: "lost", id: 1, text: "cat", x: 0.5 });
    expect(s.status).toBe("playing");
  });

  it("ends when the third life is lost, and then nothing changes", () => {
    const rng = createRng(1);
    let s = withWords([{ ...word(1, "cat", 0.99), speed: 0.001 }, word(2, "dog")], { lives: 1, score: 40 });
    s = stepWordRain(s, 20, rng);
    expect(s.lives).toBe(0);
    expect(s.status).toBe("over");
    expect(s.events.at(-1)).toEqual({ type: "over" });
    const later = keyWordRain(stepWordRain(s, 5000, rng), "d");
    expect(later.status).toBe("over");
    expect(later.score).toBe(40);
    expect(later.elapsedMs).toBe(s.elapsedMs);
    expect(later.words).toEqual(s.words);
  });

  it("ends by itself when nobody types", () => {
    const rng = createRng(9);
    let s = createWordRain(CONFIG, rng);
    for (let i = 0; i < 2000 && s.status === "playing"; i++) s = stepWordRain(s, 50, rng);
    expect(s.status).toBe("over");
    expect(s.lives).toBe(0);
    expect(s.score).toBe(0);
  });
});

describe("Word Rain: falling", () => {
  it("drops a wave-1 word from top to bottom in eleven seconds", () => {
    const rng = createRng(4);
    let s = createWordRain(CONFIG, rng);
    s = stepWordRain(s, WORD_RAIN.firstSpawnMs, rng);
    const id = s.words[0].id;
    // 5.5 s later it is half way: 5500 / 11000 = 0.5
    for (let i = 0; i < 55; i++) s = stepWordRain(s, 100, rng);
    expect(s.words.find((w) => w.id === id)?.y).toBeCloseTo(0.5, 6);
  });
});

describe("Word Rain: determinism", () => {
  it("plays the same game for the same seed", () => {
    expect(autoplay(42, 1500)).toEqual(autoplay(42, 1500));
    expect(drops(42, 1500)).toEqual(drops(42, 1500));
  });

  it("plays a different game for another seed", () => {
    expect(drops(42, 300)).not.toEqual(drops(43, 300));
  });
});
