import Dexie from "dexie";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { computeStats } from "@/engine/stats";
import { session, type } from "@/engine/testing";
import { worker, type Env } from "../../../worker/sync";
import { sqlite } from "../../../worker/testing";

/** One browser: its own storage, its own database, its own copy of the site's code. */
async function browser() {
  const kept = new Map<string, string>();
  const localStorage = {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  };
  const enter = () => vi.stubGlobal("localStorage", localStorage);
  enter();
  // Dexie looks for the browser's database once, when it is loaded: give each browser one of its own.
  Dexie.dependencies.indexedDB = new IDBFactory();
  Dexie.dependencies.IDBKeyRange = IDBKeyRange;
  vi.resetModules();
  const [engine, db, { useProgress }, { readSync, updateSync }, backup, { newCode }] = [
    await import("./engine"),
    await import("@/store/db"),
    await import("@/store/progress"),
    await import("@/store/syncState"),
    await import("@/store/backup"),
    await import("./code"),
  ];
  await db.recentResults();
  await useProgress.persist.rehydrate();
  const it = {
    enter, engine, db, useProgress, readSync, updateSync, backup, newCode, kept,
    /** A finished run, as `completeRun` saves and rewards it. */
    async run(mode: string, xp: number, at: number) {
      enter();
      const s = session("cat dog");
      type(s, "cat dog", 0, 150);
      const row = await db.saveRun({ kind: "test", mode, stats: computeStats(s.record()), at, xp });
      useProgress.getState().addXp(xp);
      // What watch.ts does when the site saves something.
      engine.noteChange();
      return row;
    },
    async sync() {
      enter();
      return engine.syncNow();
    },
    async turnOn(code: string) {
      enter();
      return engine.turnOn(code);
    },
    async state() {
      enter();
      const days = await db.getDays();
      return {
        modes: (await db.recentResults()).map((r) => r.mode).sort(),
        xp: useProgress.getState().xp,
        runs: days.reduce((n, d) => n + d.runs, 0),
      };
    },
  };
  return it;
}

const NOON = Date.UTC(2026, 11, 27, 12);
let env: Env;
let online: (request: Request) => Promise<Response>;
let asked: string[];

beforeEach(() => {
  env = { DB: sqlite().db, ASSETS: { fetch: async () => new Response("page", { status: 404 }) } };
  asked = [];
  online = (request) => worker.fetch(request, env);
  vi.stubGlobal("fetch", (path: string, init: RequestInit) => {
    asked.push(`${init.method} ${path}`);
    return online(new Request(new URL(path, "https://typid.test"), init));
  });
});

describe("two browsers with one code", () => {
  it("end up with the runs, points and days of both", async () => {
    const laptop = await browser();
    const phone = await browser();
    await laptop.run("time-15", 10, NOON);
    await phone.run("time-30", 20, NOON + 1);
    const code = await laptop.newCode();
    expect(await laptop.turnOn(code)).toBeNull();
    expect(await phone.turnOn(code)).toBeNull();
    expect(await laptop.sync()).toBeNull();
    const both = { modes: ["time-15", "time-30"], runs: 2 };
    expect(await laptop.state()).toMatchObject(both);
    expect(await phone.state()).toMatchObject(both);

    // From here on they have a common past: every point counts, once.
    const before = (await laptop.state()).xp;
    await laptop.run("words-10", 5, NOON + 2);
    await phone.run("words-25", 7, NOON + 3);
    for (const device of [laptop, phone, laptop]) expect(await device.sync()).toBeNull();
    for (const device of [laptop, phone]) expect(await device.state()).toEqual({ modes: ["time-15", "time-30", "words-10", "words-25"], xp: before + 12, runs: 4 });
  });

  it("carry a deleted result to the other", async () => {
    const [laptop, phone] = [await browser(), await browser()];
    const row = await laptop.run("time-15", 10, NOON);
    const code = await laptop.newCode();
    await laptop.turnOn(code);
    await phone.turnOn(code);
    laptop.enter();
    await laptop.db.deleteResult(row.id);
    laptop.updateSync({ dirty: true });
    await laptop.sync();
    phone.updateSync({ dirty: true });
    await phone.sync();
    expect(await phone.state()).toEqual({ modes: [], xp: 10, runs: 0 });
  });

  it("send nothing that can be read, not even the code", async () => {
    const laptop = await browser();
    await laptop.run("time-15", 10, NOON);
    laptop.useProgress.getState().patch({ certificateName: "Samira" });
    const sent: string[] = [];
    online = async (request) => {
      sent.push([...request.headers].join(" "), await request.clone().text());
      return worker.fetch(request, env);
    };
    const code = await laptop.newCode();
    await laptop.turnOn(code);
    expect(sent.length).toBeGreaterThan(2);
    for (const secret of [code, code.slice(0, 20), "Samira", "time-15", "typid-sync"]) expect(sent.join("\n")).not.toContain(secret);
  });
});

