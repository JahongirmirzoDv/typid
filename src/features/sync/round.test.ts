import { describe, expect, it } from "vitest";
import { createRng } from "@/engine/rng";
import type { VimLight } from "@/content/vim/types";
import { DAY_MS } from "@/engine/review";
import { newVimKnowledge, recordVim, type VimKnowledge } from "@/engine/vimSkill";
import { betterVimBest, type VimBest, type VimDaily, type VimHabitNote } from "@/features/vim/notes";
import type { DayRow, KeyStatRow, KvRow, ResultRow } from "@/store/db";
import { DEFAULT_PROGRESS, type Progress } from "@/store/progress";
import { sameTables, type Tables } from "./merge";
import { NEVER_MET, joinProgress, joinTables, readSnapshot, syncRound, type LocalPort, type Past, type RemotePort, type Snapshot } from "./round";

const NOON = Date.UTC(2026, 11, 26, 12);
const DAYS = ["2026-12-24", "2026-12-25", "2026-12-26"];

/** A server that keeps one copy, and a network that can fail before or after the server has done its part. */
class Server {
  copy: { version: number; text: string } | null = null;
  versions = 0;
}

type Fault = "none" | "down" | "answer lost";

class Device implements LocalPort {
  tables: Tables = { results: [], days: [], keyStats: [], texts: [] };
  progress: Progress = { ...DEFAULT_PROGRESS };
  pastTables: Past<Tables> = NEVER_MET;
  pastProgress: Past<Progress> = NEVER_MET;
  revs = 0;
  fault: () => Fault = () => "none";

  constructor(
    public device: string,
    readonly server: Server,
  ) {}

  /** Waits for a quiet moment: how often it was asked, and what it waits for. */
  asked = 0;
  hold: Promise<void> = Promise.resolve();
  quiet() {
    this.asked++;
    return this.hold;
  }

  /** The browser's memory as it is now, for a crash or a copied profile. */
  photo() {
    return { tables: this.tables, progress: this.progress, pastTables: this.pastTables, pastProgress: this.pastProgress, device: this.device };
  }

  async join(theirs: Snapshot | null) {
    const rev = `${this.device}${++this.revs}`;
    const t = joinTables(this.pastTables, this.tables, theirs, { rev, device: this.device, line: `line-${rev}`, spare: `spare${rev}` });
    this.tables = t.merged;
    this.pastTables = t.past;
    // Storage writes of the two halves are apart in a browser too.
    await Promise.resolve();
    const p = joinProgress(this.pastProgress, this.progress, theirs, (t.merged.days ?? []) as DayRow[], t.stamp);
    this.progress = p.merged;
    this.pastProgress = p.past;
    this.device = t.stamp.name;
    return { next: { app: "typid-sync" as const, version: 1 as const, savedAt: NOON, ...t.stamp.marks, tables: t.sent, progress: p.merged }, changed: t.changed || p.changed };
  }

  known: string | null = null;
  remote: RemotePort = {
    fetch: async (known) => {
      await Promise.resolve();
      if (this.fault() !== "none") throw new Error("offline");
      const copy = this.server.copy;
      if (known !== null && copy && String(copy.version) === known) return "still";
      return copy ? { version: String(copy.version), snapshot: readSnapshot(JSON.parse(copy.text)) } : null;
    },
    store: async (snapshot, version) => {
      await Promise.resolve();
      const fault = this.fault();
      if (fault === "down") throw new Error("offline");
      if ((this.server.copy ? String(this.server.copy.version) : null) !== version) return "conflict";
      this.server.copy = { version: ++this.server.versions, text: JSON.stringify(snapshot) };
      if (fault === "answer lost") throw new Error("offline");
      return "stored";
    },
  };

  sync() {
    return syncRound(this, this.remote, this.known);
  }

  // What the site does when a learner practises.
  run(id: string, day: string, ms: number, xp: number) {
    const row = { id, at: NOON, day, kind: "test", mode: "time-30", wpm: 50, raw: 50, accuracy: 96, consistency: 1, durationMs: ms, chars: [10, 0, 0, 0], updatedAt: NOON } as ResultRow;
    const days = this.tables.days as DayRow[];
    const old = days.find((d) => d.day === day) ?? { day, activeMs: 0, runs: 0, chars: 0, xp: 0 };
    const stats = this.tables.keyStats as KeyStatRow[];
    const key = stats.find((s) => s.key === "e") ?? ({ layout: "qwerty", key: "e", n: 0, emaMs: 200, emaErr: 0, lastSeen: 0, updatedAt: 0 } as KeyStatRow);
    this.tables = {
      ...this.tables,
      results: [...(this.tables.results as ResultRow[]), row],
      days: [...days.filter((d) => d.day !== day), { ...old, activeMs: old.activeMs + ms, runs: old.runs + 1, chars: old.chars + 10, xp: old.xp + xp }],
      keyStats: [{ ...key, n: key.n + 3 }],
    } as Tables;
    this.progress = { ...this.progress, xp: this.progress.xp + xp };
  }

  delete(id: string) {
    const results = this.tables.results as ResultRow[];
    const row = results.find((r) => r.id === id);
    if (!row) return;
    this.tables = {
      ...this.tables,
      results: results.filter((r) => r !== row),
      days: (this.tables.days as DayRow[]).map((d) =>
        d.day === row.day ? { ...d, activeMs: d.activeMs - row.durationMs, runs: d.runs - 1, chars: d.chars - 10 } : d,
      ),
    } as Tables;
  }

