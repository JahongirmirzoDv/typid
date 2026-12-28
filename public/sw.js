/*
 * Typid's service worker. It makes the site installable and usable offline,
 * and it is built so that a learner never gets a stale or a broken page.
 *
 * Written by hand and served as it stands. The only build step is
 * scripts/stamp-sw.mjs, which fills in the four lines marked "stamp" below
 * after `next build`. The page's side lives in src/features/shell/Offline.tsx.
 *
 * WHAT HAPPENS TO A REQUEST
 *
 *   a page load                        network-first: the newest page when
 *   page data (Next's "?_rsc" files)   online, the last seen copy when offline
 *   /_next/static/... (hashed names)   cache-first: such a file never changes
 *   our other files (books, icons)     stale-while-revalidate
 *   another site, or anything but GET  not touched, never cached
 *   /api/... (syncing)                 not touched, never cached
 *
 *   A page asked for offline that is not stored: a short note that says so,
 *   with a link to the home page. Never another page in its place.
 *
 * WHAT IS STORED, AND WHEN
 *
 *   at install             the home page and the files it needs (PRECACHE).
 *                          All of them or none, so the list is kept short.
 *   after the first visit  what that page loaded before there was a worker.
 *                          The page hands over the list (WARM).
 *   in the background      every other page but the units of the Vim course,
 *                          and every hashed script, style and font (LATER).
 *                          This starts once the first page has handed over its
 *                          list, and again at each page load the network
 *                          answers, until nothing is missing. From then on the
 *                          site opens offline, those units apart. After an
 *                          update the units the learner had opened come first.
 *   as the learner goes    whatever a page asks for: page data, books. And
 *                          each page they open, a unit of the Vim course too:
 *                          moving by a link fetches the page data only, so
 *                          Offline.tsx names the page (WARM).
 *
 * WHY A STORED PAGE CANNOT BREAK
 *
 *   1. A page and the hashed files it loads are stored in the same cache, and
 *      a cache is only ever deleted whole. So a stored page always finds the
 *      scripts and styles it was built with. When the worker fetches a page
 *      by itself, with no browser loading it, it stores the files the page
 *      names first, and the page only when it holds them all.
 *   2. Only complete, successful answers are stored (status 200, not a
 *      redirect), and never a page of HTML in the place of a script or style.
 *   3. There is one cache per build stamp. A new build never takes a file from
 *      an old build's cache.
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
 *      is online and nobody is typing.) B activates, writes down which units
 *      of the Vim course were opened with A, deletes typid-A, claims the tab,
 *      and the page reloads itself once. That load is answered by B from the
 *      network and stored in typid-B, and B starts to fetch those units and
 *      the rest of the site into typid-B. Everything is B from here on.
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

// The next four "const" lines are rewritten by scripts/stamp-sw.mjs. Keep each on one line.
// stamp: a fingerprint of the build. A new one means a new worker and a new cache.
const BUILD = "dev";
// stamp: site paths stored at install: the home page and the files it needs.
const PRECACHE = ["/"];
// stamp: site paths stored afterwards, in the background: the other pages, but for the Vim units, and every hashed file.
const LATER = [];
// stamp: site paths stored when a learner opens them, and fetched again after an update: the Vim units.
const WHEN_OPENED = [];

const PREFIX = "typid-";
const CACHE = PREFIX + BUILD;
const ORIGIN = self.location.origin;
const HOME = ORIGIN + "/";
// Where a cache keeps the list of the units the learner opened, the one opened last at its end. No page has this address.
const OPENED = ORIGIN + "/opened-before";
// No more of them than this: all of them would add a third to what every update fetches.
const OPENED_MOST = 30;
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
  // What the server works out (syncing) is never stored: an old answer would pass for the latest.
  if (target.pathname.startsWith("/api/")) return "bypass";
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

// The hashed scripts, styles and fonts a page of HTML names, once each. This
// one is a copy of assetsIn in scripts/stamp-sw.mjs, and offline.test.ts holds
// the two to the same answer. Scripts marked "nomodule" are for browsers too
// old to run a service worker.
function filesIn(html) {
  const modern = html.replace(/<script\b[^>]*\snomodule\b[^>]*>/gi, "");
  const found = modern.match(/\/_next\/static\/[^"'\\\s<>?#&)]+/g) || [];
  return [...new Set(found.filter((path) => /\.(?:js|css|woff2)$/.test(path)))];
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
// the learner should see, so a failed write is dropped. The promise is for
// what has to wait until the copy is there.
function store(event, cache, key, response, hashed) {
  if (!storable(response, hashed)) return Promise.resolve();
  const stored = cache.put(key, response.clone()).catch(() => {});
  event.waitUntil(stored);
  return stored;
}

// The rest of this part is for what the worker fetches by itself, with no
// page waiting for the answer: the list a first page hands over (warm) and
// the rest of the site (fill).

// This build's cache, and what it holds: a stored address maps to true, one
// being fetched right now to the promise of its outcome.
async function openShelf() {
  const cache = await caches.open(CACHE);
  const held = new Map();
  for (const request of await cache.keys()) held.set(request.url, true);
  return { cache, held };
}

// Fetches one of our files into the cache unless it is there, and says
// whether the cache holds it in the end. Asked twice for the same file, it
// fetches once. `how` is the request's cache mode: "reload" goes past the
// browser's own cache. When the request fails outright (no connection, or a
// full disk) the returned promise fails, and the file can be tried again.
function keep(shelf, url, mode, how) {
  const strategy = strategyFor({ method: "GET", url, origin: ORIGIN, mode });
  if (strategy === "bypass") return false;
  const key = cacheKeyFor(url, mode);
  if (!shelf.held.has(key)) {
    const outcome = fetchAndKeep(shelf, url, key, strategy === "cache-first", how).catch((failure) => {
      shelf.held.delete(key);
      throw failure;
    });
    shelf.held.set(key, outcome);
  }
  return shelf.held.get(key);
}

async function fetchAndKeep(shelf, url, key, hashed, how) {
  const response = await fetch(new Request(url, { cache: how }));
  if (!storable(response, hashed)) return false;
  if ((response.headers.get("content-type") || "").includes("text/html")) {
    // A page. No browser is loading it, so nothing else will fetch its files:
    // store those first, and the page only when all of them are here.
    const files = filesIn(await response.clone().text());
    const kept = await Promise.all(files.map((path) => keep(shelf, ORIGIN + path, "cors", "default")));
    if (!kept.every(Boolean)) return false;
  }
  await shelf.cache.put(key, response);
  return true;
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
      const older = (await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== CACHE);
      await carryOpened(older).catch(() => {});
      for (const name of older) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

// The units the learner opened would be forgotten with the older caches. Take
// over the list of them, and fill() fetches the pages from this build. The
// pages themselves are not taken over: they name the scripts of the old one.
async function carryOpened(older) {
  const opened = [];
  for (const name of older) {
    const cache = await caches.open(name);
    // The worker from before the Vim course kept no list, so look at what is stored as well. It counts as older than the list.
    for (const request of await cache.keys()) opened.push(new URL(request.url).pathname);
    opened.push(...(await openedIn(cache)));
  }
  // The newest first, so that of a unit named twice the later place counts.
  const units = [...new Set(opened.reverse())].filter((path) => WHEN_OPENED.includes(path)).slice(0, OPENED_MOST);
  if (units.length) await keepOpened(await caches.open(CACHE), units.reverse());
}

async function openedIn(cache) {
  const list = await cache.match(OPENED);
  return list ? list.json() : [];
}

function keepOpened(cache, paths) {
  return cache.put(OPENED, new Response(JSON.stringify(paths)));
}

// The learner opens a page. A unit goes to the end of the list, also when it
// was opened before: the one in daily use must be the last to be dropped. The
// cache cannot tell us that, since fill() stores units nobody has opened again.
// One at a time, because each writes what the one before it has written.
let noting = Promise.resolve();

function noteOpened(url) {
  noting = noting
    .then(async () => {
      const { pathname } = new URL(url);
      if (!WHEN_OPENED.includes(pathname)) return;
      const cache = await caches.open(CACHE);
      const others = (await openedIn(cache)).filter((path) => path !== pathname);
      await keepOpened(cache, [...others, pathname]);
    })
    .catch(() => {});
  return noting;
}

// Messages from Offline.tsx.
self.addEventListener("message", (event) => {
  const message = event.data || {};
  if (message.type === "SKIP_WAITING") event.waitUntil(takeOver(message.ifAlone));
  if (message.type === "WARM") {
    event.waitUntil(noteOpened(message.page));
    event.waitUntil(warm(message.page, message.urls).then(fill));
  }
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
// Later the same message, with no list, names a page the learner went to by a link.
// The list also has the pages behind the links on screen, which Next's router
// asked about. Those are stored like any page the worker fetches by itself:
// with their files or not at all.
async function warm(page, urls) {
  const shelf = await openShelf();
  const wanted = [[page, "navigate"]].concat((Array.isArray(urls) ? urls : []).map((url) => [url, "cors"]));
  await Promise.all(
    wanted.map(async ([url, mode]) => {
      if (typeof url !== "string") return;
      try {
        await keep(shelf, url, mode, "default");
      } catch {
        // Offline already, or the disk is full: there is nothing to add.
      }
    }),
  );
}

// Stores the rest of the site: the units the learner opened, then
// whatever is in LATER, each only if it is not in the cache yet. A few
// requests at a time, so a page that is loading is not held up. Pages are
// fetched past the browser's own cache, like the home page at install.
// It gives up on LATER at the first request that fails outright, since that
// means the connection has gone, and on either list after a few answers that
// cannot be stored, since then the host is serving something other than this
// build. One unit that fails stops nothing: the others and LATER still get
// their turn. What is left is fetched at a later page load. (The browser may
// also stop the worker before a long list is done. The same holds then:
// nothing stored is lost, and the next run fetches the rest.)
const AT_A_TIME = 4;
const GIVE_UP_AFTER = 5;
let filling = null;

function fill() {
  if (!filling && LATER.length) {
    filling = fetchTheRest()
      .catch(() => {})
      .then(() => {
        filling = null;
      });
  }
  return filling || Promise.resolve();
}

async function fetchTheRest() {
  const shelf = await openShelf();
  const units = await openedIn(shelf.cache);
  await fetchAll(shelf, units.reverse(), GIVE_UP_AFTER);
  await fetchAll(shelf, LATER, 1);
}

// `failures`: it gives up when this many requests have failed outright.
async function fetchAll(shelf, paths, failures) {
  const queue = paths.map((path) => new URL(path, ORIGIN).href).filter((url) => !shelf.held.has(url));
  let refused = 0;
  let failed = 0;
  let going = true;
  const fetchInTurn = async () => {
    while (going && queue.length) {
      const url = queue.shift();
      const hashed = strategyFor({ method: "GET", url, origin: ORIGIN, mode: "cors" }) === "cache-first";
      try {
        const kept = await (hashed ? keep(shelf, url, "cors", "default") : keep(shelf, url, "navigate", "reload"));
        if (!kept && ++refused >= GIVE_UP_AFTER) going = false;
      } catch {
        if (++failed >= failures) going = false;
      }
    }
  };
  await Promise.all(Array.from({ length: AT_A_TIME }, fetchInTurn));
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
  if (event.request.mode === "navigate") event.waitUntil(noteOpened(key));
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(event.request);
    const stored = store(event, cache, key, response, false);
    // A page has come from the network, so there is a connection: the moment
    // to fetch whatever the cache still lacks. This page it has by then.
    if (event.request.mode === "navigate") event.waitUntil(stored.then(fill));
    return response;
  } catch (offline) {
    const stored = await cache.match(key, BY_URL);
    if (stored) return stored;
    // A page that is not stored. Say so, as long as the home page the note
    // links to is here. Not the home page's HTML in its place: Next would
    // show the typing test under this page's address and remember that
    // pairing. And not a redirect to it: the learner would get the typing
    // test with no word about the page they asked for.
    if (event.request.mode === "navigate" && key !== HOME && (await cache.match(HOME, BY_URL))) {
      return notSaved();
    }
    // Page data never fetched before: fail, and Next does a full page load.
    throw offline;
  }
}

// The note for a page that is not stored. It is whole in itself: no script,
// style or font to fetch, and nothing of Next's. The address stays the one
// the learner asked for, so a reload with a connection brings the real page.
const NOT_SAVED = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Not saved &middot; Typid</title>
<style>
:root { color-scheme: light dark; }
body { max-width: 32rem; margin: 0 auto; padding: 20vh 1.5rem 0; font: 1.125rem/1.6 system-ui, sans-serif; }
h1 { font-size: 1.5rem; }
</style>
</head>
<body>
<main>
<h1>You are offline</h1>
<p>This page is not saved on this device. Connect to the internet and open it once.</p>
<p><a href="/">Go to the typing test</a></p>
</main>
</body>
</html>
`;

function notSaved() {
  return new Response(NOT_SAVED, {
    status: 503,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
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
