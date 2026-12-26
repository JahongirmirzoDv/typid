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

function startWorker(options: { build?: string; precache?: string[]; tabs?: number } = {}) {
  const build = options.build ?? "b1";
  const source = stampWorker(WORKER_SOURCE, build, options.precache ?? ["/"]);

  /** What the host answers, by path: like a static host, it ignores the query. Anything else is a 404. */
  const site = new Map<string, () => Response>();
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

  const stores = new Map<string, Map<string, Response>>();
  const cachesFake = {
    async open(name: string) {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name)!;
      return {
        async match(key: string) {
          return store.get(String(key))?.clone();
        },
        async put(key: string, response: Response) {
          store.set(String(key), response);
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

  const rules = new Function("self", "caches", "fetch", "Request", `${source}\nreturn { strategyFor, cacheKeyFor };`)(
    self,
    cachesFake,
    fetchFake,
    RequestFake,
  ) as { strategyFor: typeof strategyFor; cacheKeyFor: typeof cacheKeyFor };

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

    it("sends an offline learner to the cached home page when the page was never seen", async () => {
      const w = startWorker();
      w.page("/");
      await w.install();
      w.state.online = false;

      const { response } = await w.visit("/guide/never-opened/");
      expect(response!.status).toBe(302);
      expect(response!.headers.get("location")).toBe(HOME);
      // ...and the home page itself then comes from the cache.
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
