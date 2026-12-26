/*
 * Typid's service worker. It makes the site installable and usable offline,
 * and it is built so that a learner never gets a stale or a broken page.
 *
 * Written by hand and served as it stands. The only build step is
 * scripts/stamp-sw.mjs, which fills in the two lines marked "stamp" below
 * after `next build`. The page's side lives in src/features/shell/Offline.tsx.
 *
 * WHAT HAPPENS TO A REQUEST
 *
 *   a page load                        network-first: the newest page when
 *   page data (Next's "?_rsc" files)   online, the last seen copy when offline
 *   /_next/static/... (hashed names)   cache-first: such a file never changes
 *   our other files (books, icons)     stale-while-revalidate
 *   another site, or anything but GET  not touched, never cached
 *
 *   A page asked for offline that was never stored: go to the stored home page.
 *
 * WHY A STORED PAGE CANNOT BREAK
 *
 *   1. A page and the hashed files it loads are stored in the same cache, and
 *      a cache is only ever deleted whole. So a stored page always finds the
 *      scripts and styles it was built with.
 *   2. Only complete, successful answers are stored (status 200, not a
 *      redirect), and never a page of HTML in the place of a script or style.
 *   3. There is one cache per build stamp. A new build never reads an old
 *      build's cache.
 *
 * THE UPDATE PATH
 *
 *   Start: worker A controls an open tab showing a page from deployment A.
 *   Its cache is "typid-A".
 *
 *   1. Deployment B goes live.
 *      Nothing happens to the open tab. The scripts it runs are loaded, and
 *      typid-A still holds every file it has used, even if the host no longer
 *      does. No code is swapped under a lesson.
 *      If the learner moves to another page, the page data comes from the
 *      network (B). Next sees it belongs to another build and does a full
 *      page load instead, which is step 2.
 *
 *   2. First reload (or the first visit after the deployment).
 *      Worker A answers the page load network-first, so the learner gets B's
 *      page straight away: never the stale one. B's scripts have new names,
 *      so A fetches them and stores them in typid-A beside the page.
 *      On the same load the browser fetches sw.js again, sees the new stamp
 *      and installs worker B. B stores B's home page and its files in
 *      "typid-B" (all of them or the install fails and A simply stays), and
 *      then B WAITS. It never calls skipWaiting on its own: taking over
 *      deletes typid-A, and a tab may still be running A's code mid-lesson.
 *      The page notices the waiting worker and, once the learner is not
 *      typing, shows a toast ("A new version is ready. Reload to get it.")
 *      and keeps a small note with a Reload button under the footer.
 *
 *   3. Second reload.
 *      Either the learner presses that Reload button, or reloads the usual
 *      way and the page finds B already waiting as it loads. In both cases
 *      the page sends B a SKIP_WAITING message. (For the second case B only
 *      agrees if that tab is the one open tab, and the page only asks if it
 *      is online and nobody is typing.) B activates, deletes typid-A, claims
 *      the tab, and the page reloads itself once. That load is answered by B
 *      from the network and stored in typid-B. Everything is B from here on.
 *
 *   If the learner does neither, B takes over when the last tab closes: the
 *   browser's own rule.
 *
 *   Other tabs open when B takes over are not reloaded. They keep running the
 *   code they have and show the same note.
 *
 *   Offline at any step: whichever worker is in control answers from its own
 *   cache, where each stored page sits beside its own files. The page does
 *   not let B take over while offline, because typid-B starts out holding
 *   only the home page.
 */

// The next two lines are rewritten by scripts/stamp-sw.mjs. Keep each on one line.
// stamp: a fingerprint of the build. A new one means a new worker and a new cache.
const BUILD = "dev";
// stamp: site paths stored at install: the home page and the files it needs.
const PRECACHE = ["/"];

const PREFIX = "typid-";
const CACHE = PREFIX + BUILD;
const ORIGIN = self.location.origin;
const HOME = ORIGIN + "/";
// A static host does not vary its answers, so stored copies match on URL alone.
const BY_URL = { ignoreVary: true };

// ---------------------------------------------------------------------------
// Routing. These two functions are a copy of strategyFor and cacheKeyFor in
// src/features/shell/offlineRules.ts, which this file cannot import. Change both
// together: offline.test.ts runs the same requests through both copies.
// ---------------------------------------------------------------------------

function strategyFor({ method, url, origin, mode }) {
  if (method !== "GET") return "bypass";
  let target;
  try {
    target = new URL(url);
  } catch {
    return "bypass";
  }
  if (target.protocol !== "http:" && target.protocol !== "https:") return "bypass";
  if (target.origin !== origin) return "bypass";
  if (mode === "navigate") return "network-first";
  if (target.pathname.startsWith("/_next/static/")) return "cache-first";
  if (target.searchParams.has("_rsc")) return "network-first";
  return "stale-while-revalidate";
}

// A page is stored by its path alone (the host sends the same file whatever
// the query). Other files keep their query but lose "_rsc", which Next
// changes from request to request for the same file.
function cacheKeyFor(url, mode) {
  const key = new URL(url);
  key.hash = "";
  if (mode === "navigate") key.search = "";
  else key.searchParams.delete("_rsc");
  return key.href;
}