describe("a round", () => {
  it("asks only in short when nothing changed here", async () => {
    const laptop = await browser();
    await laptop.turnOn(await laptop.newCode());
    laptop.updateSync({ dirty: false });
    asked = [];
    expect(await laptop.sync()).toBeNull();
    expect(asked).toEqual(["POST /api/sync"]);
  });

  it("finds a change that went unnoticed when it compares everything, a day later", async () => {
    const laptop = await browser();
    await laptop.run("time-15", 10, NOON);
    await laptop.turnOn(await laptop.newCode());
    // A later visit: the page's code starts afresh, and a note was missed.
    laptop.enter();
    await laptop.db.deleteResult((await laptop.db.recentResults())[0].id);
    laptop.updateSync({ dirty: false });
    laptop.updateSync({ comparedAt: Date.now() - 25 * 3_600_000 });
    vi.resetModules();
    const again = await import("./engine");
    const { useProgress } = await import("@/store/progress");
    await useProgress.persist.rehydrate();
    asked = [];
    expect(await again.syncNow()).toBeNull();
    expect(asked).toEqual(["POST /api/sync", "PUT /api/sync"]);
  });

  it("shows that it is working from the moment it is asked, also while an earlier round is still running", async () => {
    const laptop = await browser();
    await laptop.turnOn(await laptop.newCode());
    const working = () => laptop.engine.useSyncStatus.getState().working;
    expect(working()).toBe(false);
    const [first, second] = [laptop.engine.syncNow(), laptop.engine.syncNow()];
    expect(working()).toBe(true);
    await first;
    expect(working()).toBe(true);
    await second;
    expect(working()).toBe(false);
  });

  it("says when the network is away, keeps everything, and catches up later", async () => {
    const laptop = await browser();
    await laptop.run("time-15", 10, NOON);
    online = async () => { throw new TypeError("Failed to fetch"); };
    const code = await laptop.newCode();
    expect(await laptop.turnOn(code)).toBe("offline");
    expect(laptop.readSync()).toMatchObject({ code, dirty: true, syncedAt: null });
    expect(await laptop.state()).toEqual({ modes: ["time-15"], xp: 10, runs: 1 });
    online = (request) => worker.fetch(request, env);
    expect(await laptop.sync()).toBeNull();
    expect(laptop.readSync()!.syncedAt).toBeGreaterThan(0);
  });

  it("tells the different kinds of trouble apart", async () => {
    const laptop = await browser();
    await laptop.turnOn(await laptop.newCode());
    const answers: [Response, string][] = [
      // A site without the service answers with its own 404 page.
      [new Response("<html>", { status: 404 }), "unavailable"],
      // The host answers for the service when a daily limit is used up, or when the service fell over.
      [new Response("error code: 1027", { status: 429 }), "often"],
      [new Response("error code: 1102", { status: 503 }), "server"],
      [new Response("<html>", { status: 502 }), "server"],
      [new Response("{}", { status: 429, headers: { "X-Typid-Sync": "1" } }), "often"],
      [new Response("{}", { status: 507, headers: { "X-Typid-Sync": "1" } }), "full"],
      [new Response("{}", { status: 413, headers: { "X-Typid-Sync": "1" } }), "size"],
      [new Response("{}", { status: 503, headers: { "X-Typid-Sync": "1" } }), "server"],
      [new Response("AAAA", { status: 200, headers: { "X-Typid-Sync": "1", "X-Typid-Version": "5" } }), "damaged"],
    ];
    for (const [response, problem] of answers) {
      laptop.updateSync({ dirty: true });
      online = async () => response.clone();
      expect(await laptop.sync(), problem).toBe(problem);
      expect(laptop.engine.useSyncStatus.getState()).toMatchObject({ on: true, working: false, problem });
    }
  });

  it("takes a copy that stops arriving for a bad connection, and not for a broken copy", async () => {
    const [laptop, phone] = [await browser(), await browser()];
    await laptop.run("time-15", 10, NOON);
    const code = await laptop.newCode();
    await laptop.turnOn(code);
    online = async (request) => {
      const whole = await worker.fetch(request, env);
      const half = new ReadableStream({
        async start(controller) {
          controller.enqueue(new TextEncoder().encode((await whole.text()).slice(0, 50)));
          controller.error(new TypeError("network error"));
        },
      });
      return new Response(half, { status: whole.status, headers: whole.headers });
    };
    expect(await phone.turnOn(code)).toBe("offline");
  });

  it("never asks for the copy in a way that a cache could answer", async () => {
    const laptop = await browser();
    await laptop.turnOn(await laptop.newCode());
    laptop.engine.noteChange();
    await laptop.sync();
    await laptop.sync();
    await laptop.engine.lookUp(await laptop.newCode());
    expect(asked.length).toBeGreaterThan(4);
    expect(asked.filter((a) => a.startsWith("GET"))).toEqual([]);
  });

  it("holds the work that can be felt until nobody is typing", async () => {
    const laptop = await browser();
    await laptop.turnOn(await laptop.newCode());
    const { useUi } = await import("@/store/ui");
    laptop.enter();
    await laptop.run("time-15", 10, NOON);
    useUi.setState({ handsOn: true });
    asked = [];
    const round = laptop.engine.syncNow();
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(asked).toEqual(["POST /api/sync"]);
    useUi.setState({ handsOn: false });
    expect(await round).toBeNull();
    expect(asked).toEqual(["POST /api/sync", "PUT /api/sync"]);
  });

  it("does not hold on when the page is put away: hands that left are not busy", async () => {
    const laptop = await browser();
    await laptop.turnOn(await laptop.newCode());
    const page = Object.assign(new EventTarget(), { hidden: false });
    vi.stubGlobal("document", page);
    const { useUi } = await import("@/store/ui");
    laptop.enter();
    await laptop.run("time-15", 10, NOON);
    useUi.setState({ handsOn: true });
    const round = laptop.engine.syncNow();
    await new Promise((resolve) => setTimeout(resolve, 30));
    page.hidden = true;
    page.dispatchEvent(new Event("visibilitychange"));
    expect(await round).toBeNull();
    vi.unstubAllGlobals();
  });

  it("compares everything once a day, and not on every page that is opened", async () => {
    const laptop = await browser();
    await laptop.turnOn(await laptop.newCode());
    laptop.updateSync({ dirty: false });
    const open = async () => {
      vi.resetModules();
      const again = await import("./engine");
      const { useProgress } = await import("@/store/progress");
      await useProgress.persist.rehydrate();
      sizes = [];
      expect(await again.syncNow()).toBeNull();
      return sizes;
    };
    let sizes: number[] = [];
    online = async (request) => {
      const response = await worker.fetch(request, env);
      sizes.push((await response.clone().text()).length);
      return response;
    };
    expect(await open()).toEqual([0]);
    laptop.updateSync({ comparedAt: Date.now() - 25 * 3_600_000 });
    expect((await open())[0]).toBeGreaterThan(50);
    expect(await open()).toEqual([0]);
  });

  it("touches nothing when the copy was made by a newer version of the site", async () => {
    const [laptop, phone] = [await browser(), await browser()];
    const code = await laptop.newCode();
    await laptop.turnOn(code);
    const { deriveKeys } = await import("./code");
    const { sealBox } = await import("./box");
    const { address, key } = await deriveKeys(code);
    const body = await sealBox(key, { app: "typid-sync", version: 2 });
    const version = laptop.readSync()!.version!;
    await worker.fetch(new Request("https://typid.test/api/sync", { method: "PUT", body, headers: { Authorization: `Bearer ${address}`, "X-Typid-Version": version } }), env);
    await phone.run("time-60", 3, NOON);
    expect(await phone.turnOn(code)).toBe("newer");
    expect(await phone.state()).toEqual({ modes: ["time-60"], xp: 3, runs: 1 });
  });

  it("waits for saved progress to be loaded before it compares anything", async () => {
    const laptop = await browser();
    await laptop.run("time-15", 10, NOON);
    await laptop.turnOn(await laptop.newCode());
    laptop.engine.noteChange();
    await laptop.sync();
    // The same browser, a new page: progress is in storage and not in memory yet.
    laptop.enter();
    vi.resetModules();
    const again = await import("./engine");
    const { useProgress } = await import("@/store/progress");
    expect(useProgress.getState().hydrated).toBe(false);
    expect(await again.syncNow()).toBeNull();
    expect(useProgress.getState().xp).toBe(10);
    expect(asked.at(-1)).toBe("POST /api/sync");
  });

  it("brings points back to a browser that lost its progress but not the rest", async () => {
    const laptop = await browser();
    await laptop.run("time-15", 10, NOON);
    await laptop.turnOn(await laptop.newCode());
    laptop.useProgress.getState().patch({ firstSeenAt: 5 });
    laptop.engine.noteChange();
    await laptop.sync();
    laptop.useProgress.getState().reset();
    laptop.engine.noteChange();
    await laptop.sync();
    expect(await laptop.state()).toEqual({ modes: ["time-15"], xp: 10, runs: 1 });
  });

  it("does not write into a device where sync was turned off meanwhile", async () => {
    const [laptop, phone] = [await browser(), await browser()];
    const code = await laptop.newCode();
    await laptop.run("time-15", 10, NOON);
    await laptop.turnOn(code);
    phone.enter();
    online = async (request) => {
      const response = await worker.fetch(request, env);
      const { stopSync } = await import("@/store/syncState");
      stopSync();
      return response;
    };
    await phone.turnOn(code);
    expect(await phone.state()).toEqual({ modes: [], xp: 0, runs: 0 });
  });
});

