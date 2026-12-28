import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { assetsIn, stampWorker } from "../../../scripts/stamp-sw.mjs";
import {
  CACHE_PREFIX,
  MESSAGE,
  cacheKeyFor,
  strategyFor,
  warmUrls,
  whenControlChanges,
  whenWaiting,
  type Strategy,
} from "./offlineRules";

const ORIGIN = "https://typid.test";
const HOME = `${ORIGIN}/`;

/** The worker exactly as it is shipped, before the build stamps it. */
const WORKER_SOURCE = readFileSync(fileURLToPath(new URL("../../../public/sw.js", import.meta.url)), "utf8");
const PRIVACY_SOURCE = readFileSync(fileURLToPath(new URL("../guides/PrivacyPage.tsx", import.meta.url)), "utf8");

// ---------------------------------------------------------------------------
// One table of requests. It is run against offlineRules.ts and against the copy of
// the same rules inside public/sw.js, so the two cannot drift apart unnoticed.
// ---------------------------------------------------------------------------

interface Route {
  name: string;
  method?: string;
  url: string;
  mode?: string;
  strategy: Strategy;
  /** The cache key, when the request is one the worker stores. */
  key?: string;
}

const ROUTES: Route[] = [
  // Page loads: newest when online, last seen when offline.
  { name: "a page load", url: `${ORIGIN}/learn/`, mode: "navigate", strategy: "network-first", key: `${ORIGIN}/learn/` },
  {
    name: "a page load with a query and a hash (same file, so the same key)",
    url: `${ORIGIN}/test/?mode=words#top`,
    mode: "navigate",
    strategy: "network-first",
    key: `${ORIGIN}/test/`,
  },
  {
    name: "a hashed file opened as a page (a page load wins)",
    url: `${ORIGIN}/_next/static/chunks/4f2a.js`,
    mode: "navigate",
    strategy: "network-first",
    key: `${ORIGIN}/_next/static/chunks/4f2a.js`,
  },
  // Hashed build files never change.
  {
    name: "a hashed script",
    url: `${ORIGIN}/_next/static/chunks/4f2a.js`,
    mode: "no-cors",
    strategy: "cache-first",
    key: `${ORIGIN}/_next/static/chunks/4f2a.js`,
  },
  {
    name: "a hashed font",
    url: `${ORIGIN}/_next/static/media/lexend-s.p.woff2`,
    strategy: "cache-first",
    key: `${ORIGIN}/_next/static/media/lexend-s.p.woff2`,
  },
  // The data Next fetches to change page without a full load: a page in all but name.
  {
    name: "page data for a move between pages",
    url: `${ORIGIN}/learn/index.txt?_rsc=1a2b3`,
    strategy: "network-first",
    key: `${ORIGIN}/learn/index.txt`,
  },
  {
    name: "page data that carries its own query (kept in the key)",
    url: `${ORIGIN}/test/index.txt?mode=words&_rsc=9z`,
    strategy: "network-first",
    key: `${ORIGIN}/test/index.txt?mode=words`,
  },
  {
    name: "page data fetched ahead of a click, with a bare _rsc",
    url: `${ORIGIN}/learn/__next._tree.txt?_rsc`,
    strategy: "network-first",
    key: `${ORIGIN}/learn/__next._tree.txt`,
  },
  // The learner's synced progress: an old copy from the cache would be taken for the latest one.
  { name: "the sync service", url: `${ORIGIN}/api/sync`, strategy: "bypass" },
  { name: "anything else the server works out", url: `${ORIGIN}/api/other?x=1`, strategy: "bypass" },
  { name: "a page about an api, which is a file like any other", url: `${ORIGIN}/api-guide.json`, strategy: "stale-while-revalidate", key: `${ORIGIN}/api-guide.json` },
  // Everything else of ours: answer from the cache, refresh behind the scenes.
  {
    name: "a book",
    url: `${ORIGIN}/books/alice-in-wonderland.json`,
    strategy: "stale-while-revalidate",
    key: `${ORIGIN}/books/alice-in-wonderland.json`,
  },
  {
    name: "the manifest",
    url: `${ORIGIN}/manifest.webmanifest`,
    strategy: "stale-while-revalidate",
    key: `${ORIGIN}/manifest.webmanifest`,
  },
  {
    name: "an icon with a version query (kept in the key)",
    url: `${ORIGIN}/icon.png?v=2#x`,
    strategy: "stale-while-revalidate",
    key: `${ORIGIN}/icon.png?v=2`,
  },
  // Never touched.
  { name: "a form post", method: "POST", url: `${ORIGIN}/learn/`, mode: "navigate", strategy: "bypass" },
  { name: "a HEAD request", method: "HEAD", url: `${ORIGIN}/_next/static/chunks/4f2a.js`, strategy: "bypass" },
  { name: "a file on another site", url: "https://fonts.example/lexend.woff2", strategy: "bypass" },
  {
    name: "another site that copies our paths",
    url: "https://cdn.example/_next/static/chunks/4f2a.js",
    strategy: "bypass",
  },
  { name: "a page on another site", url: "https://example.com/", mode: "navigate", strategy: "bypass" },
  { name: "our host on another port", url: "https://typid.test:8443/learn/", mode: "navigate", strategy: "bypass" },
  { name: "our host over plain http", url: "http://typid.test/learn/", mode: "navigate", strategy: "bypass" },
  { name: "a browser extension", url: "chrome-extension://abcdef/content.js", strategy: "bypass" },
  { name: "a blob made by the page", url: `blob:${ORIGIN}/0b1c-2d3e`, strategy: "bypass" },
  { name: "something that is not a URL", url: "not a url", strategy: "bypass" },
];

function ask(route: Route) {
  return { method: route.method ?? "GET", url: route.url, origin: ORIGIN, mode: route.mode ?? "cors" };
}

describe("strategyFor", () => {
  it.each(ROUTES)("$name -> $strategy", (route) => {
    expect(strategyFor(ask(route))).toBe(route.strategy);
  });

  it("uses every strategy at least once in the table above", () => {
    expect(new Set(ROUTES.map((r) => r.strategy))).toEqual(
      new Set<Strategy>(["network-first", "cache-first", "stale-while-revalidate", "bypass"]),
    );
  });
});

