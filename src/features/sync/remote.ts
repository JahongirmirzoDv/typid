/** Talks to the sync service (worker/sync.ts). What it sends is locked, and only this site is ever asked. */
import { openBox, sealBox } from "./box";
import type { SyncKeys } from "./code";
import type { SyncProblem } from "./plan";
import { NewerCopyError, readSnapshot, type RemotePort, type Snapshot } from "./round";

const PATH = "/api/sync";
/** How long to wait for the next sign of life from the network. */
const PATIENCE_MS = 30_000;
/** What even a poor connection sends in a second. A large copy gets the time it needs. */
const SLOW_BYTES_PER_SECOND = 4000;

/** A round that could not be finished, and why. */
export class SyncError extends Error {
  constructor(readonly problem: SyncProblem) {
    super(problem);
    this.name = "SyncError";
  }
}

const BY_STATUS: Readonly<Record<number, SyncProblem>> = { 413: "size", 429: "often", 507: "full" };

interface Answer {
  status: number;
  version: string | null;
  /** Reads the copy that came with the answer. */
  text(): Promise<string>;
  /** Stops the copy from arriving. */
  leave(): void;
}

/** Calls the service. Every way in which the connection can fail, also halfway through a copy, is "offline". */
async function ask(
  { address }: SyncKeys,
  method: "POST" | "PUT" | "DELETE",
  { headers = {}, body, stop }: { headers?: Record<string, string>; body?: string; stop?: AbortSignal } = {},
): Promise<Answer> {
  const giveUp = new AbortController();
  if (stop?.aborted) giveUp.abort();
  stop?.addEventListener("abort", () => giveUp.abort(), { once: true });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const wait = (ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => giveUp.abort(), ms);
  };

  let response: Response;
  try {
    wait(PATIENCE_MS + ((body?.length ?? 0) / SLOW_BYTES_PER_SECOND) * 1000);
    response = await fetch(PATH, {
      method,
      body,
      headers: { Authorization: `Bearer ${address}`, ...headers },
      cache: "no-store",
      credentials: "omit",
      signal: giveUp.signal,
    });
  } catch {
    clearTimeout(timer);
    throw new SyncError("offline");
  }
  clearTimeout(timer);
  const { status } = response;

  // Any host answers an unknown address with some page; the service marks its answers. When the site's
  // daily limit is used up, or the service falls over, the host answers in its place.
  if (response.headers.get("X-Typid-Sync") !== "1") throw new SyncError(status === 429 || status >= 500 ? "server" : "unavailable");
  if (!response.ok && ![404, 409, 410].includes(status)) throw new SyncError(BY_STATUS[status] ?? "server");

  return {
    status,
    version: response.headers.get("X-Typid-Version"),
    leave: () => void response.body?.cancel().catch(() => undefined),
    async text() {
      if (!response.body) return "";
      const reader = response.body.pipeThrough(new TextDecoderStream() as unknown as ReadableWritablePair<string, Uint8Array>).getReader();
      let text = "";
      try {
        for (;;) {
          // Slow is fine as long as something arrives.
          wait(PATIENCE_MS);
          const { done, value } = await reader.read();
          if (done) return text;
          text += value;
        }
      } catch {
        throw new SyncError("offline");
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

export interface Remote extends RemotePort {
  /** The version of the copy last fetched or stored. */
  version: string | null;
  exists(): Promise<boolean>;
  remove(): Promise<void>;
}

/**
 * `fresh` is for a device that has just turned sync on: a copy that was
 * removed before is then no copy. For any other device it is the sign to stop.
 */
export function connect(keys: SyncKeys, { fresh = false, stop }: { fresh?: boolean; stop?: AbortSignal } = {}): Remote {
  const gone = (response: Answer): boolean => {
    if (response.status === 410 && !fresh) throw new SyncError("removed");
    return response.status === 404 || response.status === 410;
  };
  const remote: Remote = {
    version: null,

    async fetch(known) {
      const response = await ask(keys, "POST", { stop, headers: known === null ? {} : { "X-Typid-Known": known } });
      if (gone(response)) return null;
      if (response.status === 204) return "still";
      const version = response.version ?? "";
      const box = await response.text();
      let snapshot: Snapshot;
      try {
        snapshot = readSnapshot(await openBox(keys.key, box));
      } catch (error) {
        throw new SyncError(error instanceof NewerCopyError ? "newer" : "damaged");
      }
      remote.version = version;
      return { version, snapshot };
    },

    async store(next, version) {
      const response = await ask(keys, "PUT", { stop, headers: { "X-Typid-Version": version ?? "0" }, body: await sealBox(keys.key, next) });
      if (response.status !== 204) return "conflict";
      remote.version = response.version;
      return "stored";
    },

    async exists() {
      const response = await ask(keys, "POST");
      // Only whether there is a copy matters here, and not what is in it.
      response.leave();
      return !gone(response);
    },
    remove: async () => void (await ask(keys, "DELETE")),
  };
  return remote;
}