// ---------------------------------------------------------------------------
// Storing
// ---------------------------------------------------------------------------

// Only a complete, successful answer is worth keeping. A redirected one would
// be refused later as the answer to a page load. And HTML in the place of a
// hashed file is a host's "not found" page in disguise: cache-first would
// keep serving it.
function storable(response, hashed) {
  if (response.status !== 200 || response.redirected) return false;
  return !(hashed && (response.headers.get("content-type") || "").includes("text/html"));
}

// Stores a copy without holding up the answer. A full disk is not an error
// the learner should see, so a failed write is dropped.
function store(event, cache, key, response, hashed) {
  if (storable(response, hashed)) event.waitUntil(cache.put(key, response.clone()).catch(() => {}));
}

// ---------------------------------------------------------------------------
// Life cycle
// ---------------------------------------------------------------------------

// Install: store the home page and its files. addAll is all or nothing, so a
// half-stored shell cannot exist. The pages are fetched past the browser's
// own cache ("reload") so that a new worker never stores an old home page;
// hashed files may come from it, since they cannot be out of date.
// There is no skipWaiting here on purpose: see THE UPDATE PATH above.
self.addEventListener("install", (event) => {
  const requests = PRECACHE.map(
    (path) => new Request(path, { cache: path.startsWith("/_next/static/") ? "default" : "reload" }),
  );
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(requests)));
});

// Activate: this worker is now the one in charge. Delete the caches of older
// builds, then take control of the pages that are already open.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

// Messages from Offline.tsx.
self.addEventListener("message", (event) => {
  const message = event.data || {};
  if (message.type === "SKIP_WAITING") event.waitUntil(takeOver(message.ifAlone));
  if (message.type === "WARM") event.waitUntil(warm(message.page, message.urls));
});

// The only place skipWaiting is called. Without ifAlone the learner pressed
// Reload. With it, a page that has only just loaded is asking by itself, and
// that must not disturb a lesson going on in another tab.
async function takeOver(ifAlone) {
  if (ifAlone) {
    const tabs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (tabs.length > 1) return;
  }
  await self.skipWaiting();
}

// A first-time visitor's page loaded before this worker existed, so nothing
// it fetched went past us. The page sends its address and the list of what it
// loaded; store whatever is not here yet, so that page works offline at once.
async function warm(page, urls) {
  const cache = await caches.open(CACHE);
  const wanted = [[page, "navigate"]].concat((Array.isArray(urls) ? urls : []).map((url) => [url, "cors"]));
  await Promise.all(
    wanted.map(async ([url, mode]) => {
      if (typeof url !== "string") return;
      const strategy = strategyFor({ method: "GET", url, origin: ORIGIN, mode });
      if (strategy === "bypass") return;
      const key = cacheKeyFor(url, mode);
      if (await cache.match(key, BY_URL)) return;
      try {
        const response = await fetch(url);
        if (storable(response, strategy === "cache-first")) await cache.put(key, response);
      } catch {
        // Offline already, or the disk is full: there is nothing to add.
      }
    }),
  );
}

// ---------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const strategy = strategyFor({ method: request.method, url: request.url, origin: ORIGIN, mode: request.mode });
  // Not answering hands the request back to the browser, untouched.
  if (strategy === "bypass") return;
  const key = cacheKeyFor(request.url, request.mode);
  if (strategy === "network-first") event.respondWith(networkFirst(event, key));
  else if (strategy === "cache-first") event.respondWith(cacheFirst(event, key));
  else event.respondWith(staleWhileRevalidate(event, key));
});

// Pages and page data. Online, the network always wins, so a new deployment
// shows on the very next load. Offline, the last stored copy.
async function networkFirst(event, key) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(event.request);
    store(event, cache, key, response, false);
    return response;
  } catch (offline) {
    const stored = await cache.match(key, BY_URL);
    if (stored) return stored;
    // A page never opened before. Send the learner to the stored home page
    // rather than answering with its HTML here: Next would then show the
    // home page under this page's address and remember that pairing.
    if (event.request.mode === "navigate" && key !== HOME && (await cache.match(HOME, BY_URL))) {
      return Response.redirect(HOME, 302);
    }
    // Page data never fetched before: fail, and Next does a full page load.
    throw offline;
  }
}

// Hashed build files. The name is a hash of the contents, so a stored copy
// is always the right one and the network is only asked once.
async function cacheFirst(event, key) {
  const cache = await caches.open(CACHE);
  const stored = await cache.match(key, BY_URL);
  if (stored) return stored;
  const response = await fetch(event.request);
  store(event, cache, key, response, true);
  return response;
}

// Our other files. Answer from the cache at once and fetch a fresh copy for
// next time; with nothing stored yet, wait for the network.
async function staleWhileRevalidate(event, key) {
  const cache = await caches.open(CACHE);
  const stored = await cache.match(key, BY_URL);
  const fresh = fetch(event.request).then((response) => {
    store(event, cache, key, response, false);
    return response;
  });
  if (!stored) return fresh;
  event.waitUntil(fresh.catch(() => {}));
  return stored;
}