describe("cacheKeyFor", () => {
  it.each(ROUTES.filter((r) => r.key))("$name is stored as $key", (route) => {
    expect(cacheKeyFor(route.url, route.mode ?? "cors")).toBe(route.key);
  });
});

// ---------------------------------------------------------------------------
// The page's side of an update.
// ---------------------------------------------------------------------------

describe("whenWaiting", () => {
  it("holds everything while offline: taking over would drop the cached pages", () => {
    expect(whenWaiting({ atLoad: true, typing: false, online: false })).toBe("hold");
    expect(whenWaiting({ atLoad: false, typing: false, online: false })).toBe("hold");
  });

  it("applies at once when the page has only just loaded and nobody is typing", () => {
    expect(whenWaiting({ atLoad: true, typing: false, online: true })).toBe("apply");
  });

  it("only offers when the learner is already typing at load", () => {
    expect(whenWaiting({ atLoad: true, typing: true, online: true })).toBe("offer");
  });

  it("only offers when the new version turns up while the page is in use", () => {
    expect(whenWaiting({ atLoad: false, typing: false, online: true })).toBe("offer");
    expect(whenWaiting({ atLoad: false, typing: true, online: true })).toBe("offer");
  });
});

describe("whenControlChanges", () => {
  it("fills the cache after the very first install", () => {
    expect(whenControlChanges({ wasControlled: false, firstInstall: true, asked: false, typing: false })).toBe("warm");
  });

  it("does nothing for a page that had no worker for another reason, such as a forced reload", () => {
    expect(whenControlChanges({ wasControlled: false, firstInstall: false, asked: false, typing: false })).toBe("nothing");
  });

  it("reloads when this page asked for the new version", () => {
    expect(whenControlChanges({ wasControlled: true, firstInstall: false, asked: true, typing: false })).toBe("reload");
  });

  it("never reloads under someone who has started typing, even if this page asked", () => {
    expect(whenControlChanges({ wasControlled: true, firstInstall: false, asked: true, typing: true })).toBe("offer");
  });

  it("only offers when another tab brought the new version in", () => {
    expect(whenControlChanges({ wasControlled: true, firstInstall: false, asked: false, typing: false })).toBe("offer");
  });
});

describe("warmUrls", () => {
  it("keeps our own files, once each, without fragments", () => {
    expect(
      warmUrls(
        [
          `${ORIGIN}/_next/static/chunks/a.js`,
          `${ORIGIN}/_next/static/chunks/a.js`,
          `${ORIGIN}/_next/static/chunks/a.js#map`,
          `${ORIGIN}/learn/index.txt?_rsc=1`,
          `${ORIGIN}/books/emma.json`,
        ],
        ORIGIN,
      ),
    ).toEqual([`${ORIGIN}/_next/static/chunks/a.js`, `${ORIGIN}/learn/index.txt?_rsc=1`, `${ORIGIN}/books/emma.json`]);
  });

  it("drops anything the worker would not handle", () => {
    expect(warmUrls(["https://example.com/x.js", `blob:${ORIGIN}/1`, "nonsense", "data:text/plain,hi"], ORIGIN)).toEqual([]);
  });

  it("stops at the limit", () => {
    const many = Array.from({ length: 30 }, (_, i) => `${ORIGIN}/_next/static/chunks/${i}.js`);
    expect(warmUrls(many, ORIGIN, 10)).toEqual(many.slice(0, 10));
  });
});

// ---------------------------------------------------------------------------
// The build step.
// ---------------------------------------------------------------------------

describe("assetsIn", () => {
  const html = [
    '<link rel="stylesheet" href="/_next/static/chunks/0a1b.css" data-precedence="next"/>',
    '<link rel="preload" href="/_next/static/media/lexend-s.p.woff2" as="font" crossorigin=""/>',
    '<link rel="preload" as="image" href="/_next/static/media/hero.png"/>',
    '<script src="/_next/static/chunks/polyfills.js" noModule=""></script>',
    '<script src="/_next/static/chunks/main.js?dpl=7" async=""></script>',
    '<script src="/_next/static/chunks/main.js" async=""></script>',
    '<script>self.__next_f.push([1,"3:I[914,[\\"/_next/static/chunks/page.js\\",\\"/_next/static/chunks/main.js\\"],\\"default\\"]"])</script>',
    '<a href="/learn/">Learn</a><img src="/icon.png"/>',
  ].join("");

  it("lists the scripts, styles and fonts a page refers to, in order, once each", () => {
    expect(assetsIn(html)).toEqual([
      "/_next/static/chunks/0a1b.css",
      "/_next/static/media/lexend-s.p.woff2",
      "/_next/static/chunks/main.js",
      "/_next/static/chunks/page.js",
    ]);
  });

  it("leaves out the polyfills for old browsers, which cannot run a service worker anyway", () => {
    expect(assetsIn(html)).not.toContain("/_next/static/chunks/polyfills.js");
  });

  it("finds nothing in a page without build files", () => {
    expect(assetsIn("<p>Hello</p>")).toEqual([]);
  });
});

describe("stampWorker", () => {
  it("writes the build stamp and the precache list into the shipped worker", () => {
    const stamped = stampWorker(WORKER_SOURCE, "abc123", ["/", "/_next/static/chunks/main.js"]);
    expect(stamped).toContain('const BUILD = "abc123";');
    expect(stamped).toContain('const PRECACHE = ["/","/_next/static/chunks/main.js"];');
    expect(stamped).not.toContain('const BUILD = "dev";');
    // Nothing else moves.
    expect(stamped.length - WORKER_SOURCE.length).toBe(
      'const BUILD = "abc123";const PRECACHE = ["/","/_next/static/chunks/main.js"];'.length -
        'const BUILD = "dev";const PRECACHE = ["/"];'.length,
    );
  });

  it("can stamp an already stamped worker again", () => {
    const twice = stampWorker(stampWorker(WORKER_SOURCE, "one", ["/"]), "two", ["/", "/a.js"]);
    expect(twice).toBe(stampWorker(WORKER_SOURCE, "two", ["/", "/a.js"]));
  });

  it("refuses a worker that has lost its placeholders", () => {
    expect(() => stampWorker("self.addEventListener('fetch', () => {});", "abc", ["/"])).toThrow(/BUILD/);
    expect(() => stampWorker('const BUILD = "dev";', "abc", ["/"])).toThrow(/PRECACHE/);
  });

  it("refuses a stamp that could break out of the string", () => {
    expect(() => stampWorker(WORKER_SOURCE, 'a"; evil(); "', ["/"])).toThrow(/stamp/);
  });
});

