import { describe, expect, it, vi } from "vitest";
import type { Rng } from "@/engine/rng";
import { GameEngine, MAX_STEP_MS, type GameDef } from "./engine";

/** A toy game: time adds up, keys are collected, and "!" or one second of play ends it. */
interface Toy {
  ms: number;
  keys: string;
  first: number;
  events: readonly { type: string }[];
}

const toy: GameDef<Toy> = {
  create: (rng: Rng) => ({ ms: 0, keys: "", first: rng.next(), events: [] }),
  step: (s, dt) => ({ ...s, ms: s.ms + dt, events: [] }),
  key: (s, ch) => ({ ...s, keys: s.keys + ch, events: [{ type: ch === "x" ? "wrong" : "hit" }] }),
  isOver: (s) => s.keys.includes("!") || s.ms >= 1000,
  score: (s) => s.keys.length,
  tally: (s) => ({ durationMs: s.ms, correct: s.keys.length, wrong: 0 }),
};

function harness(def: GameDef<Toy> | null = toy) {
  let t = 0;
  let pending: (() => void) | null = null;
  const onOver = vi.fn<(state: Toy) => void>();
  const engine = new GameEngine<Toy>({
    now: () => t,
    requestFrame: (fn) => {
      pending = fn;
      return 1;
    },
    cancelFrame: () => {
      pending = null;
    },
    seed: () => 7,
  });
  engine.setDef(def);
  engine.setOnOver(onOver);
  return {
    engine,
    onOver,
    /** Lets `ms` pass and runs the frame that was asked for, if any. */
    frame(ms: number) {
      t += ms;
      const fn = pending;
      pending = null;
      fn?.();
    },
    wait(ms: number) {
      t += ms;
    },
    hasFrame: () => pending !== null,
  };
}