  get ids() {
    return (this.tables.results as ResultRow[]).map((r) => r.id).sort();
  }
  get xp() {
    return this.progress.xp;
  }
  get day() {
    return (this.tables.days as DayRow[]).find((d) => d.day === DAYS[2]);
  }
}

const two = () => {
  const server = new Server();
  return { server, a: new Device("a", server), b: new Device("b", server) };
};

describe("syncRound", () => {
  it("brings one device's progress to another", async () => {
    const { a, b } = two();
    a.run("r1", DAYS[2], 1000, 5);
    await a.sync();
    await b.sync();
    expect([b.ids, b.xp, b.day?.runs]).toEqual([["r1"], 5, 1]);
  });

  it("puts together what both did, and settles", async () => {
    const { a, b, server } = two();
    a.run("r1", DAYS[2], 1000, 5);
    await a.sync();
    await b.sync();
    a.run("r2", DAYS[2], 2000, 7);
    b.run("r3", DAYS[2], 4000, 11);
    await a.sync();
    await b.sync();
    await a.sync();
    for (const d of [a, b]) expect([d.ids, d.xp, d.day]).toEqual([["r1", "r2", "r3"], 23, { day: DAYS[2], activeMs: 7000, runs: 3, chars: 30, xp: 23 }]);
    // Nothing new to say: nothing is written.
    const written = server.versions;
    await a.sync();
    await b.sync();
    expect(server.versions).toBe(written);
  });

  it("counts nothing twice when the server stored a copy but its answer was lost", async () => {
    const { a, b } = two();
    a.run("r1", DAYS[2], 1000, 5);
    await a.sync();
    await b.sync();
    a.run("r2", DAYS[2], 1000, 7);
    let calls = 0;
    a.fault = () => (++calls === 2 ? "answer lost" : "none");
    await expect(a.sync()).rejects.toThrow("offline");
    a.fault = () => "none";
    a.run("r3", DAYS[2], 1000, 9);

    // Another device has built on that copy before the first one asks again.
    b.run("r4", DAYS[2], 1000, 100);
    await b.sync();
    await a.sync();
    await b.sync();
    for (const d of [a, b]) expect([d.xp, d.day?.runs]).toEqual([121, 4]);
  });

  it("starts over when another device was quicker", async () => {
    const { a, b } = two();
    a.run("r1", DAYS[2], 1000, 5);
    b.run("r2", DAYS[2], 1000, 7);
    await Promise.all([a.sync(), b.sync()]);
    await Promise.all([a.sync(), b.sync()]);
    // They met with no common past: the larger number of points, or the sum of the days if that is more.
    expect([a.ids, b.ids]).toEqual([["r1", "r2"], ["r1", "r2"]]);
    expect(a.day?.runs).toBe(2);
    expect(a.xp).toBe(b.xp);
  });

  it("carries a delete, and counts it once when both devices deleted the same result", async () => {
    const { a, b } = two();
    a.run("r1", DAYS[2], 1000, 5);
    a.run("r2", DAYS[2], 2000, 5);
    await a.sync();
    await b.sync();
    a.delete("r1");
    b.delete("r1");
    await a.sync();
    await b.sync();
    await a.sync();
    for (const d of [a, b]) expect([d.ids, d.day?.runs, d.day?.activeMs, d.xp]).toEqual([["r2"], 1, 2000, 10]);
  });

  it("deletes nothing when the copy on the server was removed and started again by a device that was behind", async () => {
    const { a, b, server } = two();
    a.run("r1", DAYS[2], 1000, 5);
    await a.sync();
    await b.sync();
    a.run("r2", DAYS[2], 1000, 5);
    await a.sync();
    // Once more, so that the first device has seen its own second run in the copy.
    await a.sync();
    server.copy = null;
    await b.sync();
    await a.sync();
    await b.sync();
    expect([a.ids, b.ids]).toEqual([["r1", "r2"], ["r1", "r2"]]);
    expect([a.xp, b.xp]).toEqual([10, 10]);
  });

  it("carries a change to the progress alone", async () => {
    const { a, b } = two();
    a.run("r1", DAYS[2], 1000, 5);
    await a.sync();
    await b.sync();
    a.progress = { ...a.progress, certificateName: "Sam" };
    expect(await a.sync()).toBe("stored");
    await b.sync();
    expect(b.progress.certificateName).toBe("Sam");
  });

  it("counts points once after a crash that took back what the browser had not yet written down", async () => {
    const { a, b } = two();
    await a.sync();
    a.run("r1", DAYS[2], 1000, 21);
    await a.sync();
    const { progress, pastProgress } = a.photo();
    a.run("r2", DAYS[2], 1000, 6);
    await a.sync();
    // The database is on the disk; localStorage is as it was one round ago.
    Object.assign(a, { progress, pastProgress });
    await a.sync();
    await b.sync();
    for (const d of [a, b]) expect([d.xp, d.day?.xp, d.day?.runs]).toEqual([27, 27, 2]);
  });

  it("gives lost points back once at most, when two devices crashed before either had synced again", async () => {
    const { a, b } = two();
    const c = new Device("c", a.server);
    for (const d of [a, b, c]) await d.sync();
    const [memoryOfB, memoryOfC] = [b.photo(), c.photo()];
    // Points that only the days still know of: the browser of `a` lost them from its progress.
    const before = a.progress;
    a.run("r1", DAYS[2], 1000, 27);
    a.progress = before;
    a.run("r2", DAYS[2], 1000, 10);
    // These two stored something after the moment their browser falls back to.
    b.run("b1", DAYS[2], 1000, 1);
    c.run("c1", DAYS[2], 1000, 1);
    for (const d of [a, b, c, a, b, c]) await d.sync();
    for (const [d, memory] of [[b, memoryOfB], [c, memoryOfC]] as const) Object.assign(d, { progress: memory.progress, pastProgress: memory.pastProgress });
    b.run("r3", DAYS[2], 1000, 5);
    let calls = 0;
    b.fault = () => (++calls === 2 ? "down" : "none");
    await expect(b.sync()).rejects.toThrow();
    b.fault = () => "none";
    await c.sync();
    for (const d of [b, a, c, b]) await d.sync();
    // 27 + 10 + 1 + 1 + 5 were earned.
    for (const d of [a, b, c]) expect(d.xp).toBeLessThanOrEqual(44);
    expect(new Set([a.xp, b.xp, c.xp]).size).toBe(1);
  });

  it("counts everything once when a browser was copied to a new computer, and gives the copy a name of its own", async () => {
    const { a, server } = two();
    await a.sync();
    a.run("r1", DAYS[2], 1000, 100);
    await a.sync();
    const copy = new Device("a", server);
    Object.assign(copy, structuredClone(a.photo()));
    copy.revs = 1000;
    a.run("r2", DAYS[2], 1000, 10);
    copy.run("r3", DAYS[2], 1000, 7);
    for (let i = 0; i < 4; i++) for (const d of [a, copy]) await d.sync();
    expect(copy.device).not.toBe(a.device);
    expect([a.ids, copy.ids]).toEqual([["r1", "r2", "r3"], ["r1", "r2", "r3"]]);
    // The first time the two meet the larger count stays; no count is ever added twice.
    expect(a.xp).toBe(copy.xp);
    expect(a.xp).toBeGreaterThanOrEqual(110);
    expect(a.xp).toBeLessThanOrEqual(117);
    a.run("r4", DAYS[2], 1000, 5);
    copy.run("r5", DAYS[2], 1000, 5);
    const before = a.xp - 5;
    for (let i = 0; i < 3; i++) for (const d of [a, copy]) await d.sync();
    expect([a.xp, copy.xp]).toEqual([before + 10, before + 10]);
  });

  it("deletes nothing and takes no points back when the server returns an older copy", async () => {
    const { a, b, server } = two();
    a.run("r1", DAYS[2], 1000, 5);
    await a.sync();
    await b.sync();
    const old = structuredClone(server.copy);
    for (let i = 2; i < 9; i++) a.run(`r${i}`, DAYS[2], 1000, 5);
    await a.sync();
    await b.sync();
    await a.sync();
    server.copy = { ...old!, version: ++server.versions };
    for (const d of [a, b, a, b]) await d.sync();
    for (const d of [a, b]) expect([d.ids.length, d.xp]).toEqual([8, 40]);
    // And from there on a delete is a delete again.
    a.delete("r1");
    for (const d of [a, b, a]) await d.sync();
    expect([a.ids.length, b.ids.length]).toEqual([7, 7]);
  });

  it("asks for the copy once, and leaves it at that when it is still the one this device knows", async () => {
    const { a, b, server } = two();
    a.run("r1", DAYS[2], 1000, 5);
    await a.sync();
    const fetched: (string | null)[] = [];
    const { fetch } = b.remote;
    b.remote.fetch = (known) => (fetched.push(known), fetch(known));
    b.known = String(server.copy!.version);
    expect(await b.sync()).toBe("same");
    expect([fetched, b.ids]).toEqual([[b.known], []]);
    // Something new: it comes with the answer to that same question.
    a.run("r2", DAYS[2], 1000, 5);
    await a.sync();
    fetched.length = 0;
    await b.sync();
    expect([fetched, b.ids]).toEqual([[b.known], ["r1", "r2"]]);
  });

  /** Two devices that hold the same 1000 points, because the learner once moved them with a backup file. */
  const sameHistory = () => {
    const { a, b, server } = two();
    const c = new Device("c", server);
    a.run("old", DAYS[0], 1000, 1000);
    Object.assign(b, structuredClone({ tables: a.tables, progress: a.progress }));
    c.run("school", DAYS[1], 1000, 3);
    return { a, b, c, server };
  };
  const total = (d: Device) => [d.xp, (d.tables.days as DayRow[]).reduce((sum, x) => sum + x.xp, 0), (d.tables.keyStats as KeyStatRow[])[0].n];

  it("does not add a shared history twice when the first saving of a joining device fails", async () => {
    const { a, b, c } = sameHistory();
    await c.sync();
    let calls = 0;
    a.fault = () => (++calls === 2 ? "down" : "none");
    await expect(a.sync()).rejects.toThrow();
    a.fault = () => "none";
    await b.sync();
    for (const d of [a, b, c, a, b, c]) await d.sync();
    for (const d of [a, b, c]) expect(total(d)).toEqual([1003, 1003, 3]);
  });

  it("does not add it twice when both join in the same moment", async () => {
    const { a, b, c } = sameHistory();
    await c.sync();
    await Promise.all([a.sync(), b.sync()]);
    for (const d of [a, b, c, a, b, c]) await d.sync();
    for (const d of [a, b, c]) expect(total(d)).toEqual([1003, 1003, 3]);
  });

  it("does not add it twice when the copy was deleted and started again by a device that was behind", async () => {
    const { a, b, c, server } = sameHistory();
    for (const d of [a, b, c, a, b, c]) await d.sync();
    a.run("new", DAYS[2], 1000, 10);
    await a.sync();
    server.copy = null;
    await c.sync();
    let calls = 0;
    a.fault = () => (++calls === 2 ? "down" : "none");
    await expect(a.sync()).rejects.toThrow();
    a.fault = () => "none";
    await b.sync();
    for (const d of [a, b, c, a, b, c]) await d.sync();
    for (const d of [a, b, c]) expect(d.xp).toBe(1013);
  });

  it("counts nothing twice after the server went back, for a device that has not noticed yet either", async () => {
    const { a, b, server } = two();
    a.run("r1", DAYS[2], 1000, 100);
    for (const d of [a, b, a, b]) await d.sync();
    const old = structuredClone(server.copy!);
    b.run("r2", DAYS[2], 1000, 1000);
    await b.sync();
    await a.sync();
    server.copy = { ...old, version: ++server.versions };
    for (const d of [a, b, a, b]) await d.sync();
    for (const d of [a, b]) expect([d.ids, d.xp, d.day?.xp]).toEqual([["r1", "r2"], 1100, 1100]);
    // From here on a delete travels again.
    b.delete("r1");
    for (const d of [b, a]) await d.sync();
    expect(a.ids).toEqual(["r2"]);
  });

  it.each(["fails", "comes too late"])("counts the points of both when the first saving of a joining device %s and the other one goes on", async (what) => {
    const { a, b } = two();
    a.run("a1", DAYS[0], 1000, 100);
    await a.sync();
    b.run("b1", DAYS[1], 1000, 200);
    const later = async () => {
      a.run("a2", DAYS[2], 1000, 1000);
      await a.sync();
    };
    if (what === "fails") {
      let calls = 0;
      b.fault = () => (++calls === 2 ? "down" : "none");
      await expect(b.sync()).rejects.toThrow();
      b.fault = () => "none";
      await later();
    } else {
      const store = b.remote.store;
      let calls = 0;
      b.remote.store = async (next, version) => {
        if (++calls === 1) await later();
        return store(next, version);
      };
    }
    for (const d of [b, a, b, a]) await d.sync();
    for (const d of [a, b]) expect([d.ids, d.xp]).toEqual([["a1", "a2", "b1"], 100 + 200 + 1000]);
  });

  it.each(["fails", "comes too late"])("counts nothing twice after the server went back, also when the first saving after that %s", async (what) => {
    const { a, b, server } = two();
    a.run("r1", DAYS[2], 1000, 100);
    for (const d of [a, b, a, b]) await d.sync();
    const old = structuredClone(server.copy!);
    b.run("r2", DAYS[2], 1000, 1000);
    for (const d of [b, a]) await d.sync();
    server.copy = { ...old, version: ++server.versions };
    let calls = 0;
    if (what === "fails") {
      a.fault = () => (++calls === 2 ? "down" : "none");
      await expect(a.sync()).rejects.toThrow();
      a.fault = () => "none";
    } else {
      const store = a.remote.store;
      // The old copy is stored once more, by whoever: a has to look again.
      a.remote.store = async (next, version) => {
        if (++calls === 1) server.copy = { ...server.copy!, version: ++server.versions };
        return store(next, version);
      };
    }
    for (const d of [a, b, a, b]) await d.sync();
    for (const d of [a, b]) expect([d.ids, d.xp, d.day?.xp]).toEqual([["r1", "r2"], 1100, 1100]);
  });

  describe("with practice that reached the copy by another way than from the device that did it", () => {
    /** What tells that it is the same practice: a test's result, or a game's score. */
    const kinds = ["results", "scores"] as const;
    const practise = (d: Device, kind: (typeof kinds)[number]) => {
      if (kind === "results") return d.run("r2", DAYS[2], 1000, 1000);
      d.tables = { ...d.tables, scores: [{ id: "s2", game: "word-rain", score: 40, at: NOON }], days: (d.tables.days as DayRow[]).map((day) => ({ ...day, xp: day.xp + 1000 })) } as Tables;
      d.progress = { ...d.progress, xp: d.progress.xp + 1000 };
    };
    const isRight = (d: Device, kind: (typeof kinds)[number]) =>
      expect([d.ids, (d.tables.scores ?? []).length, d.xp, d.day?.xp]).toEqual(kind === "results" ? [["r1", "r2"], 0, 1100, 1100] : [["r1"], 1, 1100, 1100]);

    it.each(kinds)("counts %s once when the server went back and one of the two had turned sync off and on", async (kind) => {
      const { a, b, server } = two();
      a.run("r1", DAYS[2], 1000, 100);
      for (const d of [a, b, a, b]) await d.sync();
      const old = structuredClone(server.copy!);
      practise(b, kind);
      for (const d of [b, a]) await d.sync();
      server.copy = { ...old, version: ++server.versions };
      [a.pastTables, a.pastProgress, a.device] = [NEVER_MET, NEVER_MET, "a-again"];
      // The first brings what b did, though nothing in the copy came from b since.
      for (const d of [a, b, a, b]) await d.sync();
      for (const d of [a, b]) isRight(d, kind);
      // They go on from there: what is done now counts, once, and a delete travels.
      b.run("r3", DAYS[2], 1000, 7);
      b.delete("r1");
      for (const d of [b, a, b]) await d.sync();
      for (const d of [a, b]) expect([d.ids, d.xp]).toEqual([kind === "results" ? ["r2", "r3"] : ["r3"], 1107]);
    });

    it.each(kinds)("counts %s once when a backup of them was restored on the other device before they were sent", async (kind) => {
      const { a, b } = two();
      a.run("r1", DAYS[2], 1000, 100);
      for (const d of [a, b, a, b]) await d.sync();
      practise(b, kind);
      [a.tables, a.progress, a.pastTables, a.pastProgress] = [b.tables, b.progress, NEVER_MET, NEVER_MET];
      for (const d of [a, b, a, b]) await d.sync();
      for (const d of [a, b]) isRight(d, kind);
    });
  });

  it("deletes nothing when the server went back, and a device that lost its last moments stores as many copies again", async () => {
    const { a, b, server } = two();
    a.run("r1", DAYS[2], 1000, 100);
    for (const d of [a, b, a, b]) await d.sync();
    const old = structuredClone(server.copy!);
    const before = b.photo();
    b.run("r2", DAYS[2], 1000, 1000);
    for (const d of [b, a]) await d.sync();
    server.copy = { ...old, version: ++server.versions };
    Object.assign(b, before);
    // For b everything fits together. Only a can know that the copy is another one than it met.
    b.run("r3", DAYS[2], 1000, 5);
    for (const d of [b, a, b, a]) await d.sync();
    for (const d of [a, b]) {
      expect(d.ids).toEqual(["r1", "r2", "r3"]);
      // Of what two sides counted on one day the larger number stays.
      expect(d.xp).toBeGreaterThanOrEqual(1100);
      expect(d.xp).toBeLessThanOrEqual(1105);
    }
  });

  describe("when the server went back, and a third device has stored more than was lost before anyone noticed", () => {
    /** Everything is worth 1 point, but for r2: that is 1000, and only a and b have seen it. */
    const story = async (looksAgain: boolean) => {
      const { a, b, server } = two();
      const c = new Device("c", server);
      const all = [a, b, c];
      all.forEach((d, i) => d.run(`${d.device}0`, DAYS[i], 1000, 1));
      for (const d of [...all, ...all]) await d.sync();
      const old = structuredClone(server.copy!);
      b.run("r2", DAYS[2], 1000, 1000);
      for (const d of [b, a]) await d.sync();
      a.run("a1", DAYS[2], 1000, 1);
      await a.sync();
      // Then it knows that its own copy arrived.
      if (looksAgain) await a.sync();
      server.copy = { ...old, version: ++server.versions };
      for (const id of ["c1", "c2", "c3"]) {
        c.run(id, DAYS[2], 1000, 1);
        await c.sync();
      }
      return { a, b, c };
    };
    const right = 3 + 1000 + 1 + 3;
    /** After that, what two sides counted on one day cannot be told apart: a has 1001 more, c has 3. The larger number stays, and never the sum. */
    const isRight = (d: Device) => {
      expect(d.ids).toEqual(["a0", "a1", "b0", "c0", "c1", "c2", "c3", "r2"]);
      expect(d.xp).toBeLessThanOrEqual(right);
      expect(d.xp).toBeGreaterThanOrEqual(right - 3);
    };

    it.each([true, false])("counts nothing twice (looked again: %s)", async (looksAgain) => {
      const { a, b, c } = await story(looksAgain);
      for (const d of [a, b, c, a, b, c]) await d.sync();
      [a, b, c].forEach(isRight);
    });

    it.each([true, false])("keeps what only the device that stays away had stored (looked again: %s)", async (looksAgain) => {
      const { a, c } = await story(looksAgain);
      for (const d of [a, c, a, c]) await d.sync();
      [a, c].forEach(isRight);
    });
  });

  it("checks its own rows before it sends them, so that one odd row does not make every copy suspect", async () => {
    const { a, b, server } = two();
    a.run("r1", DAYS[2], 1000, 5);
    a.run("r2", DAYS[2], 1000, 5);
    a.tables = { ...a.tables, missedWords: [{ word: "x".repeat(210), count: 1, lastAt: NOON }] } as Tables;
    await a.sync();
    a.delete("r1");
    await a.sync();
    expect(a.ids).toEqual(["r2"]);
    const written = server.versions;
    for (const d of [b, a, b]) await d.sync();
    expect([b.ids, server.versions]).toEqual([["r2"], written]);
  });

  it("does not trust its memory when other data was put in its place behind its back", () => {
    const { a } = two();
    a.run("r1", DAYS[2], 1000, 5);
    const copy = readSnapshot({ app: "typid-sync", version: 1, savedAt: NOON, rev: "3~a1", line: "l", turn: 3, seen: { a: "3~a1" }, tables: a.tables, progress: a.progress });
    const past: Past<Tables> = { line: "l", seen: { a: "3~a1" }, known: "3~a1", base: a.tables, sent: null };
    const names = { rev: "a2", device: "a", line: "x", spare: "s" };
    expect(joinTables(past, {}, copy, names).merged.results).toEqual([]);
    const { merged, stamp } = joinTables(past, {}, copy, { ...names, forgot: true });
    expect((merged.results as ResultRow[]).map((r) => r.id)).toEqual(["r1"]);
    const before: Past<Progress> = { line: "l", seen: { a: "3~a1" }, known: "3~a1", base: a.progress, sent: null };
    expect(joinProgress(before, { ...DEFAULT_PROGRESS, xp: 1 }, copy, [], stamp).merged.xp).toBe(5);
  });

  it("waits for a quiet moment before the work that can be felt while typing", async () => {
    const { a, server } = two();
    a.run("r1", DAYS[2], 1000, 5);
    let go: () => void = () => undefined;
    a.hold = new Promise((resolve) => (go = resolve));
    const round = a.sync();
    for (let i = 0; i < 20; i++) await Promise.resolve();
    expect([a.asked, server.copy, a.pastTables.line]).toEqual([1, null, null]);
    go();
    await round;
    // Once before putting together, and once before locking.
    expect(a.asked).toBe(2);
  });

  it("gives up after a few tries when others are always quicker, with nothing lost", async () => {
    const { a } = two();
    a.run("r1", DAYS[2], 1000, 5);
    a.remote.store = async () => "conflict";
    await expect(a.sync()).rejects.toThrow(/busy/);
    expect([a.ids, a.xp]).toEqual([["r1"], 5]);
  });
});

