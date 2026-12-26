import { describe, expect, it } from "vitest";
import { createRng } from "@/engine/rng";
import {
  CLIMBER,
  checkpointBelow,
  createClimber,
  keyClimber,
  lavaSpeed,
  stepClimber,
  zoneAt,
  type ClimberConfig,
  type ClimberState,
} from "./climber";

const CONFIG: ClimberConfig = {
  letters: [..."abcdefghijklmnopqrstuvwxyz"],
  capitals: [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"],
  punctuation: [",", ".", "?", "!"],
  words: ["the", "and", "you", "that", "was", "for", "are", "with", "his", "they", "this", "have", "from", "one", "had", "word"],
};

/** Climbs `count` steps without a mistake, `gapMs` between keys. */
function climb(state: ClimberState, count: number, rng = createRng(1), gapMs = 10): ClimberState {
  let s = state;
  for (let i = 0; i < count && s.status === "playing"; i++) {
    s = keyClimber(s, s.text[s.pos]);
    s = stepClimber(s, gapMs, rng);
  }
  return s;
}

function start(seed = 1, config = CONFIG): ClimberState {
  return createClimber(config, createRng(seed));
}

describe("Climber: climbing", () => {
  it("climbs one step for each correct character", () => {
    let s = start();
    expect(s.pos).toBe(0);
    s = keyClimber(s, s.text[0]);
    expect(s.pos).toBe(1);
    s = keyClimber(s, s.text[1]);
    expect(s.pos).toBe(2);
    expect(s.peak).toBe(2);
  });

  it("has a checkpoint every 10 characters", () => {
    expect(CLIMBER.checkpointEvery).toBe(10);
    expect(checkpointBelow(0)).toBe(0);
    expect(checkpointBelow(9)).toBe(0);
    expect(checkpointBelow(10)).toBe(10);
    expect(checkpointBelow(27)).toBe(20);
  });

  it("says so when a checkpoint is reached", () => {
    let s = climb(start(), 9);
    s = keyClimber(s, s.text[9]);
    expect(s.pos).toBe(10);
    expect(s.events).toContainEqual({ type: "checkpoint", height: 10 });
  });

  it("drops to the last checkpoint on a mistake", () => {
    let s = climb(start(), 27);
    expect(s.pos).toBe(27);
    s = keyClimber(s, "\u0000");
    expect(s.pos).toBe(20);
    expect(s.mistakes).toBe(1);
    expect(s.events).toEqual([{ type: "fall", from: 27, to: 20 }]);
  });

  it("stays put on a mistake made at a checkpoint", () => {
    let s = climb(start(), 20);
    s = keyClimber(s, "\u0000");
    expect(s.pos).toBe(20);
    expect(s.mistakes).toBe(1);
  });

  it("ignores Enter", () => {
    const s = keyClimber(climb(start(), 5), "\n");
    expect(s.pos).toBe(5);
    expect(s.mistakes).toBe(0);
  });
});

describe("Climber: the score", () => {
  it("is the highest step reached", () => {
    let s = climb(start(), 25);
    s = keyClimber(s, "\u0000");
    expect(s.pos).toBe(20);
    expect(s.peak).toBe(25);
    expect(s.score).toBe(25);
  });
});

describe("Climber: the lava", () => {
  it("starts 12 steps below and rises 0.8 steps a second", () => {
    const rng = createRng(1);
    let s = start();
    expect(s.lava).toBe(-12);
    s = stepClimber(s, 1000, rng);
    // -12 + 0.8 × 1 s
    expect(s.lava).toBeCloseTo(-11.2, 10);
  });

  it("speeds up 3% for every checkpoint reached", () => {
    expect(lavaSpeed(0)).toBe(0.8);
    // 0.8 × 1.03
    expect(lavaSpeed(1)).toBeCloseTo(0.824, 10);
    // 0.8 × 1.03^10 = 1.07513
    expect(lavaSpeed(10)).toBeCloseTo(1.07513, 4);
  });

  it("keeps its speed after a fall: checkpoints once reached still count", () => {
    const rng = createRng(1);
    let s = climb(start(), 30, rng, 0);
    s = keyClimber(climb(s, 5, rng, 0), "\u0000");
    expect(s.pos).toBe(30);
    const before = s.lava;
    s = stepClimber(s, 1000, rng);
    // Three checkpoints: 0.8 × 1.03^3 = 0.874182
    expect(s.lava - before).toBeCloseTo(0.874182, 5);
  });

  it("ends the climb when it reaches the climber", () => {
    const rng = createRng(1);
    let s = start();
    // Standing still at 0: 12 steps / 0.8 a second = 15 s
    for (let i = 0; i < 148; i++) s = stepClimber(s, 100, rng);
    expect(s.status).toBe("playing");
    while (s.status === "playing") s = stepClimber(s, 100, rng);
    expect(s.events).toEqual([{ type: "over" }]);
    expect(s.elapsedMs).toBeGreaterThanOrEqual(15_000);
    expect(s.elapsedMs).toBeLessThanOrEqual(15_100);
    expect(s.score).toBe(0);
  });

  it("changes nothing once the climb is over", () => {
    const rng = createRng(1);
    let s = start();
    for (let i = 0; i < 200; i++) s = stepClimber(s, 100, rng);
    expect(s.status).toBe("over");
    const later = keyClimber(stepClimber(s, 5000, rng), s.text[0]);
    expect(later.pos).toBe(s.pos);
    expect(later.lava).toBe(s.lava);
    expect(later.elapsedMs).toBe(s.elapsedMs);
  });
});

describe("Climber: the wall of text", () => {
  it("ramps from letters to words to capitals and punctuation", () => {
    expect(zoneAt(0)).toBe("letters");
    expect(zoneAt(CLIMBER.wordsFrom - 1)).toBe("letters");
    expect(zoneAt(CLIMBER.wordsFrom)).toBe("words");
    expect(zoneAt(CLIMBER.sentencesFrom)).toBe("sentences");
  });

  it("writes letter groups, then real words, then capitals and punctuation", () => {
    const s = climb(start(3), 600, createRng(3), 1);
    expect(s.pos).toBe(600);
    const tokens = s.text.split(" ").filter((t) => t.length > 0);
    let at = 0;
    const byZone: Record<string, string[]> = { letters: [], words: [], sentences: [] };
    for (const token of tokens) {
      byZone[zoneAt(at)].push(token);
      at += token.length + 1;
    }
    for (const group of byZone.letters) expect(group).toMatch(/^[a-z]{2,4}$/);
    expect(byZone.words.length).toBeGreaterThan(10);
    for (const w of byZone.words) expect(CONFIG.words).toContain(w);
    expect(byZone.sentences.some((t) => /^[A-Z]/.test(t))).toBe(true);
    expect(byZone.sentences.some((t) => /[,.?!]$/.test(t))).toBe(true);
    for (const t of byZone.sentences) expect(CONFIG.words).toContain(t.toLowerCase().replace(/[,.?!]$/, ""));
  });

  it("always has text ahead of the climber", () => {
    const s = climb(start(5), 400, createRng(5), 1);
    expect(s.text.length - s.pos).toBeGreaterThanOrEqual(CLIMBER.ahead);
  });

  it("uses only the characters a beginner knows", () => {
    const config: ClimberConfig = { letters: ["f", "j", "d", "k"], capitals: [], punctuation: [], words: ["the", "and", "you"] };
    const s = climb(start(2, config), 500, createRng(2), 1);
    expect(s.pos).toBe(500);
    expect(s.text).toMatch(/^[fjdk ]+$/);
  });

  it("drops words with letters that are not allowed, and capitals that were not taught", () => {
    const config: ClimberConfig = {
      letters: [..."asdfjkl"],
      capitals: ["J"],
      punctuation: ["."],
      words: ["sad", "lad", "ask", "jak", "the", "you"],
    };
    const s = climb(start(4, config), 700, createRng(4), 1);
    expect(s.text).toMatch(/^[asdfjklJ. ]+$/);
    expect(s.text).toContain("sad");
    expect(s.text).toContain("Jak");
  });
});

describe("Climber: determinism", () => {
  it("builds the same wall and the same climb for the same seed", () => {
    expect(climb(start(7), 300, createRng(7))).toEqual(climb(start(7), 300, createRng(7)));
  });

  it("builds a different wall for another seed", () => {
    expect(start(7).text).not.toBe(start(8).text);
  });
});