describe("turning sync off, looking up a code, and clearing", () => {
  it("keeps the shared copy unless asked to remove it", async () => {
    const laptop = await browser();
    await laptop.run("time-15", 10, NOON);
    const code = await laptop.newCode();
    await laptop.turnOn(code);
    expect(await laptop.engine.turnOff({ removeCopy: false })).toBeNull();
    expect([laptop.readSync(), laptop.engine.useSyncStatus.getState().on]).toEqual([null, false]);
    expect(await laptop.engine.lookUp(code)).toBe("found");

    await laptop.turnOn(code);
    expect(await laptop.engine.turnOff({ removeCopy: true })).toBeNull();
    expect(await laptop.engine.lookUp(code)).toBe("none");
    expect(await laptop.state()).toEqual({ modes: ["time-15"], xp: 10, runs: 1 });
  });

  it("stops on the other devices too when the copy is removed, and they keep what they have", async () => {
    const [laptop, phone] = [await browser(), await browser()];
    await laptop.run("time-15", 10, NOON);
    const code = await laptop.newCode();
    await laptop.turnOn(code);
    await phone.turnOn(code);
    laptop.enter();
    await laptop.engine.turnOff({ removeCopy: true });

    await phone.run("time-30", 5, NOON + 1);
    expect(await phone.sync()).toBe("removed");
    expect(phone.readSync()).toBeNull();
    expect(phone.engine.useSyncStatus.getState()).toMatchObject({ on: false, problem: "removed" });
    // Any page, later on, can still say so.
    phone.engine.loadStatus();
    expect(phone.engine.useSyncStatus.getState()).toMatchObject({ on: false, problem: "removed" });
    expect(await phone.db.db().sync.count()).toBe(0);
    expect(await phone.state()).toEqual({ modes: ["time-15", "time-30"], xp: 15, runs: 2 });
    expect(await phone.engine.lookUp(code)).toBe("none");

    // Turned on again with the same code, on purpose, it starts anew.
    expect(await phone.turnOn(code)).toBeNull();
    expect(await phone.engine.lookUp(code)).toBe("found");
  });

  it("leaves no second copy of anything behind in the browser", async () => {
    const laptop = await browser();
    await laptop.db.saveText({ title: "Diary", text: "MY SECRET DIARY" }, NOON);
    await laptop.turnOn(await laptop.newCode());
    expect(await laptop.db.db().sync.count()).toBe(1);
    await laptop.engine.turnOff({ removeCopy: false });
    await vi.waitFor(async () => expect(await laptop.db.db().sync.count()).toBe(0));
  });

  it("turns off on this device at once, also while a round waits for an answer that does not come", async () => {
    const laptop = await browser();
    await laptop.turnOn(await laptop.newCode());
    let answerNow: () => void = () => undefined;
    online = (request) => new Promise((resolve) => (answerNow = () => resolve(worker.fetch(request, env))));
    const round = laptop.engine.syncNow();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await laptop.engine.turnOff({ removeCopy: false })).toBeNull();
    expect(laptop.readSync()).toBeNull();
    expect(laptop.engine.useSyncStatus.getState()).toMatchObject({ on: false, working: false });
    answerNow();
    await round;
    await vi.waitFor(async () => expect(await laptop.db.db().sync.count()).toBe(0));
    expect(laptop.engine.useSyncStatus.getState()).toMatchObject({ on: false, working: false });
  });

  it("stays on when the copy should be removed and cannot be, so that the learner can try again", async () => {
    const laptop = await browser();
    await laptop.turnOn(await laptop.newCode());
    online = async () => { throw new TypeError("Failed to fetch"); };
    expect(await laptop.engine.turnOff({ removeCopy: true })).toBe("offline");
    expect(laptop.readSync()).not.toBeNull();
    expect(await laptop.engine.lookUp(await laptop.newCode())).toBe("offline");
  });

  it("brings everything back to a browser that lost it", async () => {
    const laptop = await browser();
    await laptop.run("time-15", 10, NOON);
    const code = await laptop.newCode();
    await laptop.turnOn(code);
    const fresh = await browser();
    await fresh.turnOn(code);
    expect(await fresh.state()).toEqual({ modes: ["time-15"], xp: 10, runs: 1 });
  });

  it("does not empty the other devices when one of them erases everything", async () => {
    const [laptop, phone] = [await browser(), await browser()];
    await laptop.run("time-15", 10, NOON);
    const code = await laptop.newCode();
    await laptop.turnOn(code);
    await phone.turnOn(code);
    phone.enter();
    await phone.backup.eraseEverything();
    expect(await phone.sync()).toBeNull();
    laptop.updateSync({ dirty: true });
    await laptop.sync();
    expect(await laptop.state()).toEqual({ modes: ["time-15"], xp: 10, runs: 1 });
    expect(await phone.state()).toEqual({ modes: [], xp: 0, runs: 0 });
  });
});