describe("many devices, a bad network, and a long time", () => {
  /** Plays out one story from a seed and checks that every device ends with exactly what was done. */
  async function story(seed: string) {
    const random = createRng(seed);
    const rng = () => random.next();
    const pick = <T,>(list: readonly T[]): T => list[Math.floor(rng() * list.length)];
    const server = new Server();
    const devices = ["a", "b", "c"].map((name) => new Device(name, server));
    // They meet before anyone practises, so all points have one common past.
    for (const d of devices) await d.sync();

    const made = new Map<string, { day: string; ms: number }>();
    let points = 0;
    let presses = 0;
    let n = 0;
    for (const d of devices) {
      d.fault = () => {
        const x = rng();
        return x < 0.12 ? "down" : x < 0.24 ? "answer lost" : "none";
      };
    }
    const running: Promise<unknown>[] = [];
    for (let step = 0; step < 120; step++) {
      const d = pick(devices);
      const what = rng();
      if (what < 0.45) {
        const id = `r${++n}`;
        const [day, ms, xp] = [pick(DAYS), 1000 + Math.floor(rng() * 9000), Math.floor(rng() * 50)];
        d.run(id, day, ms, xp);
        made.set(id, { day, ms });
        points += xp;
        presses += 3;
      } else if (what < 0.52 && d.ids.length > 0) {
        const id = pick(d.ids);
        d.delete(id);
        made.delete(id);
      } else if (!busy.has(d)) {
        // Not waited for: rounds of different devices run through each other, and through practice.
        busy.add(d);
        running.push(d.sync().catch(() => undefined).finally(() => busy.delete(d)));
      }
      for (let i = Math.floor(rng() * 6); i > 0; i--) await Promise.resolve();
    }
    await Promise.all(running);
    for (const d of devices) d.fault = () => "none";
    for (let i = 0; i < 2; i++) for (const d of devices) await d.sync();

    const [first] = devices;
    for (const d of devices) {
      expect(d.ids, `${seed} ${d.device} results`).toEqual([...made.keys()].sort());
      expect(d.xp, `${seed} ${d.device} points`).toBe(points);
      expect((d.tables.keyStats as KeyStatRow[])[0]?.n ?? 0, `${seed} ${d.device} presses`).toBe(presses);
      for (const day of DAYS) {
        const mine = [...made.values()].filter((r) => r.day === day);
        const row = (d.tables.days as DayRow[]).find((x) => x.day === day);
        expect([row?.runs ?? 0, row?.activeMs ?? 0], `${seed} ${d.device} ${day}`).toEqual([mine.length, mine.reduce((s, r) => s + r.ms, 0)]);
      }
      expect(sameTables(d.tables, first.tables), `${seed} ${d.device} same`).toBe(true);
    }
  }
  const busy = new Set<Device>();

  it("ends with every device holding exactly what was done, in 300 different stories", async () => {
    for (let i = 0; i < 300; i++) {
      busy.clear();
      await story(`story ${i}`);
    }
  }, 60_000);
});

