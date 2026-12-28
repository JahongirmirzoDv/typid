import Dexie from "dexie";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { computeStats } from "@/engine/stats";
import { session, type } from "@/engine/testing";
import { TOTALS_KEY } from "@/features/motivation/award";
import { worker, type Env } from "../../../worker/sync";
import { sqlite } from "../../../worker/testing";

const NOON = Date.UTC(2026, 11, 29, 12);
const CODE = "1.week-3";

/** What a browser keeps, whichever tab is open. */
class Kept {
  readonly items = new Map<string, string>();
  readonly indexedDB = new IDBFactory();
  /** A full disk: whatever would need more room than it has now is refused. */
  full = false;
  readonly localStorage = {
    getItem: (k: string) => this.items.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (this.full && v.length > (this.items.get(k)?.length ?? 0)) throw new DOMException("full", "QuotaExceededError");
      this.items.set(k, v);
    },
    removeItem: (k: string) => void this.items.delete(k),
  };
}

/** One tab of a browser: its own copy of the site's code, and what the browser keeps for all of them. */
async function tab(kept = new Kept()) {
  const enter = () => vi.stubGlobal("localStorage", kept.localStorage);
  enter();
  // Dexie looks for the browser's database once, when it is loaded.
  Dexie.dependencies.indexedDB = kept.indexedDB;
  Dexie.dependencies.IDBKeyRange = IDBKeyRange;
  vi.resetModules();
  const newLearner = await import("./newLearner");
  const cleanStart = await import("./cleanStart");
  const engine = await import("@/features/sync/engine");
  const db = await import("@/store/db");
  const backup = await import("@/store/backup");
  const { useProgress } = await import("@/store/progress");
  const { useSettings } = await import("@/store/settings");
  const { readSync } = await import("@/store/syncState");
  const { newCode } = await import("@/features/sync/code");
  const { PUPIL_KEY } = await import("./keys");
  await db.recentResults();
  await useProgress.persist.rehydrate();
  await useSettings.persist.rehydrate();
  return {
    kept, enter, ...newLearner, ...cleanStart, engine, db, backup, useProgress, useSettings, readSync, newCode,
    async run(mode: string, xp: number, at: number) {
      enter();
      const s = session("cat dog");
      type(s, "cat dog", 0, 150);
      await db.saveRun({ kind: "test", mode, stats: computeStats(s.record()), at, xp });
      useProgress.getState().addXp(xp);
      engine.noteChange();
    },
    /** What is stored now, read afresh as the next page would. */
    async stored() {
      enter();
      const progress = JSON.parse(kept.items.get("typid.progress") ?? "null") as { state: { xp: number; units: object } } | null;
      return {
        modes: (await db.recentResults()).map((r) => r.mode).sort(),
        days: (await db.getDays()).length,
        xp: progress?.state.xp ?? 0,
        units: Object.keys(progress?.state.units ?? {}),
        note: await db.getValue(PUPIL_KEY),
        sync: readSync() !== null,
        underWay: kept.items.has(cleanStart.UNDER_WAY),
      };
    },
  };
}
type Tab = Awaited<ReturnType<typeof tab>>;

/** Ana learned a unit and took a test here. */
async function ana(kept?: Kept): Promise<Tab> {
  const page = await tab(kept);
  await page.run("time-15", 10, NOON - 1000);
  page.useProgress.getState().recordUnit("home-fj", { stars: 3, checkPassed: true, accuracy: 99, wpm: 20, at: NOON - 500 });
  page.useSettings.getState().set("theme", "paper");
  return page;
}
const ANAS = { modes: ["time-15"], days: 1, xp: 10, units: ["home-fj"], note: undefined, sync: false, underWay: false };
const CLEAN = { modes: [], days: 0, xp: 0, units: [], note: { code: CODE, at: NOON }, sync: false, underWay: false };

let env: Env;
let online: (request: Request, signal: AbortSignal | null | undefined) => Promise<Response>;

beforeEach(() => {
  env = { DB: sqlite().db, ASSETS: { fetch: async () => new Response("page", { status: 404 }) } };
  online = (request) => worker.fetch(request, env);
  vi.stubGlobal("fetch", (path: string, init: RequestInit) => online(new Request(new URL(path, "https://typid.test"), { ...init, signal: undefined }), init.signal));
});

