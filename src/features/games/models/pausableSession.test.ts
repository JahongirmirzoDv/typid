import { describe, expect, it } from "vitest";
import { tokenize } from "@/engine/generate/text";
import { TypingSession } from "@/engine/session";
import { computeStats } from "@/engine/stats";
import type { SessionOptions } from "@/engine/types";
import { PausableSession } from "./pausableSession";

/** The rules of a race: a wrong key is refused, and the text is typed to its end. */
const RACE: Partial<SessionOptions> = { onError: "stopLetter", backspace: "off", end: { kind: "text" }, fail: "none" };

/** 11 characters: 3 + 3 + 3 letters and 2 spaces. */
const TEXT = "the cat sat";

const fresh = (text = TEXT, options = RACE) => new PausableSession(tokenize(text), options);

/** Types `chars`, the first key at `from` and one more every `every` ms. Returns the time of the last key. */
function type(session: TypingSession, chars: string, from: number, every = 300): number {
  let t = from;
  [...chars].forEach((ch, i) => {
    t = from + i * every;
    session.input(ch, t);
  });
  return t;
}

describe("a session that can be paused", () => {
  it("is an ordinary session for as long as nobody pauses it", () => {
    const plain = new TypingSession(tokenize(TEXT), RACE);
    const pausable = fresh();
    type(plain, TEXT, 1000);
    type(pausable, TEXT, 1000);

    expect(pausable.paused).toBe(false);
    expect(pausable.record()).toEqual(plain.record());
    // 10 gaps of 300 ms
    expect(computeStats(pausable.record()).durationMs).toBe(3000);
  });

  it("stops its clock while it is paused", () => {
    const session = fresh();
    type(session, "th", 1000, 400); // keys at 1000 and 1400
    expect(session.elapsed(2000)).toBe(1000);

    expect(session.pause(2000)).toBe(true);
    expect(session.paused).toBe(true);
    // A minute later the race is still one second old.
    expect(session.elapsed(2000)).toBe(1000);
    expect(session.elapsed(62_000)).toBe(1000);
  });

  it("takes no keys while it is paused", () => {
    const session = fresh();
    type(session, "th", 1000, 400);
    session.pause(2000);

    const right = session.input("e", 3000);
    const wrong = session.input("x", 3100);
    const back = session.backspace(3200);

    expect(right.accepted).toBe(false);
    expect(wrong.accepted).toBe(false);
    expect(back.accepted).toBe(false);
    expect(session.log).toHaveLength(2);
    expect(session.expected()).toBe("e");
  });

  it("carries on from the moment it was paused", () => {
    const session = fresh();
    type(session, "th", 1000, 400);
    session.pause(2000);

    expect(session.resume(62_000)).toBe(true);
    expect(session.paused).toBe(false);
    // Paused for 60 s: 62 000 on the wall is 2000 on the race's clock, one second after the first key.
    expect(session.elapsed(62_000)).toBe(1000);
    expect(session.elapsed(62_400)).toBe(1400);

    const next = session.input("e", 62_400);
    expect(next.accepted).toBe(true);
    // 62 400 − 60 000
    expect(session.log.at(-1)?.t).toBe(2400);
  });

  it("gives the same run with pauses in it as without", () => {
    const plain = fresh();
    type(plain, TEXT, 1000); // keys at 1000, 1300 … 4000

    const paused = fresh();
    type(paused, "the ", 1000); // keys at 1000 … 1900
    paused.pause(2000);
    paused.resume(12_000); // 10 s away
    type(paused, "cat ", 2200 + 10_000); // on the race's clock: 2200 … 3100
    paused.pause(13_200);
    paused.resume(43_200); // 30 s away
    type(paused, "sat", 3400 + 40_000); // on the race's clock: 3400 … 4000

    expect(paused.status).toBe("finished");
    expect(paused.record()).toEqual(plain.record());
    const stats = computeStats(paused.record());
    expect(stats).toEqual(computeStats(plain.record()));
    // 4000 − 1000, with none of the 40 s that were spent paused
    expect(stats.durationMs).toBe(3000);
    // 11 characters are 2.2 words; 3 s are 0.05 minutes: 2.2 / 0.05
    expect(stats.wpm).toBe(44);
  });

  it("adds up the time of several pauses", () => {
    const session = fresh();
    session.input("t", 1000);
    session.pause(1500);
    session.resume(2500); // 1 s
    session.pause(3000);
    session.resume(8000); // 5 s
    // 9000 − 1000 − 6000
    expect(session.elapsed(9000)).toBe(2000);
  });

  it("can be paused before the first key, and that time is not part of the run", () => {
    const session = fresh();
    expect(session.pause(500)).toBe(true);
    expect(session.elapsed(4000)).toBe(0);
    session.resume(5500); // 5 s
    session.input("t", 6000);

    // 6000 − 5000
    expect(session.startedAt).toBe(1000);
    expect(session.elapsed(6400)).toBe(400);
  });

  it("is paused once however often it is asked, and only carries on when it was paused", () => {
    const session = fresh();
    session.input("t", 1000);
    expect(session.resume(1200)).toBe(false);
    expect(session.pause(2000)).toBe(true);
    // The second call must not move the start of the pause.
    expect(session.pause(3000)).toBe(false);
    expect(session.resume(4000)).toBe(true);
    expect(session.resume(9000)).toBe(false);
    // 5000 − 1000 − 2000
    expect(session.elapsed(5000)).toBe(2000);
  });

  it("cannot be paused once it is over", () => {
    const session = fresh();
    const end = type(session, TEXT, 1000);
    expect(session.status).toBe("finished");

    expect(session.pause(end + 100)).toBe(false);
    expect(session.paused).toBe(false);
    expect(session.elapsed(end + 5000)).toBe(3000);
  });

  it("does not let a timed session run out while it is paused", () => {
    const session = fresh("go on and on and on and on", { ...RACE, end: { kind: "time", seconds: 5 } });
    session.input("g", 0);
    session.pause(3000);
    expect(session.tick(60_000).ended).toBeNull();

    session.resume(60_000);
    // 3 s were used before the pause, so 2 s are left.
    expect(session.tick(61_999).ended).toBeNull();
    expect(session.tick(62_000).ended).toBe("finished");
    expect(session.endedAt).toBe(5000);
  });

  it("ends by hand, and is recorded, on its own clock", () => {
    const running = fresh();
    running.input("t", 1000);
    running.pause(2000);
    running.resume(7000); // 5 s
    // 9000 − 5000
    expect(running.record(9000).endedAt).toBe(4000);

    running.finish(10_000);
    expect(running.endedAt).toBe(5000);
    expect(running.elapsed(99_000)).toBe(4000);
  });
});