// ---------------------------------------------------------------------------
// public/sw.js itself, run here with a pretend browser around it: a network
// that can be switched off, and cache storage made of Maps.
// ---------------------------------------------------------------------------

interface Fetched {
  url: string;
  cache?: string;
}

type Stores = Map<string, Map<string, Response>>;

interface WorkerOptions {
  build?: string;
  precache?: string[];
  later?: string[];
  whenOpened?: string[];
  tabs?: number;
  /** The cache storage of the worker before this one, for an update. */
  stores?: Stores;
}

function startWorker(options: WorkerOptions = {}) {
  const build = options.build ?? "b1";
  const source = stampWorker(WORKER_SOURCE, build, options.precache ?? ["/"], options.later ?? [], options.whenOpened ?? []);

  /** What the host answers, by path: like a static host, it ignores the query. Anything else is a 404. */
  const site = new Map<string, () => Response | Promise<Response>>();
  const fetched: Fetched[] = [];
  const state = { online: true };

  const fetchFake = async (input: string | { url: string; cache?: string }): Promise<Response> => {
    const url = new URL(typeof input === "string" ? input : input.url, ORIGIN);
    fetched.push({ url: url.href, cache: typeof input === "string" ? undefined : input.cache });
    if (!state.online) throw new TypeError("Failed to fetch");
    const answer = site.get(url.origin + url.pathname);
    return answer ? answer() : new Response("Not found", { status: 404, headers: { "content-type": "text/html" } });
  };

  class RequestFake {
    url: string;
    method = "GET";
    mode = "cors";
    cache?: string;
    constructor(url: string, init?: { cache?: string }) {
      this.url = new URL(url, ORIGIN).href;
      this.cache = init?.cache;
    }
  }

  const stores: Stores = options.stores ?? new Map();
  const cachesFake = {
    async open(name: string) {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name)!;
      return {
        async match(key: string) {
          return store.get(String(key))?.clone();
        },
        // Like the real one: it takes a moment, and a new copy goes to the end of the list.
        async put(key: string, response: Response) {
          await new Promise((done) => setImmediate(done));
          store.delete(String(key));
          store.set(String(key), response);
        },
        async keys() {
          return [...store.keys()].map((url) => ({ url }));
        },
        // Like the real one: all or nothing.
        async addAll(requests: RequestFake[]) {
          const answers = await Promise.all(requests.map((r) => fetchFake(r)));
          if (answers.some((a) => !a.ok)) throw new TypeError("Request failed");
          requests.forEach((r, i) => store.set(r.url, answers[i]));
        },
      };
    },
    async keys() {
      return [...stores.keys()];
    },
    async delete(name: string) {
      return stores.delete(name);
    },
  };

  const listeners = new Map<string, (event: unknown) => void>();
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(type, listener),
    skipWaiting: vi.fn(async () => {}),
    clients: {
      claim: vi.fn(async () => {}),
      matchAll: vi.fn(async () => Array.from({ length: options.tabs ?? 1 }, () => ({}))),
    },
  };

  const rules = new Function("self", "caches", "fetch", "Request", `${source}\nreturn { strategyFor, cacheKeyFor, filesIn };`)(
    self,
    cachesFake,
    fetchFake,
    RequestFake,
  ) as { strategyFor: typeof strategyFor; cacheKeyFor: typeof cacheKeyFor; filesIn: typeof assetsIn };

  /** Sends the worker an event and waits for everything it started. */
  async function dispatch(type: string, init: Record<string, unknown> = {}) {
    const waits: Promise<unknown>[] = [];
    let answer: Promise<Response> | undefined;
    listeners.get(type)!({
      ...init,
      waitUntil: (work: Promise<unknown>) => waits.push(work),
      respondWith: (response: Promise<Response>) => {
        answer = Promise.resolve(response);
      },
    });
    const outcome = answer ? await answer.then((r) => ({ response: r }), (e: unknown) => ({ error: e })) : {};
    let failed: unknown;
    while (waits.length) await waits.shift()!.catch((e: unknown) => (failed = e));
    return { handled: answer !== undefined, failed, ...outcome } as {
      handled: boolean;
      failed?: unknown;
      response?: Response;
      error?: unknown;
    };
  }

  const page = (path: string, body = `page ${path}`) =>
    site.set(`${ORIGIN}${path}`, () => new Response(body, { headers: { "content-type": "text/html; charset=utf-8" } }));
  const file = (path: string, body: string, type = "text/javascript") =>
    site.set(`${ORIGIN}${path}`, () => new Response(body, { headers: { "content-type": type } }));

  return {
    self,
    rules,
    site,
    state,
    stores,
    fetched,
    page,
    file,
    cacheName: `${CACHE_PREFIX}${build}`,
    cached: (name = `${CACHE_PREFIX}${build}`) => [...(stores.get(name)?.keys() ?? [])],
    cacheNames: () => [...stores.keys()],
    seedCache: (name: string, key: string, body: string) => {
      if (!stores.has(name)) stores.set(name, new Map());
      stores.get(name)!.set(key, new Response(body));
    },
    install: () => dispatch("install"),
    activate: () => dispatch("activate"),
    message: (data: unknown) => dispatch("message", { data }),
    get: (path: string, init: { mode?: string; method?: string } = {}) =>
      dispatch("fetch", {
        request: { url: new URL(path, ORIGIN).href, method: init.method ?? "GET", mode: init.mode ?? "cors" },
      }),
    visit: (path: string) =>
      dispatch("fetch", { request: { url: new URL(path, ORIGIN).href, method: "GET", mode: "navigate" } }),
  };
}