describe("a clean start for another learner", () => {
  it("leaves nothing but the assignment, the settings and the file", async () => {
    const page = await ana();
    const file = await page.earlierLearner(NOON);
    expect(await page.stored()).toEqual(ANAS);
    expect(await page.startClean(file, { code: CODE, at: NOON })).toBe("done");
    expect(await page.stored()).toEqual(CLEAN);
    // The page that is open knows it too.
    expect(page.useProgress.getState()).toMatchObject({ xp: 0, units: {}, hydrated: true });
    expect(page.useSettings.getState().theme).toBe("paper");
    // The next page finds the same.
    expect((await tab(page.kept)).useProgress.getState().xp).toBe(0);
    expect(await page.stored()).toEqual(CLEAN);
  });

  it("takes the earlier learner's minutes of today out of the header", async () => {
    const page = await ana();
    const { useToday } = await import("@/features/motivation/today");
    const file = await page.earlierLearner(NOON);
    useToday.getState().set("2026-12-29", 540_000);
    expect(await page.startClean(file, { code: CODE, at: NOON })).toBe("done");
    expect(useToday.getState().activeMs).toBe(0);
  });

  it("does not ask for a new file because the badge totals were counted meanwhile", async () => {
    // The page counts them half a second after it opens, when they are missing. They can always be counted again.
    const page = await ana();
    const file = await page.earlierLearner(NOON);
    await page.db.setValue(TOTALS_KEY, { v: 1, runs: { test: 1 } }, NOON);
    expect(await page.startClean(file, { code: CODE, at: NOON })).toBe("done");
    expect(await page.stored()).toEqual(CLEAN);
    expect(await page.db.getValue(TOTALS_KEY)).toBeUndefined();
  });

  it("puts everything into the file, which brings it back", async () => {
    const page = await ana();
    const file = await page.earlierLearner(NOON);
    await page.startClean(file, { code: CODE, at: NOON });
    await page.run("words-10", 5, NOON + 1000);
    const read = page.backup.parseBackup(file.text);
    if (!read.ok) throw new Error(read.reason);
    await page.backup.restoreBackup(read.backup);
    expect(await page.stored()).toEqual(ANAS);
  });

  it("names the file after whom and when it is from", async () => {
    const page = await tab();
    const at = new Date(2026, 11, 29, 9, 5).getTime();
    expect((await page.earlierLearner(at)).name).toBe("typid-backup-earlier-learner-2026-12-29-0905.json");
  });

  it("puts what another tab saved a moment ago into the file", async () => {
    const page = await ana();
    const other = await tab(page.kept);
    // The browser has not told the first tab of it yet.
    await other.run("time-30", 7, NOON - 100);
    page.enter();
    const { progress } = JSON.parse((await page.earlierLearner(NOON)).text);
    expect(progress.xp).toBe(17); // 10 + 7
  });

  it("clears nothing when something was saved after the file was made", async () => {
    const page = await ana();
    const file = await page.earlierLearner(NOON);
    await page.run("time-30", 7, NOON + 100);
    expect(await page.startClean(file, { code: CODE, at: NOON })).toBe("changed");
    expect(await page.stored()).toEqual({ ...ANAS, modes: ["time-15", "time-30"], xp: 17 });
    // With a new file it goes on.
    expect(await page.startClean(await page.earlierLearner(NOON), { code: CODE, at: NOON })).toBe("done");
    expect(await page.stored()).toEqual(CLEAN);
  });

  it("notices a change of the points alone, and one in the database alone", async () => {
    const page = await ana();
    const file = await page.earlierLearner(NOON);
    const other = await tab(page.kept);
    other.useProgress.getState().addXp(1);
    page.enter();
    expect(await page.startClean(file, { code: CODE, at: NOON })).toBe("changed");
    const second = await page.earlierLearner(NOON);
    await page.db.setValue("some-note", 1, NOON);
    expect(await page.startClean(second, { code: CODE, at: NOON })).toBe("changed");
    expect(await page.stored()).toEqual({ ...ANAS, xp: 11 });
  });

  it("happens once when it is asked for twice", async () => {
    const page = await ana();
    const file = await page.earlierLearner(NOON);
    await Promise.all([page.startClean(file, { code: CODE, at: NOON }), page.startClean(file, { code: CODE, at: NOON + 1 })]);
    expect(await page.stored()).toEqual(CLEAN);
  });
});