/** A device whose learner does Vim. Its notes are written the way `features/vim/store.ts` writes them. */
class VimDevice extends Device {
  note<T>(key: string): T | undefined {
    return ((this.tables.kv ?? []) as KvRow[]).find((row) => row.key === key)?.value as T | undefined;
  }
  protected change<T>(key: string, at: number, change: (old: T | undefined) => T) {
    const kv = (this.tables.kv ?? []) as KvRow[];
    this.tables = { ...this.tables, kv: [...kv.filter((row) => row.key !== key), { key, value: change(this.note<T>(key)), updatedAt: at }] } as Tables;
  }
  skill(id: string) {
    return this.note<VimKnowledge>(`vim.skill.${id}`);
  }
  meet(id: string, at: number) {
    this.change<VimKnowledge>(`vim.skill.${id}`, at, (old) => old ?? newVimKnowledge(id, at));
  }
  use(id: string, right: boolean, at: number, light: VimLight = "do") {
    const day = new Date(at).toISOString().slice(0, 10);
    const moment = { now: at, day, until: Date.parse(`${day}T23:59:59.999Z`), lights: ["know", "do", "choose"] as const };
    this.change<VimKnowledge>(`vim.skill.${id}`, at, (old) => recordVim(old ?? newVimKnowledge(id, at), light, right, moment));
  }
  habit(id: string, at: number) {
    this.change<VimHabitNote>(`vim.habit.${id}`, at, (old) => ({ id, n: (old?.n ?? 0) + 1, fixed: old?.fixed ?? 0, last: at }));
  }
  best(id: string, keys: number, at: number) {
    const now = { keys, ms: 1000, at };
    this.change<VimBest>(`vim.best.${id}`, at, (old) => (old ? betterVimBest(old, now) : now));
  }
  daily(day: string, keys: number, at: number) {
    this.change<VimDaily>("vim.daily", at, (old) => ({ [day]: { at, keys, reached: true }, ...old }));
  }
}

