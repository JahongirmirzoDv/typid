/**
 * The only code of Typid that runs on a server: it keeps one locked copy of a
 * learner's progress for each sync code. Everything else on the site is a
 * file, served without it.
 *
 *   POST   /api/sync   gives the copy, its version in X-Typid-Version
 *                      (204 when X-Typid-Known already names that version)
 *   PUT    /api/sync   stores a copy made from X-Typid-Version ("0": the first)
 *   DELETE /api/sync   removes it. An empty mark stays, so that the learner's
 *                      other devices are told (410) and do not store it again
 *
 * Reading is a POST and not a GET, because a GET can be answered from a cache.
 * An offline worker that this site used to have would do so, and a device that
 * is handed an old copy counts things twice.
 *
 * The browser says which copy it means, and proves its right to it, with one
 * secret in the Authorization header. Only its SHA-256 is stored. The copy is
 * locked before it arrives (src/features/sync/box.ts), so it cannot be read
 * here. Nothing about a request is written down.
 */

/** The parts of Cloudflare's D1 used here. */
export interface Database {
  prepare(sql: string): {
    bind(...values: (string | number)[]): {
      first<T>(): Promise<T | null>;
      run(): Promise<{ meta: { changes: number } }>;
    };
  };
}

export interface Env {
  DB: Database;
  ASSETS: { fetch(request: Request): Promise<Response> };
  /** Cloudflare's rate limiters: one for every request, and a stricter one for first copies. Without them nothing is limited. */
  SYNC_LIMIT?: Limiter;
  SYNC_NEW?: Limiter;
}

interface Limiter {
  limit(o: { key: string }): Promise<{ success: boolean }>;
}

/** The longest copy taken, in characters. D1 holds up to 2,000,000 bytes in a row. */
export const MAX_BODY = 1_900_000;
/**
 * The room for all copies together, in characters; the free database holds 500
 * MB. New copies may fill a part of it only, so that nobody can take the room
 * that learners who already sync need.
 */
export const ROOM = 440_000_000;
export const ROOM_FOR_NEW = 280_000_000;
export const WRITES_PER_HOUR = 60;
/** A copy nobody used for this many days is removed. */
export const KEEP_DAYS = 400;
/** The same for a copy that was never used on a second day. */
export const KEEP_UNUSED_DAYS = 60;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  // Lets the page tell an answer of this code from any other 404.
  "X-Typid-Sync": "1",
};

function refuse(status: number, error: string, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify({ error }), { status, headers: { ...HEADERS, "Content-Type": "application/json", ...headers } });
}

const often = (seconds: number) => refuse(429, "often", { "Retry-After": String(seconds) });

function answer(version: number, body: string | null = null): Response {
  return new Response(body, {
    status: body === null ? 204 : 200,
    headers: { ...HEADERS, "X-Typid-Version": String(version), ...(body === null ? null : { "Content-Type": "text/plain" }) },
  });
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Where a request comes from, for the limits: the address, or for IPv6 its
 * first half. The second half is the choice of whoever is asking.
 */
export function placeOf(address: string): string {
  if (!address.includes(":")) return address;
  const [head, tail] = address.toLowerCase().split("::");
  const groups = head === "" ? [] : head.split(":");
  if (tail !== undefined) {
    const after = tail === "" ? 0 : tail.split(":").length;
    while (groups.length < 8 - after) groups.push("0");
    if (after > 0) groups.push(...tail.split(":"));
  }
  return groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, "")).join(":");
}

/** The body as text, or `null` when it is longer than a copy may be. Reads no further than that. */
async function readBody(request: Request): Promise<string | null> {
  if (Number(request.headers.get("Content-Length") ?? 0) > MAX_BODY) return null;
  if (!request.body) return "";
  const reader = request.body.pipeThrough(new TextDecoderStream() as unknown as ReadableWritablePair<string, Uint8Array>).getReader();
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text;
    text += value;
    if (text.length > MAX_BODY) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
  }
}

async function read(request: Request, db: Database, address: string): Promise<Response> {
  const known = request.headers.get("X-Typid-Known");
  const row = await db.prepare("SELECT version, used_day, size FROM copies WHERE address = ?").bind(address).first<{ version: number; used_day: number; size: number }>();
  if (!row) return refuse(404, "none");
  if (row.size === 0) return refuse(410, "removed");
  const today = Math.floor(Date.now() / DAY);
  if (row.used_day < today) await db.prepare("UPDATE copies SET used_day = ?, returned = 1 WHERE address = ?").bind(today, address).run();
  if (known === String(row.version)) return answer(row.version);
  // Read together, so that the version is the one of this very copy.
  const copy = await db.prepare("SELECT version, body FROM copies WHERE address = ?").bind(address).first<{ version: number; body: string }>();
  return copy?.body ? answer(copy.version, copy.body) : refuse(410, "removed");
}

