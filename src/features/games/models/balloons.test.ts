import { describe, expect, it } from "vitest";
import { createRng } from "@/engine/rng";
import {
  BALLOONS,
  charsAt,
  createBalloons,
  keyBalloons,
  spawnRate,
  stepBalloons,
  type Balloon,
  type BalloonsConfig,
  type BalloonsState,
} from "./balloons";

const CONFIG: BalloonsConfig = {
  letters: [..."abcdefghijklmnopqrstuvwxyz"],
  digits: [..."0123456789"],
  symbols: [";", ",", ".", "/", "?", "!"],
};

function balloon(id: number, ch: string, y = 0.3): Balloon {
  return { id, ch, x: 0.5, y, speed: 0 };
}

/** A game with exactly these balloons in the air and no spawn due for a long while. */
function withBalloons(balloons: Balloon[], patch: Partial<BalloonsState> = {}): BalloonsState {
  return { ...createBalloons(CONFIG, createRng(1)), balloons, nextId: 100, spawnInMs: 1e9, ...patch };
}

/** Plays perfectly: pops the highest balloon every `stepMs`. */
function autoplay(seed: number, steps: number, stepMs = 50, config = CONFIG, each?: (s: BalloonsState) => void): BalloonsState {
  const rng = createRng(seed);
  let s = createBalloons(config, rng);
  for (let i = 0; i < steps && s.status === "playing"; i++) {
    s = stepBalloons(s, stepMs, rng);
    each?.(s);
    const top = [...s.balloons].sort((a, b) => b.y - a.y)[0];
    if (top) s = keyBalloons(s, top.ch);
  }
  return s;
}

describe("Balloon Pop: the ramp", () => {
  it("raises the spawn rate from one to three a second over two minutes", () => {
    expect(spawnRate(0)).toBe(1);
    // Half way: 1 + 2 × 60 / 120 = 2
    expect(spawnRate(60_000)).toBe(2);
    expect(spawnRate(120_000)).toBe(3);
    expect(spawnRate(900_000)).toBe(3);
  });

  it("spawns about one balloon a second at the start", () => {
    const rng = createRng(3);
    let s = createBalloons(CONFIG, rng);
    let spawned = 0;
    // 5 s: too early for a balloon to escape (they take at least 9 s / 1.15 to rise).
    for (let i = 0; i < 100; i++) {
      s = stepBalloons(s, 50, rng);
      spawned += s.events.filter((e) => e.type === "spawn").length;
    }
    expect(spawned).toBeGreaterThanOrEqual(5);
    expect(spawned).toBeLessThanOrEqual(6);
  });

  it("spawns faster later on", () => {
    const count = (fromMs: number): number => {
      const rng = createRng(3);
      let s: BalloonsState = { ...createBalloons(CONFIG, rng), elapsedMs: fromMs, lives: 1e6 };
      let n = 0;
      for (let i = 0; i < 100; i++) {
        s = stepBalloons(s, 50, rng);
        n += s.events.filter((e) => e.type === "spawn").length;
      }
      return n;
    };
    // 5 s at three a second is about 15 balloons.
    expect(count(120_000)).toBeGreaterThanOrEqual(14);
    expect(count(120_000)).toBeLessThanOrEqual(16);
  });

  it("starts with letters; digits join after 30 seconds and symbols after 60", () => {
    expect(charsAt(CONFIG, 0)).toEqual(CONFIG.letters);
    expect(charsAt(CONFIG, 29_999)).toEqual(CONFIG.letters);
    expect(charsAt(CONFIG, 30_000)).toEqual([...CONFIG.letters, ...CONFIG.digits]);
    expect(charsAt(CONFIG, 60_000)).toEqual([...CONFIG.letters, ...CONFIG.digits, ...CONFIG.symbols]);
  });

  it("leaves digits and symbols out when they were not taught", () => {
    const beginner: BalloonsConfig = { letters: ["f", "j"], digits: [], symbols: [] };
    expect(charsAt(beginner, 500_000)).toEqual(["f", "j"]);
  });
});

describe("Balloon Pop: popping", () => {
  it("pops the balloon with the typed character", () => {
    let s = withBalloons([balloon(1, "a"), balloon(2, "b")]);
    s = keyBalloons(s, "b");
    expect(s.balloons.map((b) => b.id)).toEqual([1]);
    expect(s.popped).toBe(1);
    expect(s.events).toEqual([{ type: "pop", id: 2, ch: "b", x: 0.5, y: 0.3, points: 10 }]);
  });

  it("pops the highest one when two carry the same character", () => {
    let s = withBalloons([balloon(1, "a", 0.2), balloon(2, "a", 0.8), balloon(3, "a", 0.5)]);
    s = keyBalloons(s, "a");
    expect(s.balloons.map((b) => b.id)).toEqual([1, 3]);
  });

  it("scores 10 times the streak", () => {
    let s = withBalloons([balloon(1, "a"), balloon(2, "b"), balloon(3, "c")]);
    s = keyBalloons(s, "a");
    // streak 1: 10
    expect(s.score).toBe(10);
    s = keyBalloons(s, "b");
    // streak 2: 10 + 20
    expect(s.score).toBe(30);
    s = keyBalloons(s, "c");
    // streak 3: 30 + 30
    expect(s.score).toBe(60);
    expect(s.streak).toBe(3);
    expect(s.bestStreak).toBe(3);
  });

  it("ends the streak on a key that matches no balloon, at no cost in lives", () => {
    let s = withBalloons([balloon(1, "a"), balloon(2, "b")], { streak: 4, bestStreak: 4, score: 100 });
    s = keyBalloons(s, "z");
    expect(s.streak).toBe(0);
    expect(s.bestStreak).toBe(4);
    expect(s.lives).toBe(5);
    expect(s.mistakes).toBe(1);
    expect(s.events).toEqual([{ type: "wrong" }]);
    s = keyBalloons(s, "a");
    // Back to streak 1: 100 + 10
    expect(s.score).toBe(110);
  });

  it("tells capitals from small letters", () => {
    let s = withBalloons([balloon(1, "a")]);
    s = keyBalloons(s, "A");
    expect(s.balloons).toHaveLength(1);
    expect(s.mistakes).toBe(1);
  });

  it("ignores Space and Enter", () => {
    let s = withBalloons([balloon(1, "a")], { streak: 2 });
    s = keyBalloons(keyBalloons(s, " "), "\n");
    expect(s.streak).toBe(2);
    expect(s.mistakes).toBe(0);
  });
});

