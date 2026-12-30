import { readFileSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as entry from "./index";
import { KEEP_DAYS, KEEP_UNUSED_DAYS, MAX_BODY, ROOM, ROOM_FOR_NEW, WRITES_PER_HOUR, placeOf, roomFor, worker, type Env } from "./sync";
import { distant, sqlite } from "./testing";

const ADDRESS = "A".repeat(43);
const OTHER = "B".repeat(43);
const NOON = Date.UTC(2026, 11, 27, 12);

let env: Env;
let raw: DatabaseSync;

function ask(method: string, o: { address?: string | null; version?: string; body?: string; path?: string; headers?: Record<string, string> } = {}) {
  const headers = new Headers(o.headers);
  if (o.address !== null) headers.set("Authorization", `Bearer ${o.address ?? ADDRESS}`);
  if (o.version !== undefined) headers.set("X-Typid-Version", o.version);
  return worker.fetch(new Request(`https://typid.test${o.path ?? "/api/sync"}`, { method, headers, body: o.body }), env);
}
const store = (body: string, version = "0", address = ADDRESS) => ask("PUT", { body, version, address });
const versionOf = (r: Response) => r.headers.get("X-Typid-Version")!;
const why = async (r: Response) => [r.status, ((await r.json()) as { error: string }).error];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOON });
  const made = sqlite();
  raw = made.raw;
  env = { DB: made.db, ASSETS: { fetch: async () => new Response("the site", { status: 404 }) } };
});

describe("storing and fetching a copy", () => {
  it("gives back what was stored, with its version", async () => {
    const stored = await store("abc_-123");
    expect(stored.status).toBe(204);
    const got = await ask("POST");
    expect([got.status, await got.text(), versionOf(got)]).toEqual([200, "abc_-123", versionOf(stored)]);
  });

  it("says that there is none, in a way that cannot be taken for a page that is missing", async () => {
    const none = await ask("POST");
    expect(none.headers.get("X-Typid-Sync")).toBe("1");
    expect(await why(none)).toEqual([404, "none"]);
  });

  it("keeps the copies of different codes apart", async () => {
    await store("mine");
    await store("theirs", "0", OTHER);
    expect(await (await ask("POST")).text()).toBe("mine");
    expect(await (await ask("POST", { address: OTHER })).text()).toBe("theirs");
  });

  it("answers in short when the device has the latest already", async () => {
    const version = versionOf(await store("abc"));
    const same = await ask("POST", { headers: { "X-Typid-Known": version } });
    expect([same.status, await same.text(), versionOf(same)]).toEqual([204, "", version]);
    expect((await ask("POST", { headers: { "X-Typid-Known": "1" } })).status).toBe(200);
  });

  it("takes a new copy only from a device that started from the latest one", async () => {
    const first = versionOf(await store("one"));
    const second = versionOf(await store("two", first));
    expect(Number(second)).toBeGreaterThan(Number(first));
    expect(await why(await store("late", first))).toEqual([409, "conflict"]);
    expect(await why(await store("as_new", "0"))).toEqual([409, "conflict"]);
    expect(await (await ask("POST")).text()).toBe("two");
  });

  it("does not take a copy for one that has been removed", async () => {
    const version = versionOf(await store("one"));
    await ask("DELETE");
    expect(await why(await store("two", version))).toEqual([409, "conflict"]);
  });

  it("counts versions up from a random number, so that they say nothing about when a copy was saved", async () => {
    const first = Number(versionOf(await store("one")));
    const other = Number(versionOf(await store("one", "0", OTHER)));
    expect(Math.abs(first - other)).toBeGreaterThan(1);
    expect(Math.abs(first - NOON)).toBeGreaterThan(1e9);
    // By steps of different size: after the database went back to an earlier day, no number names two copies.
    const steps = new Set<number>();
    let last = first;
    for (let i = 0; i < 12; i++) {
      const next = Number(versionOf(await store("two", String(last))));
      steps.add(next - last);
      last = next;
    }
    expect(Math.min(...steps)).toBeGreaterThan(0);
    expect(steps.size).toBeGreaterThan(6);
    // Removed and started again, it goes on from there: no version comes twice.
    await ask("DELETE");
    expect(Number(versionOf(await store("three")))).toBeGreaterThan(last);
  });

  it("removes a copy, and is content when there is none", async () => {
    await store("abc");
    await store("other", "0", OTHER);
    expect((await ask("DELETE")).status).toBe(204);
    expect(raw.prepare("SELECT body, size FROM copies WHERE body <> 'other'").all().map((row) => ({ ...row }))).toEqual([{ body: "", size: 0 }]);
    expect((await ask("DELETE")).status).toBe(204);
    expect((await ask("POST", { address: OTHER })).status).toBe(200);
    expect((await ask("DELETE", { address: "C".repeat(43) })).status).toBe(204);
  });

  it("tells the other devices that a copy was removed, so that they stop instead of storing it again", async () => {
    const version = versionOf(await store("abc"));
    await ask("DELETE");
    expect(await why(await ask("POST"))).toEqual([410, "removed"]);
    expect(await why(await ask("POST", { headers: { "X-Typid-Known": version } }))).toEqual([410, "removed"]);
    expect(await why(await store("again", version))).toEqual([409, "conflict"]);
    // Turning sync on again with the same code is a new start.
    expect((await store("new")).status).toBe(204);
    expect(await (await ask("POST")).text()).toBe("new");
  });
});