/** A version to start from. Random, so that it says nothing about when the copy was made. */
const firstVersion = () => 1 + Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) * 1e12);

async function store(request: Request, env: Env, address: string, place: string | null): Promise<Response> {
  const db = env.DB;
  const from = request.headers.get("X-Typid-Version") ?? "";
  if (!/^\d{1,15}$/.test(from)) return refuse(400, "version");
  const isFirst = from === "0";
  if (isFirst && env.SYNC_NEW && place && !(await env.SYNC_NEW.limit({ key: place })).success) return often(60);

  const body = await readBody(request);
  if (body === null) return refuse(413, "size");
  if (!/^[A-Za-z0-9_-]+$/.test(body)) return refuse(400, "body");

  const now = Date.now();
  const [hour, day] = [Math.floor(now / HOUR), Math.floor(now / DAY)];
  const row = await db
    .prepare("SELECT version, size, returned, hour, writes, (SELECT used FROM room WHERE id = 1) AS used FROM copies WHERE address = ?")
    .bind(address)
    .first<{ version: number; size: number; returned: number; hour: number; writes: number; used: number }>();
  const used = row?.used ?? (await db.prepare("SELECT used FROM room WHERE id = ?").bind(1).first<{ used: number }>())?.used ?? 0;
  const more = body.length - (row?.size ?? 0);
  const hasRoom = more <= 0 || used + more <= (row?.returned ? ROOM : ROOM_FOR_NEW);

  if (isFirst) {
    if (row && row.size > 0) return refuse(409, "conflict");
    if (!hasRoom) return refuse(507, "full");
    const version = row ? row.version + 1 : firstVersion();
    const made = await db
      .prepare(
        `INSERT INTO copies (address, version, body, size, used_day, hour, writes) VALUES (?, ?, ?, ?, ?, ?, 1)
         ON CONFLICT (address) DO UPDATE SET version = excluded.version, body = excluded.body, size = excluded.size,
           used_day = excluded.used_day, returned = 0, hour = excluded.hour, writes = 1 WHERE size = 0 AND version < excluded.version`,
      )
      .bind(address, version, body, body.length, day, hour)
      .run();
    return made.meta.changes > 0 ? answer(version) : refuse(409, "conflict");
  }

  if (!row || row.size === 0 || row.version !== Number(from)) return refuse(409, "conflict");
  if (row.hour === hour && row.writes >= WRITES_PER_HOUR) return often(3600);
  if (!hasRoom) return refuse(507, "full");
  const version = row.version + 1;
  const stored = await db
    .prepare(
      `UPDATE copies SET version = ?, body = ?, size = ?, used_day = ?, writes = CASE WHEN hour = ? THEN writes + 1 ELSE 1 END, hour = ?
       WHERE address = ? AND version = ? AND size > 0`,
    )
    .bind(version, body, body.length, day, hour, hour, address, row.version)
    .run();
  // Another device was quicker, between the look and the change.
  return stored.meta.changes > 0 ? answer(version) : refuse(409, "conflict");
}

async function sync(request: Request, env: Env): Promise<Response> {
  if (!["POST", "PUT", "DELETE"].includes(request.method)) return refuse(405, "method", { Allow: "POST, PUT, DELETE" });
  const from = request.headers.get("CF-Connecting-IP");
  const place = from && placeOf(from);
  if (env.SYNC_LIMIT && place && !(await env.SYNC_LIMIT.limit({ key: place })).success) return often(60);
  const proof = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.get("Authorization") ?? "")?.[1];
  if (!proof) return refuse(401, "address");

  const address = await sha256(proof);
  if (request.method === "POST") return read(request, env.DB, address);
  if (request.method === "PUT") return store(request, env, address, place);
  await env.DB.prepare("UPDATE copies SET body = '', size = 0, version = version + 1 WHERE address = ?").bind(address).run();
  return new Response(null, { status: 204, headers: HEADERS });
}

export const worker = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (!pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    if (pathname !== "/api/sync") return refuse(404, "path");
    try {
      return await sync(request, env);
    } catch (error) {
      // The kind of failure helps to find it; the request is not written down.
      console.error("sync:", error instanceof Error ? error.name : "failed");
      return refuse(503, "storage");
    }
  },

  /** Once a day: removes copies that nobody has used for a long time. */
  async scheduled(_event: unknown, env: Env): Promise<void> {
    const today = Math.floor(Date.now() / DAY);
    await env.DB.prepare("DELETE FROM copies WHERE used_day < ? OR (returned = 0 AND used_day < ?)").bind(today - KEEP_DAYS, today - KEEP_UNUSED_DAYS).run();
  },
};
