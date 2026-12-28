/**
 * Offline support: the decisions, as plain functions.
 *
 * `strategyFor` and `cacheKeyFor` are the service worker's routing rules.
 * public/sw.js is served as a plain file and cannot import this module, so it
 * carries its own copy of both. Change the two together: offline.test.ts runs
 * one table of requests against this file and against the copy in sw.js, and
 * fails when they disagree.
 *
 * The rest is the page's side of an update, used by Offline.tsx.
 *
 * Why this file is not called offline.ts: on a Mac, file names ignore case, so
 * an import of "./Offline" would find offline.ts before Offline.tsx and the
 * type check would fail (TS1149). Keep the two names different in more than case.
 */

/** Where the worker is served from. Its scope is the whole site. */
export const WORKER_URL = "/sw.js";

/** Every cache the worker makes is named this plus a build stamp. */
export const CACHE_PREFIX = "typid-";

/** What the page can tell the worker (`postMessage({ type, ... })`). */
export const MESSAGE = {
  /** To the waiting worker: take over now. With `ifAlone`, only when one tab is open. */
  takeOver: "SKIP_WAITING",
  /** To the active worker: store `page`, with the files it names, and the files in `urls`. */
  warm: "WARM",
} as const;

/** How long the page waits for a worker it asked to take over. */
export const ASK_MS = 4000;

// ---------------------------------------------------------------------------
// Routing (mirrored in public/sw.js)
// ---------------------------------------------------------------------------

export type Strategy = "network-first" | "cache-first" | "stale-while-revalidate" | "bypass";

export interface RequestFacts {
  /** `request.method` */
  method: string;
  /** `request.url`, always absolute */
  url: string;
  /** The site's own origin, for example "https://typid.example" */
  origin: string;
  /** `request.mode`; "navigate" is a page load */
  mode: string;
}

/**
 * Picks how the worker answers a request.
 *
 * - "bypass": not ours to cache (another site, or anything but GET). The
 *   worker does not answer; the browser carries on as if it were not there.
 * - "network-first": pages, and the page data Next fetches to move between
 *   pages (marked by its `_rsc` query). Newest when online, last seen offline.
 * - "cache-first": files under /_next/static/. Their names contain a hash of
 *   their contents, so a name never means two different things.
 * - "stale-while-revalidate": the rest of our own files (books, icons, the
 *   manifest). Answer from the cache, refresh the copy for next time.
 */
export function strategyFor({ method, url, origin, mode }: RequestFacts): Strategy {
  if (method !== "GET") return "bypass";
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    return "bypass";
  }
  if (target.protocol !== "http:" && target.protocol !== "https:") return "bypass";
  if (target.origin !== origin) return "bypass";
  // What the server works out (syncing) is never stored: an old answer would pass for the latest.
  if (target.pathname.startsWith("/api/")) return "bypass";
  if (mode === "navigate") return "network-first";
  if (target.pathname.startsWith("/_next/static/")) return "cache-first";
  if (target.searchParams.has("_rsc")) return "network-first";
  return "stale-while-revalidate";
}

/**
 * The name a response is stored under.
 *
 * A static host sends the same file whatever the query, so a page is stored
 * by its path alone: /test/?mode=words and /test/ are one entry. Other files
 * keep their query but lose `_rsc`, which Next changes from request to request
 * for the same file.
 */
export function cacheKeyFor(url: string, mode: string): string {
  const key = new URL(url);
  key.hash = "";
  if (mode === "navigate") key.search = "";
  else key.searchParams.delete("_rsc");
  return key.href;
}

// ---------------------------------------------------------------------------
// The page's side of an update
// ---------------------------------------------------------------------------

export type WaitingAction = "apply" | "offer" | "hold";

/**
 * A new worker is installed and waiting. What should this page do?
 *
 * - "hold": offline. The new worker starts with an almost empty cache, so
 *   letting it in now would take away the pages the learner can still open.
 * - "apply": the page has only just loaded with the worker already waiting,
 *   and nobody is typing, so nothing can be lost: ask the worker to take over
 *   (it agrees only if this is the one open tab) and reload once.
 * - "offer": the page is in use. Say that a new version is ready and wait
 *   for the learner to choose.
 */
export function whenWaiting(now: { atLoad: boolean; typing: boolean; online: boolean }): WaitingAction {
  if (!now.online) return "hold";
  if (now.atLoad && !now.typing) return "apply";
  return "offer";
}

export type ControlAction = "reload" | "warm" | "offer" | "nothing";

/**
 * A worker has just taken control of this page. What should the page do?
 *
 * - "warm": the very first install. The page loaded before any worker
 *   existed, so hand the worker the list of what it loaded.
 * - "nothing": the page had no worker for another reason (a forced reload).
 * - "reload": this page asked for the new version, and nobody is typing.
 * - "offer": another tab let the new version in, or the learner began typing
 *   after this page asked. The page keeps running as it is; it only says a
 *   new version is ready.
 */
export function whenControlChanges(now: {
  wasControlled: boolean;
  firstInstall: boolean;
  asked: boolean;
  typing: boolean;
}): ControlAction {
  if (!now.wasControlled) return now.firstInstall ? "warm" : "nothing";
  if (now.asked && !now.typing) return "reload";
  return "offer";
}

/**
 * From everything a page has loaded (`performance.getEntriesByType("resource")`),
 * the files worth handing to a newly installed worker: our own, once each.
 */
export function warmUrls(loaded: readonly string[], origin: string, limit = 200): string[] {
  const urls = new Set<string>();
  for (const entry of loaded) {
    if (urls.size >= limit) break;
    if (strategyFor({ method: "GET", url: entry, origin, mode: "cors" }) === "bypass") continue;
    const url = new URL(entry);
    url.hash = "";
    urls.add(url.href);
  }
  return [...urls];
}