describe("what the server keeps", () => {
  it("does not hold what a device sends to prove its right to a copy", async () => {
    await store("abc");
    const row = raw.prepare("SELECT * FROM copies").get() as Record<string, unknown>;
    expect(row.address).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(row)).not.toContain(ADDRESS);
    // Only the day is kept, not the time.
    expect(row.used_day).toBe(Math.floor(NOON / 86_400_000));
    expect(Object.keys(row).sort()).toEqual(["address", "body", "days", "hour", "size", "used_day", "version", "writes"]);
    expect(raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all().map((r) => r.name)).toEqual(["copies", "room"]);
  });

  it("keeps the mark of a deleted copy for the full time, so that a device that comes back late is still told", async () => {
    await store("tried");
    await ask("DELETE");
    vi.setSystemTime(NOON + (KEEP_UNUSED_DAYS + 5) * 86_400_000);
    await worker.scheduled(null, env);
    expect(await why(await ask("POST"))).toEqual([410, "removed"]);
    vi.setSystemTime(NOON + (KEEP_DAYS + 1) * 86_400_000);
    await worker.scheduled(null, env);
    expect(await why(await ask("POST"))).toEqual([404, "none"]);
  });

  it("removes copies that nobody has used for a long time, sooner when they were used on one or two days only", async () => {
    const DAY = 86_400_000;
    const at = (day: number) => vi.setSystemTime(NOON + day * DAY);
    const left = async () => [(await ask("POST")).status, (await ask("POST", { address: OTHER })).status];
    await store("used");
    await store("never", "0", OTHER);
    for (const day of [1, 2]) {
      at(day);
      expect((await ask("POST")).status).toBe(200);
    }
    at(KEEP_UNUSED_DAYS);
    await worker.scheduled(null, env);
    expect(raw.prepare("SELECT COUNT(*) AS n FROM copies").get()).toMatchObject({ n: 2 });
    at(KEEP_UNUSED_DAYS + 1);
    await worker.scheduled(null, env);
    expect(await left()).toEqual([200, 404]);
    at(KEEP_UNUSED_DAYS + 1 + KEEP_DAYS);
    await worker.scheduled(null, env);
    expect((await ask("POST")).status).toBe(200);
    at(KEEP_UNUSED_DAYS + 2 + 2 * KEEP_DAYS);
    await worker.scheduled(null, env);
    expect((await ask("POST")).status).toBe(404);
    expect(raw.prepare("SELECT used FROM room").get()).toMatchObject({ used: 0 });
  });

  it("counts a day once, however many devices ask at the same moment", async () => {
    await store("abc");
    vi.setSystemTime(NOON + 86_400_000);
    env.DB = distant(env.DB);
    await Promise.all(Array.from({ length: 5 }, () => ask("POST")));
    expect(raw.prepare("SELECT days FROM copies").get()).toMatchObject({ days: 2 });
  });

  it("counts the day of a saving too, when midnight comes between fetching and saving", async () => {
    const version = versionOf(await store("abc"));
    vi.setSystemTime(NOON + 86_400_000);
    const next = versionOf(await store("abcd", version));
    expect(raw.prepare("SELECT days FROM copies").get()).toMatchObject({ days: 2 });
    await store("abcde", next);
    await ask("POST");
    expect(raw.prepare("SELECT days FROM copies").get()).toMatchObject({ days: 2 });
  });

  it("counts a day once also when a saving began before midnight, and another device came after it", async () => {
    const version = versionOf(await store("abc"));
    const { DB } = env;
    env.DB = {
      prepare(sql) {
        // Between the look and the change: what the other device's fetch writes on the new day.
        if (sql.startsWith("UPDATE copies SET version")) raw.exec("UPDATE copies SET used_day = used_day + 1, days = days + 1");
        return DB.prepare(sql);
      },
    };
    expect((await store("abcd", version)).status).toBe(204);
    env.DB = DB;
    vi.setSystemTime(NOON + 86_400_000);
    await ask("POST");
    expect(raw.prepare("SELECT days FROM copies").get()).toMatchObject({ days: 2 });
  });

  it("can be looked at and cleared with the commands in docs/PUBLISH.md", async () => {
    const [look, clear] = [...readFileSync(new URL("../docs/PUBLISH.md", import.meta.url), "utf8").matchAll(/d1 execute typid-sync --remote --command "(.*?)"/g)].map(([, sql]) => sql);
    for (const c of "ABCD") await store(c === "D" ? "a".repeat(400_000) : "abc", "0", c.repeat(43));
    await ask("DELETE", { address: OTHER });
    // A mark stays of the one that was removed. It is no copy.
    const room = 2 * roomFor(3) + roomFor(400_000);
    expect(raw.prepare(look).get()).toEqual({ used: room, copies: 3 });
    raw.exec(clear);
    expect(raw.prepare(look).get()).toEqual({ used: 2 * roomFor(3), copies: 2 });
  });

  it("writes nothing when a copy that is gone is removed again", async () => {
    await store("abc");
    await ask("DELETE");
    const before = raw.prepare("SELECT version FROM copies").get();
    await ask("DELETE");
    expect(raw.prepare("SELECT version FROM copies").get()).toEqual(before);
  });

  it("writes nothing when a copy is fetched again on the same day", async () => {
    await store("abc");
    const run = vi.spyOn(env.DB, "prepare");
    await ask("POST");
    expect(run.mock.calls.filter(([sql]) => !/^\s*SELECT/i.test(sql))).toEqual([]);
  });
});