describe("Balloon Pop: lives", () => {
  it("starts with five", () => {
    expect(BALLOONS.lives).toBe(5);
    expect(createBalloons(CONFIG, createRng(1)).lives).toBe(5);
  });

  it("loses a life and the streak when a balloon escapes", () => {
    const rng = createRng(1);
    let s = withBalloons([{ ...balloon(1, "a", 0.99), speed: 0.001 }, balloon(2, "b")], { streak: 3 });
    // 0.99 + 0.001 × 20 ms = 1.01: off the top.
    s = stepBalloons(s, 20, rng);
    expect(s.lives).toBe(4);
    expect(s.streak).toBe(0);
    expect(s.escaped).toBe(1);
    expect(s.balloons.map((b) => b.id)).toEqual([2]);
    expect(s.events).toContainEqual({ type: "escape", id: 1, ch: "a", x: 0.5 });
  });

  it("ends when the fifth balloon escapes, and then nothing changes", () => {
    const rng = createRng(1);
    let s = withBalloons([{ ...balloon(1, "a", 0.99), speed: 0.001 }, balloon(2, "b")], { lives: 1, score: 70 });
    s = stepBalloons(s, 20, rng);
    expect(s.status).toBe("over");
    expect(s.lives).toBe(0);
    expect(s.events.at(-1)).toEqual({ type: "over" });
    const later = keyBalloons(stepBalloons(s, 4000, rng), "b");
    expect(later.score).toBe(70);
    expect(later.balloons).toEqual(s.balloons);
    expect(later.elapsedMs).toBe(s.elapsedMs);
  });

  it("ends by itself when nobody types", () => {
    const rng = createRng(6);
    let s = createBalloons(CONFIG, rng);
    for (let i = 0; i < 2000 && s.status === "playing"; i++) s = stepBalloons(s, 50, rng);
    expect(s.status).toBe("over");
    expect(s.escaped).toBe(5);
    expect(s.score).toBe(0);
  });
});

describe("Balloon Pop: floating", () => {
  it("lets a balloon rise from bottom to top in about nine seconds", () => {
    const rng = createRng(2);
    let s = createBalloons(CONFIG, rng);
    while (s.balloons.length === 0) s = stepBalloons(s, 50, rng);
    const b = s.balloons[0];
    expect(b.y).toBe(0);
    // Between 9 s / 1.15 and 9 s / 0.85 for the whole way.
    expect(1 / b.speed).toBeGreaterThanOrEqual(BALLOONS.riseMs / 1.15 - 1);
    expect(1 / b.speed).toBeLessThanOrEqual(BALLOONS.riseMs / 0.85 + 1);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x).toBeLessThanOrEqual(1);
  });
});

describe("Balloon Pop: only allowed characters", () => {
  it("spawns nothing but the allowed characters, however long the game", () => {
    const allowed = new Set([...CONFIG.letters, ...CONFIG.digits, ...CONFIG.symbols]);
    const seen = new Set<string>();
    const end = autoplay(8, 3000, 50, CONFIG, (s) => {
      for (const b of s.balloons) seen.add(b.ch);
    });
    expect(end.elapsedMs).toBe(150_000);
    for (const ch of seen) expect(allowed.has(ch)).toBe(true);
    // Late in the game all three kinds have turned up.
    expect([...seen].some((c) => CONFIG.digits.includes(c))).toBe(true);
    expect([...seen].some((c) => CONFIG.symbols.includes(c))).toBe(true);
  });

  it("keeps a beginner on the two keys they know", () => {
    const seen = new Set<string>();
    autoplay(8, 1500, 50, { letters: ["f", "j"], digits: [], symbols: [] }, (s) => {
      for (const b of s.balloons) seen.add(b.ch);
    });
    expect([...seen].sort()).toEqual(["f", "j"]);
  });

  it("shows no digit before 30 seconds", () => {
    const seen = new Set<string>();
    autoplay(8, 590, 50, CONFIG, (s) => {
      for (const b of s.balloons) seen.add(b.ch);
    });
    for (const ch of seen) expect(CONFIG.letters).toContain(ch);
  });
});

describe("Balloon Pop: determinism", () => {
  it("plays the same game for the same seed", () => {
    expect(autoplay(21, 800)).toEqual(autoplay(21, 800));
  });

  it("plays a different game for another seed", () => {
    const spawns = (seed: number): string[] => {
      const out: string[] = [];
      autoplay(seed, 400, 50, CONFIG, (s) => {
        for (const e of s.events) if (e.type === "spawn") out.push(e.ch);
      });
      return out;
    };
    expect(spawns(21)).toEqual(spawns(21));
    expect(spawns(21)).not.toEqual(spawns(22));
  });
});