/** The same site before there was Vim: to it these notes are like any other, and of two the newer one stays. */
class OldDevice extends VimDevice {
  private rename(tables: Tables, from: string, to: string): Tables {
    const kv = ((tables.kv ?? []) as KvRow[]).map((row) => (row.key.startsWith(from) ? { ...row, key: to + row.key.slice(from.length) } : row));
    return { ...tables, kv } as Tables;
  }
  async join(theirs: Snapshot | null) {
    // Under a name that no rule is for.
    this.tables = this.rename(this.tables, "vim.", "unknown.");
    const out = await super.join(theirs && { ...theirs, tables: this.rename(theirs.tables, "vim.", "unknown.") });
    this.tables = this.rename(this.tables, "unknown.", "vim.");
    return { ...out, next: { ...out.next, tables: this.rename(out.next.tables, "unknown.", "vim.") } };
  }
}

describe("notes about Vim on several devices", () => {
  const twoVim = () => {
    const server = new Server();
    return { server, a: new VimDevice("a", server), b: new VimDevice("b", server) };
  };
  const at = (days: number) => NOON + days * DAY_MS;

  it("count what both did, once", async () => {
    const { a, b } = twoVim();
    a.meet("find", at(0));
    await a.sync();
    await b.sync();
    a.use("find", true, at(1));
    b.use("find", true, at(1) + 5);
    b.use("find", false, at(2), "know");
    for (const d of [a, b, a]) await d.sync();
    for (const d of [a, b]) {
      expect(d.skill("find")).toMatchObject({ introduced: at(0), used: 2, missed: 1, do: { streak: 1 }, review: { box: 0, due: at(2), last: at(2) } });
    }
    expect(sameTables(a.tables, b.tables)).toBe(true);
  });

  it("take the larger count when two devices meet that have never met", async () => {
    const { a, b } = twoVim();
    for (const n of [1, 2, 3]) a.use("find", true, at(n));
    // The learner moved with a backup file, and went on on both.
    b.tables = structuredClone(a.tables);
    b.use("find", true, at(4));
    a.habit("steps-down", at(4));
    for (const d of [a, b, a, b]) await d.sync();
    for (const d of [a, b]) expect([d.skill("find")?.used, d.skill("find")?.do.lit, d.note<VimHabitNote>("vim.habit.steps-down")?.n]).toEqual([4, true, 1]);
  });

  it("add up a note that is new on both", async () => {
    const { a, b } = twoVim();
    for (const d of [a, b, a]) await d.sync();
    a.use("till", true, at(1));
    a.use("till", true, at(2));
    b.use("till", true, at(1) + 9);
    a.habit("steps-down", at(1));
    b.habit("steps-down", at(2));
    a.daily("2026-12-27", 9, at(1) + 50);
    b.daily("2026-12-27", 6, at(1));
    a.best("golf-swap", 8, at(1));
    b.best("golf-swap", 11, at(2));
    for (const d of [a, b, a]) await d.sync();
    for (const d of [a, b]) {
      expect(d.skill("till")).toMatchObject({ introduced: at(1), used: 3 });
      expect(d.note("vim.habit.steps-down")).toEqual({ id: "steps-down", n: 2, fixed: 0, last: at(2) });
      expect(d.note("vim.daily")).toEqual({ "2026-12-27": { at: at(1), keys: 6, reached: true } });
      expect(d.note("vim.best.golf-swap")).toEqual({ keys: 8, ms: 1000, at: at(1) });
    }
  });

  it("go through a device with an older version of the site unharmed", async () => {
    const { a, b, server } = twoVim();
    const old = new OldDevice("old", server);
    for (const d of [a, old, b]) await d.sync();
    a.use("find", true, at(1));
    a.progress = { ...a.progress, units: { "vim-find": { stars: 3, checkPassed: true, bestAccuracy: 100, bestWpm: 0, attempts: 1, completedAt: at(1) } } };
    for (const d of [a, old]) await d.sync();
    expect(old.skill("find")?.used).toBe(1);
    a.use("find", true, at(2));
    b.use("find", true, at(3));
    old.run("typed", DAYS[2], 1000, 5);
    for (const d of [old, a, old, b, old, a, old]) await d.sync();
    for (const d of [a, b, old]) {
      expect(d.skill("find")).toMatchObject({ used: 3 });
      expect(d.ids).toEqual(["typed"]);
      expect(d.progress.units["vim-find"].checkPassed).toBe(true);
    }
  });

  /** One story from a seed: two devices that do Vim, and an old one that hands everything on, over a bad network. */
  async function vimStory(seed: string) {
    const random = createRng(seed);
    const rng = () => random.next();
    const pick = <T,>(list: readonly T[]): T => list[Math.floor(rng() * list.length)];
    const server = new Server();
    const [a, b, old] = [new VimDevice("a", server), new VimDevice("b", server), new OldDevice("old", server)];
    const devices = [a, b, old];
    for (const d of devices) await d.sync();
    for (const d of devices) {
      d.fault = () => {
        const x = rng();
        return x < 0.12 ? "down" : x < 0.24 ? "answer lost" : "none";
      };
    }
    const count = new Map<string, number>();
    const add = (what: string) => void count.set(what, (count.get(what) ?? 0) + 1);
    const first: Record<string, number> = {};
    let fewest = Infinity;
    let lit = false;
    const busy = new Set<Device>();
    const running: Promise<unknown>[] = [];
    for (let step = 0; step < 100; step++) {
      // A little later every time, over about five days.
      const now = at(step / 20);
      const day = new Date(now).toISOString().slice(0, 10);
      const d = pick([a, b]);
      const what = rng();
      if (what < 0.3) {
        // Never missed: once this light is on, it must stay on.
        d.use("find", true, now);
        add("find used");
        lit ||= d.skill("find")!.do.lit;
      } else if (what < 0.42) {
        const right = rng() < 0.6;
        d.use("till", right, now);
        add(right ? "till used" : "till missed");
      } else if (what < 0.5) {
        d.habit("steps-down", now);
        add("habit");
      } else if (what < 0.55) {
        const keys = 5 + Math.floor(rng() * 20);
        d.best("golf-swap", keys, now);
        fewest = Math.min(fewest, keys);
      } else if (what < 0.6) {
        d.daily(day, step, now);
        first[day] ??= now;
      } else {
        const who = pick(devices);
        if (!busy.has(who)) {
          busy.add(who);
          running.push(who.sync().catch(() => undefined).finally(() => busy.delete(who)));
        }
      }
      for (let i = Math.floor(rng() * 6); i > 0; i--) await Promise.resolve();
    }
    await Promise.all(running);
    for (const d of devices) d.fault = () => "none";
    for (let i = 0; i < 2; i++) for (const d of devices) await d.sync();

    for (const d of devices) {
      const where = `${seed} ${d.device}`;
      expect(d.skill("find")?.used ?? 0, where).toBe(count.get("find used") ?? 0);
      if (lit) expect(d.skill("find")!.do.lit, where).toBe(true);
      expect([d.skill("till")?.used ?? 0, d.skill("till")?.missed ?? 0], where).toEqual([count.get("till used") ?? 0, count.get("till missed") ?? 0]);
      expect(d.note<VimHabitNote>("vim.habit.steps-down")?.n ?? 0, where).toBe(count.get("habit") ?? 0);
      expect(d.note<VimBest>("vim.best.golf-swap")?.keys ?? Infinity, where).toBe(fewest);
      expect(Object.fromEntries(Object.entries(d.note<VimDaily>("vim.daily") ?? {}).map(([k, v]) => [k, v.at])), where).toEqual(first);
      expect(sameTables(d.tables, a.tables), where).toBe(true);
    }
  }

  it("end up holding exactly what was done, in 200 different stories", async () => {
    for (let i = 0; i < 200; i++) await vimStory(`vim ${i}`);
  }, 60_000);
});