describe("requests that are refused", () => {
  it("without a proper proof", async () => {
    for (const address of [null, "", "short", `${ADDRESS}A`, "A".repeat(42) + "!"]) expect(await why(await ask("POST", { address }))).toEqual([401, "address"]);
  });

  it("with something that is not a locked copy", async () => {
    for (const body of ["", "<script>", '{"a":1}', "ab cd"]) expect(await why(await store(body))).toEqual([400, "body"]);
    for (const version of [undefined, "", "-1", "1.5", "abc", "9".repeat(20)]) expect(await why(await ask("PUT", { body: "abc", version }))).toEqual([400, "version"]);
  });

  it("with a copy that is too large, before reading it when the browser says so", async () => {
    expect(await why(await store("a".repeat(MAX_BODY + 1)))).toEqual([413, "size"]);
    const said = new Request("https://typid.test/api/sync", {
      method: "PUT",
      headers: { Authorization: `Bearer ${ADDRESS}`, "X-Typid-Version": "0", "Content-Length": String(MAX_BODY + 1) },
      body: "abc",
    });
    const read = vi.spyOn(said, "text");
    expect(await why(await worker.fetch(said, env))).toEqual([413, "size"]);
    expect(read).not.toHaveBeenCalled();
    expect((await store("a".repeat(MAX_BODY))).status).toBe(204);
  });

  it("when one copy is stored far too often, until the next hour", async () => {
    let version = "0";
    for (let i = 0; i < WRITES_PER_HOUR; i++) {
      const r = await store(`v${i}`, version);
      expect(r.status).toBe(204);
      version = versionOf(r);
    }
    const refused = await store("once_more", version);
    expect(refused.headers.get("Retry-After")).toBe("3600");
    expect(await why(refused)).toEqual([429, "often"]);
    vi.setSystemTime(NOON + 3_600_000);
    expect((await store("once_more", version)).status).toBe(204);
  });

  it("when a copy arrives in pieces that never say how much is coming, after reading no more than a copy may hold", async () => {
    let pulled = 0;
    const long = new ReadableStream<Uint8Array>({
      pull(controller) {
        // Long, but not endless: code that reads it all should fail this test and not take the computer down.
        if (pulled >= 8_000_000) return controller.close();
        pulled += 100_000;
        controller.enqueue(new Uint8Array(100_000).fill(65));
      },
    });
    const request = new Request("https://typid.test/api/sync", { method: "PUT", headers: { Authorization: `Bearer ${ADDRESS}`, "X-Typid-Version": "0" }, body: long, duplex: "half" } as RequestInit);
    expect(await why(await worker.fetch(request, env))).toEqual([413, "size"]);
    expect(pulled).toBeLessThan(MAX_BODY + 400_000);
  });

  it("when one place asks too often", async () => {
    const limit = vi.fn(async () => ({ success: false }));
    env.SYNC_LIMIT = { limit };
    const refused = await ask("POST", { headers: { "CF-Connecting-IP": "203.0.113.9" } });
    expect(refused.headers.get("Retry-After")).toBe("60");
    expect(await why(refused)).toEqual([429, "often"]);
    expect(limit).toHaveBeenCalledWith({ key: "203.0.113.9" });
  });

  it("for a new copy when the room for new ones is used up, while learners who came back go on", async () => {
    const mine = versionOf(await store("abc"));
    const almost = versionOf(await store("abc", "0", "D".repeat(43)));
    for (const day of [1, 2]) {
      vi.setSystemTime(NOON + day * 86_400_000);
      await ask("POST");
      if (day === 1) await ask("POST", { address: "D".repeat(43) });
    }
    const fresh = versionOf(await store("x", "0", OTHER));
    raw.prepare("UPDATE room SET used = ?").run(ROOM_FOR_NEW - 5);
    expect(await why(await store("too_long", "0", "C".repeat(43)))).toEqual([507, "full"]);
    // Growing a copy that is as new does not get around it; storing it no larger does no harm.
    expect(await why(await store("much_longer", fresh, OTHER))).toEqual([507, "full"]);
    const kept = versionOf(await store("y", fresh, OTHER));
    expect((await store("much_longer", mine)).status).toBe(204);
    // Coming back once is not enough, and neither may a copy grow by leaps then.
    expect(await why(await store("much_longer", almost, "D".repeat(43)))).toEqual([507, "full"]);
    expect(await why(await store("a".repeat(60_000), versionOf(await ask("POST"))))).toEqual([507, "full"]);
    // When everything is full, a copy that does not grow can still be stored.
    raw.prepare("UPDATE room SET used = ?").run(ROOM);
    const now = versionOf(await ask("POST"));
    expect(await why(await store("even_longer_than_that", now))).toEqual([507, "full"]);
    expect((await store("shorter", now)).status).toBe(204);
    expect((await store("z", kept, OTHER)).status).toBe(204);
  });

  it("for new copies that arrive at the same moment, as soon as the room is used up", async () => {
    env.DB = distant(env.DB);
    const room = roomFor(3);
    raw.prepare("UPDATE room SET used = ?").run(ROOM_FOR_NEW - 2 * room);
    const names = ["C", "D", "E", "F", "G"].map((letter) => letter.repeat(43));
    const answers = await Promise.all(names.map((name) => store("abc", "0", name)));
    // The others are told to look again, and hear then that there is no room.
    expect(answers.map((r) => r.status).sort()).toEqual([204, 204, 409, 409, 409]);
    expect(raw.prepare("SELECT used FROM room").get()).toMatchObject({ used: ROOM_FOR_NEW });
    expect(await why(await store("abc", "0", names[answers.findIndex((r) => r.status === 409)]))).toEqual([507, "full"]);
  });

  it("for copies in use that grow at the same moment, as soon as the room is used up", async () => {
    const names = ["C", "D", "E"].map((letter) => letter.repeat(43));
    const versions: string[] = [];
    for (const name of names) versions.push(versionOf(await store("abc", "0", name)));
    raw.prepare("UPDATE copies SET days = 3").run();
    raw.prepare("UPDATE room SET used = ?").run(ROOM - 1000);
    env.DB = distant(env.DB);
    const answers = await Promise.all(names.map((name, i) => store("a".repeat(1003), versions[i], name)));
    expect(answers.map((r) => r.status).sort()).toEqual([204, 409, 409]);
    expect(raw.prepare("SELECT used FROM room").get()).toMatchObject({ used: ROOM });
    // One that does not grow is still taken.
    const other = answers.findIndex((r) => r.status === 409);
    expect((await store("abd", versions[other], names[other])).status).toBe(204);
  });

  it("without reading the whole table for it", async () => {
    await store("abc");
    const sql = vi.spyOn(env.DB, "prepare");
    await store("x", "0", OTHER);
    for (const [text] of sql.mock.calls) {
      const plan = raw.prepare(`EXPLAIN QUERY PLAN ${text}`).all(...Array((text.match(/\?/g) ?? []).length).fill(1)) as { detail: string }[];
      expect(plan.map((p) => p.detail).join(" "), text).not.toMatch(/SCAN copies/);
    }
  });

  it("with another method or address, and with nothing an answer could leak", async () => {
    // Reading is a POST: a GET could be kept by a cache on the way, as an earlier offline worker of this site did.
    for (const method of ["GET", "HEAD", "PATCH"]) expect((await ask(method)).status, method).toBe(405);
    // A page on another site asks first whether it may. It may not.
    const asked = await worker.fetch(new Request("https://typid.test/api/sync", { method: "OPTIONS", headers: { Origin: "https://evil.test" } }), env);
    expect(asked.status).toBe(405);
    expect(asked.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(await why(await ask("GET", { path: "/api/other" }))).toEqual([404, "path"]);
    expect(await why(await ask("GET", { path: "/api/sync/x" }))).toEqual([404, "path"]);
  });

  it("when the database fails, without saying how", async () => {
    env.DB = { prepare: () => { throw new Error("D1_ERROR: secret detail"); } };
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await ask("POST");
    expect(await why(r)).toEqual([503, "storage"]);
    expect(JSON.stringify(quiet.mock.calls)).not.toContain(ADDRESS);
  });
});

describe("where a request comes from", () => {
  it("is the whole address for IPv4, and the network for IPv6, where one connection has countless addresses", () => {
    expect(placeOf("203.0.113.9")).toBe("203.0.113.9");
    const home = placeOf("2001:db8:1:2:a:b:c:d");
    for (const same of ["2001:db8:1:2::1", "2001:0db8:0001:0002::3e8", "2001:DB8:1:2:ffff::"]) expect(placeOf(same), same).toBe(home);
    expect(placeOf("2001:db8:1:3::1")).not.toBe(home);
    expect(placeOf("2001:db8::1")).toBe(placeOf("2001:db8:0:0:5::"));
    expect(placeOf("::1")).toBe(placeOf("0:0:0:0:9::"));
    // Some providers give each customer many networks.
    expect(placeOf("2001:db8:1:2::1", 3)).toBe(placeOf("2001:db8:1:fff::9", 3));
    expect(placeOf("2001:db8:1:2::1", 3)).not.toBe(placeOf("2001:db8:2:2::1", 3));
    expect(placeOf("203.0.113.9", 3)).toBe("203.0.113.9");
  });

  it("is asked about twice for a first copy: there are few of those, and they take room", async () => {
    env.SYNC_LIMIT = { limit: vi.fn(async () => ({ success: true })) };
    env.SYNC_NEW = { limit: vi.fn(async () => ({ success: false })) };
    const from = { "CF-Connecting-IP": "2001:db8:1:2::1" };
    const refused = await ask("PUT", { body: "abc", version: "0", headers: from });
    expect(await why(refused)).toEqual([429, "often"]);
    expect(env.SYNC_NEW.limit).toHaveBeenCalledWith({ key: placeOf("2001:db8:1:ffff::1", 3), delta: 1 });
    await ask("POST", { headers: from });
    expect(env.SYNC_NEW.limit).toHaveBeenCalledTimes(1);
    // A copy that grows by leaps takes as much room as a new one.
    env.SYNC_NEW.limit = vi.fn(async () => ({ success: true }));
    const version = versionOf(await ask("PUT", { body: "abc", version: "0", headers: from }));
    const next = versionOf(await ask("PUT", { body: "a".repeat(5000), version, headers: from }));
    expect(env.SYNC_NEW.limit).toHaveBeenCalledTimes(1);
    await ask("PUT", { body: "a".repeat(100_000), version: next, headers: from });
    expect(env.SYNC_NEW.limit).toHaveBeenCalledTimes(2);
  });
});

describe("the limit on room taken from one place", () => {
  /** How many passes there are, and how many were taken. */
  let [allowed, taken] = [0, 0];
  /** Stores a copy from this place. A browser says how long it is (`says`), but nothing makes it do so. */
  const put = (body: string, version = "0", address = ADDRESS, says = false) =>
    ask("PUT", { body, version, address, headers: { "CF-Connecting-IP": "203.0.113.9", ...(says ? { "Content-Length": String(body.length) } : null) } });
  /** How many passes a request took. */
  const passes = async (request: () => Promise<Response>) => {
    taken = 0;
    const { status } = await request();
    return [status, taken];
  };

  beforeEach(() => {
    [allowed, taken] = [Infinity, 0];
    // As Cloudflare's: a call is good while there is any pass left, and one that is refused takes none.
    env.SYNC_NEW = {
      limit: vi.fn(async ({ delta = 1 }: { key: string; delta?: number }) => {
        if (taken >= allowed) return { success: false };
        taken += delta;
        return { success: true };
      }),
    };
  });

  it("asks for more of the largest copies, and refuses none for its size", async () => {
    expect(await passes(() => put("abc"))).toEqual([204, 1]);
    expect(await passes(() => put("a".repeat(90_000), "0", OTHER))).toEqual([204, 1]);
    expect(await passes(() => put("a".repeat(250_000), "0", "C".repeat(43)))).toEqual([204, 3]);
    // What wrangler.jsonc allows in a minute is enough for the longest copy there is.
    const settings = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
    const inAMinute = Number(/"SYNC_NEW".*?"limit": (\d+)/.exec(settings)![1]);
    const [status, most] = await passes(() => put("a".repeat(MAX_BODY), "0", "D".repeat(43)));
    expect(status).toBe(204);
    expect(most).toBeLessThanOrEqual(inAMinute);
  });

  it("stores nothing when the passes run out halfway", async () => {
    allowed = 1;
    expect(await passes(() => put("a".repeat(250_000)))).toEqual([429, 1]);
    expect(raw.prepare("SELECT COUNT(*) AS n FROM copies").get()).toMatchObject({ n: 0 });
  });

  it("takes them all at once and before the copy is read, when the browser says how long it is", async () => {
    expect(await passes(() => put("a".repeat(250_000), "0", ADDRESS, true))).toEqual([204, 3]);
    expect(env.SYNC_NEW!.limit).toHaveBeenCalledTimes(1);
    // One that is too long is refused for that, whatever is left, and takes nothing from the others.
    expect(await passes(() => put("a".repeat(MAX_BODY + 1), "0", OTHER, true))).toEqual([413, 0]);
    allowed = 0;
    const unread = new Request("https://typid.test/api/sync", {
      method: "PUT",
      headers: { Authorization: `Bearer ${OTHER}`, "X-Typid-Version": "0", "CF-Connecting-IP": "203.0.113.9", "Content-Length": "250000" },
      body: "a".repeat(250_000),
    });
    expect((await worker.fetch(unread, env)).status).toBe(429);
    expect(unread.bodyUsed).toBe(false);
  });

  it("lets a class with much to store in, half of it at a time, when all of them start in the same second", async () => {
    allowed = 30;
    const pupils = Array.from({ length: 30 }, (_, i) => String(i).padStart(43, "0"));
    /** The next minute: `who` start together, and the copies are on their way for a while. Gives those who have to try again. */
    const minute = async (who: string[]) => {
      taken = 0;
      const arrived = new Promise((resolve) => setTimeout(resolve, 30));
      const answers = await Promise.all(
        who.map((address) => {
          const body = new ReadableStream<Uint8Array>({
            async pull(controller) {
              await arrived;
              controller.enqueue(new TextEncoder().encode("a".repeat(110_000)));
              controller.close();
            },
          });
          const headers = { Authorization: `Bearer ${address}`, "X-Typid-Version": "0", "CF-Connecting-IP": "203.0.113.9", "Content-Length": "110000" };
          return worker.fetch(new Request("https://typid.test/api/sync", { method: "PUT", headers, body, duplex: "half" } as RequestInit), env);
        }),
      );
      return who.filter((_, i) => answers[i].status !== 204);
    };
    const waiting = await minute(pupils);
    expect(waiting).toHaveLength(15);
    expect(await minute(waiting)).toHaveLength(0);
  });

  it("asks nothing of a copy that grows a little, until the room for new ones is used up", async () => {
    const first = await put("abc");
    raw.prepare("UPDATE copies SET days = 3").run();
    taken = 0;
    const second = await put("a".repeat(25_000), versionOf(first));
    expect([second.status, taken]).toEqual([204, 0]);
    raw.prepare("UPDATE room SET used = ?").run(ROOM_FOR_NEW + 1);
    const third = await put("a".repeat(50_000), versionOf(second));
    expect([third.status, taken]).toEqual([204, 3]);
    // One that does not grow costs nothing.
    expect(await passes(() => put("b".repeat(50_000), versionOf(third)))).toEqual([204, 0]);
  });

  it("asks as much of a copy that grows in many steps as of one that is big from the start", async () => {
    let last = await put("a".repeat(40_000));
    taken = 0;
    // 40,000, 80,000, … 240,000 characters: the copy passes 100,000 and 200,000 on the way.
    for (let size = 80_000; size <= 240_000; size += 40_000) {
      last = await put("a".repeat(size), versionOf(last));
      expect(last.status).toBe(204);
    }
    // At once it would be 3 passes, and the first of them was paid with the first copy.
    expect(taken).toBe(2);
  });
});

describe("the limit on requests from one place", () => {
  it("leaves room for a classroom behind one address: thirty pupils, two devices each, all at once", () => {
    const settings = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
    const [, limit, period] = /"simple": \{ "limit": (\d+), "period": (\d+) \}/.exec(settings)!;
    // A round is two requests, and four when two devices store at the same moment.
    expect(Number(limit) / (Number(period) / 60)).toBeGreaterThanOrEqual(30 * 2 * 4);
  });
});

describe("the file Cloudflare starts from", () => {
  it("exports the worker and nothing else, or Cloudflare will not start it", () => {
    expect(Object.keys(entry)).toEqual(["default"]);
    expect(entry.default).toBe(worker);
  });
});

describe("every answer", () => {
  it("is never kept by a browser or a server on the way", async () => {
    await store("abc");
    for (const r of [await ask("POST"), await ask("POST", { address: OTHER }), await ask("DELETE"), await ask("PATCH")]) {
      expect(r.headers.get("Cache-Control")).toBe("no-store");
      expect(r.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(r.headers.get("X-Typid-Sync")).toBe("1");
    }
  });

  it("is the site's own for everything outside /api/", async () => {
    const page = await ask("GET", { path: "/nope/" });
    expect([page.status, await page.text()]).toEqual([404, "the site"]);
  });
});