describe("public/sw.js", () => {
  describe("routing rules (its own copy)", () => {
    const { rules } = startWorker();

    it.each(ROUTES)("$name -> $strategy", (route) => {
      expect(rules.strategyFor(ask(route))).toBe(route.strategy);
    });

    it.each(ROUTES.filter((r) => r.key))("$name is stored as $key", (route) => {
      expect(rules.cacheKeyFor(route.url, route.mode ?? "cors")).toBe(route.key);
    });

    it("finds the same files in a page as the build step does", () => {
      const html = [
        '<link rel="stylesheet" href="/_next/static/chunks/0a1b.css" data-precedence="next"/>',
        '<link rel="preload" href="/_next/static/media/lexend-s.p.woff2" as="font" crossorigin=""/>',
        '<link rel="preload" as="image" href="/_next/static/media/hero.png"/>',
        '<script src="/_next/static/chunks/polyfills.js" noModule=""></script>',
        '<script src="/_next/static/chunks/main.js?dpl=7" async=""></script>',
        '<script>self.__next_f.push([1,"3:I[914,[\\"/_next/static/chunks/page.js\\",\\"/_next/static/chunks/main.js\\"],\\"default\\"]"])</script>',
        '<a href="/learn/">Learn</a><img src="/icon.png"/>',
      ].join("");
      expect(assetsIn(html)).toHaveLength(4);
      expect(rules.filesIn(html)).toEqual(assetsIn(html));
      expect(rules.filesIn("<p>Hello</p>")).toEqual([]);
    });
  });

  describe("install", () => {
    it("stores the precache list in a cache named after the build, and waits", async () => {
      const w = startWorker({ build: "b7", precache: ["/", "/index.txt", "/_next/static/chunks/main.js"] });
      w.page("/");
      w.file("/index.txt", "flight", "text/plain");
      w.file("/_next/static/chunks/main.js", "main");

      expect((await w.install()).failed).toBeUndefined();

      expect(w.cacheNames()).toEqual([`${CACHE_PREFIX}b7`]);
      expect(w.cached()).toEqual([HOME, `${ORIGIN}/index.txt`, `${ORIGIN}/_next/static/chunks/main.js`]);
      // The page must be the newest one, not a copy from the browser's own cache.
      expect(w.fetched).toEqual([
        { url: HOME, cache: "reload" },
        { url: `${ORIGIN}/index.txt`, cache: "reload" },
        { url: `${ORIGIN}/_next/static/chunks/main.js`, cache: "default" },
      ]);
      // Taking over is never automatic.
      expect(w.self.skipWaiting).not.toHaveBeenCalled();
    });

    it("fails as a whole when a listed file is missing, so a half shell is never installed", async () => {
      const w = startWorker({ precache: ["/", "/_next/static/chunks/gone.js"] });
      w.page("/");
      expect((await w.install()).failed).toBeInstanceOf(TypeError);
      expect(w.cached()).toEqual([]);
    });
  });

  describe("activate", () => {
    it("deletes the caches of older builds, leaves other caches alone, and takes the open pages", async () => {
      const w = startWorker({ build: "b2" });
      w.seedCache(`${CACHE_PREFIX}b1`, HOME, "old home");
      w.seedCache(`${CACHE_PREFIX}b2`, HOME, "new home");
      w.seedCache("someone-elses", "x", "y");

      await w.activate();

      expect(w.cacheNames().sort()).toEqual(["someone-elses", `${CACHE_PREFIX}b2`]);
      expect(w.self.clients.claim).toHaveBeenCalledTimes(1);
    });
  });

  describe("page loads (network-first)", () => {
    it("serves the newest page when online and remembers it", async () => {
      const w = startWorker();
      w.page("/learn/", "learn v1");
      const first = await w.visit("/learn/?from=home");
      expect(await first.response!.text()).toBe("learn v1");
      expect(w.cached()).toEqual([`${ORIGIN}/learn/`]);

      // A new deployment: the very next load shows it, with no reload in between.
      w.page("/learn/", "learn v2");
      expect(await (await w.visit("/learn/")).response!.text()).toBe("learn v2");
    });

    it("serves the last seen copy when offline", async () => {
      const w = startWorker();
      w.page("/learn/", "learn v1");
      await w.visit("/learn/");
      w.state.online = false;
      expect(await (await w.visit("/learn/?again#x")).response!.text()).toBe("learn v1");
    });

    it("tells an offline learner that a page is not saved yet, instead of showing another page in its place", async () => {
      const w = startWorker();
      w.page("/");
      await w.install();
      w.state.online = false;

      const { response } = await w.visit("/guide/never-opened/");
      // No redirect: the address stays the one that was asked for.
      expect(response!.status).toBe(503);
      expect(response!.headers.get("location")).toBeNull();
      expect(response!.headers.get("content-type")).toContain("text/html");
      const note = await response!.text();
      // Not "yet": a unit of the Vim course may have been here once, and gone with an update.
      expect(note).toContain("This page is not saved on this device.");
      expect(note).toContain("Connect to the internet and open it once.");
      // The way on is the home page, which is stored. Nothing in the note needs the network.
      expect(note).toContain('<a href="/">');
      expect(note).not.toMatch(/<script|<link|src=/);
      expect(w.cached()).toEqual([HOME]);
      expect(await (await w.visit("/")).response!.text()).toBe("page /");
    });

    it("fails plainly, without a redirect loop, when even the home page is missing", async () => {
      const w = startWorker();
      w.state.online = false;
      expect((await w.visit("/guide/")).error).toBeInstanceOf(TypeError);
      expect((await w.visit("/")).error).toBeInstanceOf(TypeError);
    });

    it("shows a missing page as missing, and does not remember it", async () => {
      const w = startWorker();
      w.page("/learn/");
      await w.visit("/learn/");
      w.site.delete(`${ORIGIN}/learn/`);
      expect((await w.visit("/learn/")).response!.status).toBe(404);
      expect((await w.visit("/nope/")).response!.status).toBe(404);
      expect(w.cached()).toEqual([`${ORIGIN}/learn/`]);
    });
  });

  describe("page data (network-first)", () => {
    it("is fetched fresh, and found again offline whatever its _rsc value", async () => {
      const w = startWorker();
      w.file("/learn/index.txt", "flight v1", "text/plain");
      expect(await (await w.get("/learn/index.txt?_rsc=aaa")).response!.text()).toBe("flight v1");
      expect(w.cached()).toEqual([`${ORIGIN}/learn/index.txt`]);

      w.state.online = false;
      expect(await (await w.get("/learn/index.txt?_rsc=bbb")).response!.text()).toBe("flight v1");
    });

    it("fails when offline and unseen, so Next falls back to a full page load", async () => {
      const w = startWorker();
      w.page("/");
      await w.install();
      w.state.online = false;
      const outcome = await w.get("/learn/index.txt?_rsc=aaa");
      expect(outcome.error).toBeInstanceOf(TypeError);
      expect(outcome.response).toBeUndefined();
    });
  });

  describe("hashed build files (cache-first)", () => {
    it("fetches a file once and never again", async () => {
      const w = startWorker();
      w.file("/_next/static/chunks/a.js", "a");
      expect(await (await w.get("/_next/static/chunks/a.js", { mode: "no-cors" })).response!.text()).toBe("a");
      w.state.online = false;
      expect(await (await w.get("/_next/static/chunks/a.js", { mode: "no-cors" })).response!.text()).toBe("a");
      expect(w.fetched).toHaveLength(1);
    });

    it("never keeps an error, or a page of HTML answering for a script", async () => {
      const w = startWorker();
      await w.get("/_next/static/chunks/gone.js");
      w.page("/_next/static/chunks/fallback.js", "<html>Not here</html>");
      await w.get("/_next/static/chunks/fallback.js");
      expect(w.cached()).toEqual([]);
    });
  });

  describe("other files of ours (stale-while-revalidate)", () => {
    it("answers from the cache and refreshes the copy for next time", async () => {
      const w = startWorker();
      w.file("/books/emma.json", "v1", "application/json");
      expect(await (await w.get("/books/emma.json")).response!.text()).toBe("v1");

      w.file("/books/emma.json", "v2", "application/json");
      expect(await (await w.get("/books/emma.json")).response!.text()).toBe("v1");
      expect(await (await w.get("/books/emma.json")).response!.text()).toBe("v2");
    });

    it("keeps answering from the cache when the refresh fails", async () => {
      const w = startWorker();
      w.file("/books/emma.json", "v1", "application/json");
      await w.get("/books/emma.json");
      w.state.online = false;
      const outcome = await w.get("/books/emma.json");
      expect(await outcome.response!.text()).toBe("v1");
      expect(outcome.failed).toBeUndefined();
    });

    it("fails when offline with nothing cached", async () => {
      const w = startWorker();
      w.state.online = false;
      expect((await w.get("/books/emma.json")).error).toBeInstanceOf(TypeError);
    });
  });

  describe("the rest of the site, stored in the background", () => {
    const LATER = [
      "/_next/static/chunks/learn.js",
      "/_next/static/chunks/words.js",
      "/learn/",
      "/learn/keyboard-tour/",
    ];

    function siteWithLessons(build = "b1") {
      const w = startWorker({ build, precache: ["/", "/_next/static/chunks/main.js"], later: LATER });
      w.page("/", '<script src="/_next/static/chunks/main.js" async=""></script>home');
      w.page("/learn/", '<script src="/_next/static/chunks/main.js" async=""></script><script src="/_next/static/chunks/learn.js" async=""></script>learn');
      w.page("/learn/keyboard-tour/", '<script src="/_next/static/chunks/learn.js" async=""></script>unit 1');
      w.file("/_next/static/chunks/main.js", "main");
      w.file("/_next/static/chunks/learn.js", "learn");
      w.file("/_next/static/chunks/words.js", "words");
      return w;
    }

    /** The install list and the list for later together: the whole site. */
    const EVERYTHING = [HOME, `${ORIGIN}/_next/static/chunks/main.js`, ...LATER.map((path) => ORIGIN + path)].sort();

    it("is not fetched at install: that stays small, and all or nothing", async () => {
      const w = siteWithLessons();
      await w.install();
      expect(w.cached().sort()).toEqual([HOME, `${ORIGIN}/_next/static/chunks/main.js`].sort());
    });

    it("is fetched after the first visit, so pages never opened work offline", async () => {
      const w = siteWithLessons();
      await w.install();
      await w.activate();
      await w.message({ type: MESSAGE.warm, page: HOME, urls: [`${ORIGIN}/_next/static/chunks/main.js`] });

      expect(w.cached().sort()).toEqual(EVERYTHING);
      // Pages come past the browser's own cache, hashed files may come from it.
      expect(w.fetched.find((f) => f.url === `${ORIGIN}/learn/`)).toEqual({ url: `${ORIGIN}/learn/`, cache: "reload" });
      expect(w.fetched.find((f) => f.url.endsWith("learn.js"))!.cache).not.toBe("reload");

      w.state.online = false;
      const unit = await w.visit("/learn/keyboard-tour/");
      expect(unit.response!.status).toBe(200);
      expect(await unit.response!.text()).toContain("unit 1");
      expect(await (await w.get("/_next/static/chunks/learn.js", { mode: "no-cors" })).response!.text()).toBe("learn");
    });

    it("is fetched after a page load too: the way in for a worker that has just replaced an older one", async () => {
      const w = siteWithLessons("b2");
      await w.install();
      await w.activate();
      const home = await w.visit("/");
      expect(await home.response!.text()).toContain("home");
      expect(w.cached().sort()).toEqual(EVERYTHING);
    });

    it("fetches each file once, and nothing again once it holds everything", async () => {
      const w = siteWithLessons();
      await w.install();
      await w.visit("/");
      const urls = w.fetched.map((f) => f.url);
      expect(urls.filter((url) => url.endsWith("learn.js"))).toHaveLength(1);
      const before = w.fetched.length;
      await w.visit("/");
      // Only the page load itself.
      expect(w.fetched.slice(before)).toEqual([{ url: HOME, cache: undefined }]);
    });

    it("stops when the connection goes, and carries on at the next page load", async () => {
      const w = siteWithLessons();
      await w.install();
      // The connection drops as the first lesson page is asked for.
      const learn = w.site.get(`${ORIGIN}/learn/`)!;
      w.site.set(`${ORIGIN}/learn/`, () => {
        w.state.online = false;
        throw new TypeError("Failed to fetch");
      });
      const first = await w.visit("/");
      expect(first.failed).toBeUndefined();
      expect(w.cached()).not.toContain(`${ORIGIN}/learn/`);
      expect(w.cached()).not.toContain(`${ORIGIN}/learn/keyboard-tour/`);

      // Offline, the home page still opens, and nothing but the page itself is asked of the network.
      const before = w.fetched.length;
      expect(await (await w.visit("/")).response!.text()).toContain("home");
      expect(w.fetched.slice(before)).toEqual([{ url: HOME, cache: undefined }]);

      w.site.set(`${ORIGIN}/learn/`, learn);
      w.state.online = true;
      await w.visit("/");
      expect(w.cached().sort()).toEqual(EVERYTHING);
    });

    it("never stores a page without the files it names", async () => {
      const w = siteWithLessons();
      await w.install();
      // A newer deployment is on the host: its pages name files this worker's list does not have.
      w.page("/learn/", '<script src="/_next/static/chunks/learn-v2.js" async=""></script>learn v2');
      w.page("/learn/keyboard-tour/", '<script src="/_next/static/chunks/gone.js" async=""></script>unit 1 v2');
      w.file("/_next/static/chunks/learn-v2.js", "learn v2");

      await w.visit("/");

      // /learn/ is stored with the file it asks for; /learn/keyboard-tour/ is not stored at all.
      expect(w.cached()).toContain(`${ORIGIN}/learn/`);
      expect(w.cached()).toContain(`${ORIGIN}/_next/static/chunks/learn-v2.js`);
      expect(w.cached()).not.toContain(`${ORIGIN}/learn/keyboard-tour/`);
      w.state.online = false;
      expect((await w.visit("/learn/keyboard-tour/")).response!.status).toBe(503);
    });

    it("skips a file the host no longer has, and still stores the rest", async () => {
      const w = siteWithLessons();
      await w.install();
      w.site.delete(`${ORIGIN}/_next/static/chunks/words.js`);
      await w.visit("/");
      expect(w.cached().sort()).toEqual(EVERYTHING.filter((url) => !url.endsWith("words.js")));
    });

    it("gives up after a few answers it cannot store: the host is serving something other than this build", async () => {
      const gone = Array.from({ length: 12 }, (_, i) => `/_next/static/chunks/gone-${i}.js`);
      const w = startWorker({ later: [...gone, "/learn/"] });
      w.page("/");
      w.page("/learn/");
      await w.install();
      await w.visit("/");
      const asked = w.fetched.map((f) => f.url);
      // Not the whole list at every page load: a handful, then it waits for the next one.
      expect(asked.filter((url) => url.includes("gone-")).length).toBeLessThan(gone.length);
      expect(asked).not.toContain(`${ORIGIN}/learn/`);
      expect(w.cached()).toEqual([HOME]);
    });

    it("does nothing for a worker without a list (the unstamped one)", async () => {
      const w = startWorker();
      w.page("/");
      await w.install();
      await w.visit("/");
      expect(w.fetched.map((f) => f.url)).toEqual([HOME, HOME]);
    });
  });

  describe("the units of the Vim course, across an update", () => {
    const UNITS = Array.from({ length: 40 }, (_, i) => `/vim/vim-unit-${i + 1}/`);
    const url = (path: string) => ORIGIN + path;
    const unitsIn = (w: ReturnType<typeof startWorker>) => w.cached().filter((key) => UNITS.includes(key.slice(ORIGIN.length)));

    /** The site as one build has it. Every page names a file that only that build has. */
    function deploy(build: string, stores?: Stores, units = UNITS) {
      const w = startWorker({ build, stores, later: ["/learn/"], whenOpened: units });
      for (const path of ["/", "/learn/", ...units]) w.page(path, `<script src="/_next/static/chunks/${build}.js" async=""></script>${path} of ${build}`);
      w.file(`/_next/static/chunks/${build}.js`, build);
      return w;
    }

    /** The learner takes the update: the new worker installs and takes over. Its page load comes after this. */
    async function update(build: string, before: ReturnType<typeof startWorker>, units = UNITS) {
      const w = deploy(build, before.stores, units);
      await w.install();
      await w.activate();
      return w;
    }

    it("fetches the opened ones again, from the new build, and leaves the others alone", async () => {
      const old = deploy("b1");
      await old.install();
      await old.visit("/");
      await old.visit("/vim/vim-unit-3/");
      await old.message({ type: MESSAGE.warm, page: url("/vim/vim-unit-5/#step-2"), urls: [] });

      const w = await update("b2", old);
      // Nothing of the old build is taken over: its pages name files that are gone.
      expect(w.cacheNames()).toEqual([`${CACHE_PREFIX}b2`]);
      expect(unitsIn(w)).toEqual([]);
      await w.visit("/");

      expect(unitsIn(w).sort()).toEqual([url("/vim/vim-unit-3/"), url("/vim/vim-unit-5/")]);
      expect(w.cached()).toContain(url("/learn/"));
      expect(w.fetched.find((f) => f.url === url("/vim/vim-unit-3/"))!.cache).toBe("reload");
      w.state.online = false;
      const unit = await w.visit("/vim/vim-unit-3/");
      expect(unit.response!.status).toBe(200);
      expect(await unit.response!.text()).toContain("/vim/vim-unit-3/ of b2");
      expect((await w.visit("/vim/vim-unit-4/")).response!.status).toBe(503);
    });

    it("has nothing to fetch after the version that had no Vim course", async () => {
      const old = startWorker({ build: "b0", later: ["/learn/"] });
      old.page("/");
      old.page("/learn/");
      await old.install();
      await old.visit("/");

      const w = await update("b1", old);
      await w.visit("/");
      expect(w.cached().sort()).toEqual([HOME, url("/learn/"), url("/_next/static/chunks/b1.js")].sort());
    });

    it("goes on with the others when one cannot be fetched, and tries that one again at the next page load", async () => {
      const old = deploy("b1");
      await old.install();
      for (const n of [1, 2, 3]) await old.visit(`/vim/vim-unit-${n}/`);

      const w = await update("b2", old);
      const answers = [
        () => {
          throw new TypeError("Failed to fetch");
        },
        () => new Response("Busy", { status: 503 }),
      ];
      const good = w.site.get(url("/vim/vim-unit-3/"))!;
      for (const answer of answers) {
        w.site.set(url("/vim/vim-unit-3/"), answer);
        expect((await w.visit("/")).failed).toBeUndefined();
        expect(unitsIn(w).sort()).toEqual([url("/vim/vim-unit-1/"), url("/vim/vim-unit-2/")]);
        expect(w.cached()).toContain(url("/learn/"));
      }

      w.site.set(url("/vim/vim-unit-3/"), good);
      await w.visit("/");
      expect(unitsIn(w)).toHaveLength(3);
      // From then on there is nothing to ask for but the page itself.
      const before = w.fetched.length;
      await w.visit("/");
      expect(w.fetched).toHaveLength(before + 1);
    });

    it("fetches all the others when the request for one of them always fails", async () => {
      const old = deploy("b1");
      await old.install();
      // More than are asked for at the same time.
      const opened = UNITS.slice(0, 12);
      for (const path of opened) await old.visit(path);

      const w = await update("b2", old);
      // The newest: the first one to be asked for.
      w.site.set(url(opened[11]), () => {
        throw new TypeError("Failed to fetch");
      });
      await w.visit("/");
      expect(unitsIn(w).sort()).toEqual(opened.slice(0, 11).map(url).sort());
      expect(w.cached()).toContain(url("/learn/"));
    });

    it("stops asking when the connection is gone, and has them all at the next page load", async () => {
      const old = deploy("b1");
      await old.install();
      for (const path of UNITS.slice(0, 20)) await old.visit(path);

      const w = await update("b2", old);
      const answers = new Map(w.site);
      for (const path of [...UNITS, "/learn/"]) {
        w.site.set(url(path), () => {
          throw new TypeError("Failed to fetch");
        });
      }
      await w.visit("/");
      expect(w.fetched.length).toBeLessThan(15);
      expect(unitsIn(w)).toEqual([]);

      for (const [key, answer] of answers) w.site.set(key, answer);
      await w.visit("/");
      expect(unitsIn(w)).toHaveLength(20);
    });

    it("still knows them when another version comes before they were fetched", async () => {
      const old = deploy("b1");
      await old.install();
      await old.visit("/vim/vim-unit-7/");
      // This version takes over with no connection, as it does when the last tab is closed.
      const between = await update("b2", old);
      between.state.online = false;
      await between.visit("/");
      expect(unitsIn(between)).toEqual([]);

      const w = await update("b3", between);
      await w.visit("/");
      expect(unitsIn(w)).toEqual([url("/vim/vim-unit-7/")]);
    });

    it("keeps the 30 newest, and drops the oldest first, update after update", async () => {
      const old = deploy("b1");
      await old.install();
      for (const path of UNITS.slice(0, 35)) await old.visit(path);

      const second = await update("b2", old);
      await second.visit("/");
      expect(unitsIn(second).sort()).toEqual(UNITS.slice(5, 35).map(url).sort());
      // The newest come first, for a connection that does not last.
      expect(unitsIn(second)[0]).toBe(url("/vim/vim-unit-35/"));

      for (const path of UNITS.slice(35, 38)) await second.visit(path);
      const third = await update("b3", second);
      await third.visit("/");
      expect(unitsIn(third).sort()).toEqual(UNITS.slice(8, 38).map(url).sort());
    });

    /** 30 units were opened, an update came, and all of them are here again. */
    async function thirtyAndAnUpdate() {
      const old = deploy("b1");
      await old.install();
      for (const path of UNITS.slice(0, 30)) await old.visit(path);
      const w = await update("b2", old);
      await w.visit("/");
      expect(unitsIn(w)).toHaveLength(30);
      return w;
    }
    const AGAIN: [string, (w: ReturnType<typeof startWorker>, path: string) => Promise<unknown>][] = [
      ["by its address", (w, path) => w.visit(path)],
      ["by a link", (w, path) => w.message({ type: MESSAGE.warm, page: `${url(path)}#step-2`, urls: [] })],
      [
        "without a connection",
        async (w, path) => {
          w.state.online = false;
          expect((await w.visit(path)).response!.status).toBe(200);
          w.state.online = true;
        },
      ],
    ];

    it.each(AGAIN)("counts a unit that is opened again %s as the one opened last", async (_, open) => {
      const second = await thirtyAndAnUpdate();
      // One more than there is room for. The first unit is the one in use, so the second one has to go.
      await second.visit(UNITS[30]);
      await open(second, UNITS[0]);

      const third = await update("b3", second);
      await third.visit("/");
      expect(unitsIn(third).sort()).toEqual([UNITS[0], ...UNITS.slice(2, 31)].map(url).sort());
      expect(unitsIn(third)[0]).toBe(url(UNITS[0]));
    });

    it("counts every one of several that are opened at the same moment", async () => {
      const old = deploy("b1");
      await old.install();
      // A browser that opens its tabs again.
      await Promise.all(UNITS.slice(0, 6).map((path) => old.visit(path)));
      const list = old.stores.get(old.cacheName)!.get(url("/opened-before"))!;
      expect(((await list.clone().json()) as string[]).sort()).toEqual(UNITS.slice(0, 6).sort());
    });

    it("asks for a unit once when it is opened, however long it takes to store it", async () => {
      const w = deploy("b1");
      await w.install();
      const answer = w.site.get(url("/vim/vim-unit-3/"))!;
      // As with a real connection, the list has the unit before its page is here.
      w.site.set(url("/vim/vim-unit-3/"), async () => {
        while (!w.cached().includes(url("/opened-before"))) await new Promise((done) => setImmediate(done));
        return answer();
      });
      await w.visit("/vim/vim-unit-3/");
      expect(w.fetched.filter((f) => f.url === url("/vim/vim-unit-3/"))).toHaveLength(1);
    });

    it("finds the opened ones also in the cache of a worker that kept no list", async () => {
      // The worker from before the course stores the units that the new pages ask it for, until it is replaced.
      const old = startWorker({ build: "b0" });
      for (const n of [2, 9]) old.seedCache(old.cacheName, url(`/vim/vim-unit-${n}/`), "a page");
      const w = await update("b1", old);
      await w.visit("/");
      expect(unitsIn(w).sort()).toEqual([url("/vim/vim-unit-2/"), url("/vim/vim-unit-9/")]);
    });

    it("keeps as many as the privacy page says", () => {
      const most = /^const OPENED_MOST = (\d+);$/m.exec(WORKER_SOURCE)![1];
      expect(PRIVACY_SOURCE.replace(/\s+/g, " ")).toContain(`with up to ${most} of the Vim units you opened`);
    });

    it("does not ask for a unit the new version no longer has", async () => {
      const old = deploy("b1");
      await old.install();
      await old.visit("/vim/vim-unit-1/");
      await old.visit("/vim/vim-unit-2/");
      const w = await update("b2", old, UNITS.slice(1));
      await w.visit("/");
      expect(w.fetched.map((f) => f.url)).not.toContain(url("/vim/vim-unit-1/"));
      expect(unitsIn(w)).toEqual([url("/vim/vim-unit-2/")]);
    });

    it("takes over all the same when the older cache cannot be read", async () => {
      const w = deploy("b2");
      w.stores.set(`${CACHE_PREFIX}b1`, new Map([["not an address", new Response("x")]]));
      await w.install();
      expect((await w.activate()).failed).toBeUndefined();
      expect(w.cacheNames()).toEqual([`${CACHE_PREFIX}b2`]);
      expect(w.self.clients.claim).toHaveBeenCalledTimes(1);
    });
  });

  describe("requests it must not touch", () => {
    it("leaves other origins and anything but GET to the browser", async () => {
      const w = startWorker();
      expect((await w.get("https://example.com/a.js")).handled).toBe(false);
      expect((await w.get("/learn/", { method: "POST", mode: "navigate" })).handled).toBe(false);
      expect(w.fetched).toEqual([]);
      expect(w.cached()).toEqual([]);
    });
  });

  describe("messages from the page", () => {
    it("takes over when the learner asks", async () => {
      const w = startWorker({ tabs: 3 });
      await w.message({ type: MESSAGE.takeOver });
      expect(w.self.skipWaiting).toHaveBeenCalledTimes(1);
    });

    it("takes over on a page's own request only when that page is the one open tab", async () => {
      const alone = startWorker({ tabs: 1 });
      await alone.message({ type: MESSAGE.takeOver, ifAlone: true });
      expect(alone.self.skipWaiting).toHaveBeenCalledTimes(1);

      const shared = startWorker({ tabs: 2 });
      await shared.message({ type: MESSAGE.takeOver, ifAlone: true });
      expect(shared.self.skipWaiting).not.toHaveBeenCalled();
    });

    it("ignores messages it does not know", async () => {
      const w = startWorker();
      await w.message({ type: "SOMETHING_ELSE" });
      await w.message(null);
      expect(w.self.skipWaiting).not.toHaveBeenCalled();
    });

    it("stores the page a first-time visitor is on, with the files it loaded", async () => {
      const w = startWorker();
      w.page("/test/", "test page");
      w.file("/_next/static/chunks/a.js", "a");
      w.file("/learn/index.txt", "flight", "text/plain");

      await w.message({
        type: MESSAGE.warm,
        page: `${ORIGIN}/test/?mode=words`,
        urls: [
          `${ORIGIN}/_next/static/chunks/a.js`,
          `${ORIGIN}/learn/index.txt?_rsc=1`,
          `${ORIGIN}/_next/static/chunks/gone.js`,
          "https://example.com/tracker.js",
          42,
        ],
      });

      expect(w.cached().sort()).toEqual(
        [`${ORIGIN}/test/`, `${ORIGIN}/_next/static/chunks/a.js`, `${ORIGIN}/learn/index.txt`].sort(),
      );
      // Offline, that page now opens.
      w.state.online = false;
      expect(await (await w.visit("/test/")).response!.text()).toBe("test page");
    });

    it("stores a page from the list only together with the scripts and styles it names", async () => {
      // The router asks for the pages behind the links on screen, so their
      // addresses are in the list the first page hands over.
      const w = startWorker();
      w.page("/", "home");
      w.page("/learn/", '<script src="/_next/static/chunks/learn.js" async=""></script><link rel="stylesheet" href="/_next/static/chunks/site.css"/>');
      w.page("/stats/", '<script src="/_next/static/chunks/stats.js" async=""></script>');
      w.file("/_next/static/chunks/learn.js", "learn");
      w.file("/_next/static/chunks/site.css", "body{}", "text/css");
      // stats.js is not on the host: /stats/ cannot be stored whole.

      await w.message({ type: MESSAGE.warm, page: HOME, urls: [`${ORIGIN}/learn/`, `${ORIGIN}/stats/`] });

      expect(w.cached().sort()).toEqual(
        [HOME, `${ORIGIN}/learn/`, `${ORIGIN}/_next/static/chunks/learn.js`, `${ORIGIN}/_next/static/chunks/site.css`].sort(),
      );
    });

    it("stores a page opened by a link, whose own HTML no browser asked for, so that it can be opened again offline", async () => {
      // A unit of the Vim course: not in LATER, and moving to it by a link fetches its data only.
      const w = startWorker({ precache: ["/"], later: [] });
      w.page("/", "home");
      w.page("/vim/vim-first-win/", '<script src="/_next/static/chunks/unit.js" async=""></script>first win');
      w.file("/_next/static/chunks/unit.js", "unit");
      await w.install();
      await w.activate();
      await w.message({ type: MESSAGE.warm, page: `${ORIGIN}/vim/vim-first-win/#step-3`, urls: [] });

      w.state.online = false;
      expect(await (await w.visit("/vim/vim-first-win/")).response!.text()).toContain("first win");
      expect((await w.visit("/vim/vim-modes/")).response!.status).toBe(503);
    });

    it("fetches a file once when the list and a page both name it", async () => {
      const w = startWorker();
      w.page("/", '<script src="/_next/static/chunks/main.js" async=""></script>');
      w.file("/_next/static/chunks/main.js", "main");
      await w.message({ type: MESSAGE.warm, page: HOME, urls: [`${ORIGIN}/_next/static/chunks/main.js`] });
      expect(w.fetched.filter((f) => f.url.endsWith("main.js"))).toHaveLength(1);
      expect(w.cached().sort()).toEqual([HOME, `${ORIGIN}/_next/static/chunks/main.js`].sort());
    });

    it("does not fetch again what it already holds", async () => {
      const w = startWorker();
      w.page("/test/");
      await w.visit("/test/");
      const before = w.fetched.length;
      await w.message({ type: MESSAGE.warm, page: `${ORIGIN}/test/`, urls: [] });
      expect(w.fetched).toHaveLength(before);
    });
  });
});