describe("the game engine", () => {
  it("waits at the start screen", () => {
    const { engine, hasFrame } = harness();
    expect(engine.getPhase()).toBe("start");
    expect(engine.current()).toBeNull();
    expect(hasFrame()).toBe(false);
  });

  it("does not start without a game", () => {
    const { engine } = harness(null);
    engine.start();
    expect(engine.getPhase()).toBe("start");
  });

  it("starts a seeded game and asks for a frame", () => {
    const a = harness();
    const b = harness();
    a.engine.start();
    b.engine.start();
    expect(a.engine.getPhase()).toBe("playing");
    expect(a.hasFrame()).toBe(true);
    // Same seed, same first random number.
    expect(a.engine.current()?.first).toBe(b.engine.current()?.first);
  });

  it("steps the game by the time that passed between frames", () => {
    const { engine, frame } = harness();
    engine.start();
    frame(16);
    frame(17);
    expect(engine.current()?.ms).toBe(33);
  });

  it("never steps more than a tenth of a second at once", () => {
    const { engine, frame } = harness();
    engine.start();
    frame(5000);
    expect(MAX_STEP_MS).toBe(100);
    expect(engine.current()?.ms).toBe(100);
  });

  it("brings the clock up to a key press before the key counts", () => {
    const { engine, frame, wait } = harness();
    engine.start();
    frame(16);
    wait(7);
    engine.key("a");
    expect(engine.current()).toMatchObject({ ms: 23, keys: "a" });
    // The next frame only adds what came after the key.
    frame(9);
    expect(engine.current()?.ms).toBe(32);
  });

  it("stops the clock while paused", () => {
    const { engine, frame, wait, hasFrame } = harness();
    engine.start();
    frame(20);
    engine.pause();
    expect(engine.getPhase()).toBe("paused");
    expect(hasFrame()).toBe(false);
    wait(60_000);
    engine.key("a");
    expect(engine.current()).toMatchObject({ ms: 20, keys: "" });
    engine.resume();
    expect(engine.getPhase()).toBe("playing");
    frame(10);
    expect(engine.current()?.ms).toBe(30);
  });

  it("only pauses a game that is being played", () => {
    const { engine } = harness();
    engine.pause();
    expect(engine.getPhase()).toBe("start");
    engine.resume();
    expect(engine.getPhase()).toBe("start");
  });

  it("ends the game once, on a key or on a frame", () => {
    const byKey = harness();
    byKey.engine.start();
    byKey.frame(16);
    byKey.engine.key("!");
    expect(byKey.engine.getPhase()).toBe("over");
    expect(byKey.onOver).toHaveBeenCalledTimes(1);
    expect(byKey.onOver.mock.calls[0][0].keys).toBe("!");
    byKey.engine.key("a");
    byKey.frame(16);
    expect(byKey.engine.current()?.keys).toBe("!");
    expect(byKey.onOver).toHaveBeenCalledTimes(1);
    expect(byKey.hasFrame()).toBe(false);

    const byTime = harness();
    byTime.engine.start();
    for (let i = 0; i < 10; i++) byTime.frame(100);
    expect(byTime.engine.getPhase()).toBe("over");
    expect(byTime.onOver).toHaveBeenCalledTimes(1);
  });

  it("plays again from the result screen with a fresh state", () => {
    const { engine, frame } = harness();
    engine.start();
    engine.key("!");
    engine.start();
    expect(engine.getPhase()).toBe("playing");
    expect(engine.current()).toMatchObject({ ms: 0, keys: "" });
    frame(16);
    expect(engine.current()?.ms).toBe(16);
  });

  it("goes back to the start screen on quit", () => {
    const { engine, hasFrame } = harness();
    engine.start();
    engine.quit();
    expect(engine.getPhase()).toBe("start");
    expect(engine.current()).toBeNull();
    expect(hasFrame()).toBe(false);
  });

  it("plays a round to its end with the game it began with; the next round uses the new one", () => {
    const { engine, onOver, frame } = harness();
    engine.start();
    engine.key("a");
    // A letter was learned on another device meanwhile: another game, whose keys count double.
    const other: GameDef<Toy> = { ...toy, key: (s, ch) => ({ ...s, keys: s.keys + ch + ch, events: [{ type: "hit" }] }) };
    engine.setDef(other);
    expect(engine.getPhase()).toBe("playing");
    expect(engine.inPlay()).toBe(toy);
    frame(100);
    engine.key("b");
    engine.pause();
    // Not even when there is no game for a moment, while its words load.
    engine.setDef(null);
    engine.setDef(other);
    expect(engine.getPhase()).toBe("paused");
    engine.resume();
    engine.key("!");
    expect(engine.current()?.keys).toBe("ab!");
    // Whoever saves the score is told which game it was.
    expect(onOver).toHaveBeenCalledWith(expect.objectContaining({ keys: "ab!" }), toy);
    expect(engine.inPlay()).toBeNull();

    engine.start();
    expect(engine.inPlay()).toBe(other);
    engine.key("a");
    expect(engine.current()?.keys).toBe("aa");
  });

  it("keeps a finished round on screen when the game changes; the next round uses the new game", () => {
    const { engine } = harness();
    engine.start();
    engine.key("!");
    engine.setDef({ ...toy, create: (rng) => ({ ...toy.create(rng), keys: "new" }) });
    expect(engine.getPhase()).toBe("over");
    expect(engine.current()?.keys).toBe("!");
    engine.start();
    expect(engine.current()?.keys).toBe("new");
  });

  it("tells its listeners when the phase changes", () => {
    const { engine } = harness();
    const seen: string[] = [];
    const stop = engine.subscribe(() => seen.push(engine.getPhase()));
    engine.start();
    engine.pause();
    engine.resume();
    engine.key("!");
    stop();
    engine.start();
    expect(seen).toEqual(["playing", "paused", "playing", "over"]);
  });

  it("passes on what happened, for sounds and effects", () => {
    const { engine, frame } = harness();
    const seen: string[] = [];
    engine.onEvents((events) => seen.push(...events.map((e) => e.type)));
    engine.start();
    frame(16);
    engine.key("a");
    engine.key("x");
    expect(seen).toEqual(["hit", "wrong"]);
  });

  it("draws at once when a picture is asked for, and on every frame", () => {
    const { engine, frame } = harness();
    const draw = vi.fn();
    const stop = engine.onDraw(draw);
    // Nothing to draw before a game exists.
    expect(draw).not.toHaveBeenCalled();
    engine.start();
    expect(draw).toHaveBeenCalledTimes(1);
    frame(16);
    expect(draw).toHaveBeenCalledTimes(2);
    expect(draw.mock.calls[1][1]).toMatchObject({ dtMs: 16, playing: true });
    engine.pause();
    expect(draw.mock.calls.at(-1)?.[1]).toMatchObject({ playing: false });
    const late = vi.fn();
    engine.onDraw(late);
    expect(late).toHaveBeenCalledTimes(1);
    stop();
    engine.redraw();
    expect(draw).toHaveBeenCalledTimes(3);
    expect(late).toHaveBeenCalledTimes(2);
  });

  it("stops asking for frames when it is destroyed", () => {
    const { engine, hasFrame } = harness();
    engine.start();
    engine.destroy();
    expect(hasFrame()).toBe(false);
  });
});