describe("when something goes wrong", () => {
  it("changes nothing on a full disk", async () => {
    const page = await ana();
    const file = await page.earlierLearner(NOON);
    page.kept.full = true;
    expect(await page.startClean(file, { code: CODE, at: NOON })).toBe("failed");
    page.kept.full = false;
    expect(await page.stored()).toEqual(ANAS);
  });

  it("changes nothing when the database refuses, and sync stays on", async () => {
    const page = await ana();
    await page.engine.turnOn(await page.newCode());
    const file = await page.earlierLearner(NOON);
    const refuse = vi.spyOn(Dexie.prototype, "transaction").mockImplementation(() => Dexie.Promise.reject(new Error("QuotaExceededError")) as never);
    expect(await page.startClean(file, { code: CODE, at: NOON })).toBe("failed");
    refuse.mockRestore();
    expect(await page.stored()).toEqual({ ...ANAS, sync: true });
  });

  it("is brought to its end by the next page, when this one closed after the database was cleared", async () => {
    const page = await ana();
    await page.engine.turnOn(await page.newCode());
    // The database is empty but for the assignment. Everything else is as it was.
    page.kept.items.set(page.UNDER_WAY, String(NOON));
    await page.db.importData({ version: 1, tables: { kv: [{ key: "assignment", value: { code: CODE, at: NOON }, updatedAt: NOON }] } });
    expect(await page.stored()).toMatchObject({ modes: [], xp: 10, sync: true });

    const next = await tab(page.kept);
    expect(await next.endCleanStart()).toBe(true);
    expect(await next.stored()).toEqual(CLEAN);
    expect(next.useProgress.getState().xp).toBe(0);
  });

  it("is given up by the next page, when this one closed before the database was cleared", async () => {
    const page = await ana();
    page.kept.items.set(page.UNDER_WAY, String(NOON));
    const next = await tab(page.kept);
    expect(await next.endCleanStart()).toBe(false);
    expect(await next.stored()).toEqual(ANAS);
  });

  it("leaves a page alone where nothing was begun", async () => {
    const page = await ana();
    expect(await page.endCleanStart()).toBe(false);
    expect(await page.stored()).toEqual(ANAS);
  });
});

describe("with sync on", () => {
  it("leaves the copy alone, so the first learner's other device and code still have everything", async () => {
    const page = await ana();
    const code = await page.newCode();
    await page.engine.turnOn(code);
    await page.startClean(await page.earlierLearner(NOON), { code: CODE, at: NOON });
    expect(await page.stored()).toEqual(CLEAN);
    await page.run("bens-test", 3, NOON + 1000);
    expect(await page.engine.syncNow()).toBeNull();

    // Ana's phone: all of hers, and nothing of Ben's.
    const phone = await tab();
    expect(await phone.engine.turnOn(code)).toBeNull();
    expect(await phone.stored()).toEqual({ ...ANAS, sync: true });
    expect((await page.stored()).modes).toEqual(["bens-test"]);
  });

  it("does not wait for a round that hangs, and nothing of that round arrives afterwards", async () => {
    const page = await ana();
    const code = await page.newCode();
    await page.engine.turnOn(code);
    // Ana did more on her phone.
    const phone = await tab();
    await phone.engine.turnOn(code);
    await phone.run("on-the-phone", 4, NOON - 200);
    expect(await phone.engine.syncNow()).toBeNull();

    page.enter();
    const file = await page.earlierLearner(NOON);
    let asked!: () => void;
    const hanging = new Promise<void>((resolve) => (asked = resolve));
    const answer = online;
    online = (_request, signal) =>
      new Promise((_resolve, reject) => {
        asked();
        signal?.addEventListener("abort", () => reject(signal.reason));
      });
    const round = page.engine.syncNow();
    await hanging;
    expect(await page.startClean(file, { code: CODE, at: NOON })).toBe("done");
    online = answer;
    await round;
    expect(await page.stored()).toEqual(CLEAN);
  });

  it("waits for the round of another tab, and takes what it brought for something new", async () => {
    const page = await ana();
    const code = await page.newCode();
    await page.engine.turnOn(code);
    const phone = await tab();
    await phone.engine.turnOn(code);
    await phone.run("on-the-phone", 4, NOON - 200);
    await phone.engine.syncNow();

    const file = await (page.enter(), page.earlierLearner(NOON));
    const other = await tab(page.kept);
    const round = other.engine.syncNow();
    expect(await page.startClean(file, { code: CODE, at: NOON })).toBe("changed");
    await round;
    expect(await page.stored()).toEqual({ ...ANAS, modes: ["on-the-phone", "time-15"], xp: 14, sync: true });
  });
});