describe("readSnapshot", () => {
  const good = { app: "typid-sync", version: 1, savedAt: NOON, rev: "3~a1", line: "l", turn: 3, seen: { a: "3~a1" }, tables: {}, progress: {} };

  it("leaves out rows that would break a page, and then deletes nothing for lacking them", () => {
    const { a, server } = two();
    a.run("r1", DAYS[2], 1000, 5);
    a.run("r2", DAYS[2], 1000, 5);
    const [ok, bad] = a.tables.results as ResultRow[];
    const read = readSnapshot({ ...good, tables: { results: [ok, { ...bad, chars: "no", wpm: "fast" }, null], days: [{ day: 5 }], texts: "x" } });
    expect((read.tables.results as ResultRow[]).map((r) => r.id)).toEqual(["r1"]);
    expect(read.sound).toBe(false);
    expect(readSnapshot({ ...good, tables: a.tables }).sound).toBe(true);

    const past: Past<Tables> = { line: "l", seen: { a: "3~a1" }, known: "3~a1", base: a.tables, sent: null };
    const { merged } = joinTables(past, a.tables, read, { rev: "a2", device: "a", line: "x", spare: "s" });
    expect((merged.results as ResultRow[]).map((r) => r.id).sort()).toEqual(["r1", "r2"]);
    expect(server.copy).toBeNull();
  });


  it("fills in progress that is missing parts, and drops what it does not know", () => {
    expect(readSnapshot({ ...good, progress: { xp: 5, units: "no" }, extra: 1 })).toMatchObject({ rev: "3~a1", seen: { a: "3~a1" }, progress: { xp: 5, units: {} } });
  });

  it("refuses a copy from a newer version, and something that is not a copy", () => {
    expect(() => readSnapshot({ ...good, version: 2 })).toThrow(/newer/);
    for (const bad of [null, [], {}, { ...good, app: "typid" }, { ...good, tables: [] }, { ...good, rev: 5 }, { ...good, turn: "9" }]) expect(() => readSnapshot(bad)).toThrow(/not a copy/);
  });
});
