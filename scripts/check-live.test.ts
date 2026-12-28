// @vitest-environment node
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { UNIT_LIST } from "@/content/curriculum";
import { VIM_UNITS } from "@/content/vim/units";
import { worker, type Env } from "../worker/sync";
import { sqlite } from "../worker/testing";
import { PAGES, buildIn, checkLive, siteIn } from "./check-live.mjs";

const NEW = "0123456789ab";
const OLD = "ba9876543210";

/** A small site on a free port, as Cloudflare would answer for it. A test spoils one answer at a time. */
let server: Server;
let site: string;
let asked: string[];
let spoil: Record<string, { status?: number; body?: string }>;
let env: Env;

const good: Partial<Record<string, () => string>> = {
  "/": () => "<title>Typid — free typing test and touch-typing lessons</title>",
  "/sw.js": () => `const BUILD = "${NEW}";`,
  "/sitemap.xml": () => `<urlset><url><loc>${site}/</loc></url><url><loc>${site}/learn/home-fj/</loc></url></urlset>`,
  "/learn/home-fj/": () => "<title>F and J · Typid</title>",
  "/vim/vim-first-win/": () => "<title>Your first win · Typid</title>",
};

async function answer(req: IncomingMessage, res: ServerResponse) {
  const url = req.url!;
  asked.push(`${req.method} ${url}`);
  const spoilt = spoil[url];
  if (url === "/api/sync" && !spoilt) {
    // The real service, with a database of its own.
    const real = await worker.fetch(new Request(`${site}${url}`, { method: req.method, headers: req.headers as Record<string, string> }), env);
    res.writeHead(real.status, Object.fromEntries(real.headers)).end(await real.text());
    return;
  }
  const page = good[url];
  res.writeHead(spoilt?.status ?? (page ? 200 : 404)).end(spoilt?.body ?? page?.() ?? "<h1>This page is not here</h1>");
}

beforeEach(async () => {
  asked = [];
  spoil = {};
  env = { DB: sqlite().db, ASSETS: { fetch: async () => new Response("page", { status: 404 }) } };
  server = createServer((req, res) => void answer(req, res));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  site = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(() => new Promise((resolve) => server.close(resolve)));

/** One look, without waiting for anything to arrive. */
const look = (build: string | null = null) => checkLive(site, { build, patience: 0 });

describe("check-live", () => {
  it("finds nothing wrong with a site that is well, and only reads", async () => {
    expect(await look(NEW)).toEqual([]);
    expect(asked.sort()).toEqual([
      "GET /",
      "GET /learn/home-fj/",
      "GET /sitemap.xml",
      "GET /sw.js",
      "GET /there-is-no-such-page/",
      "GET /vim/vim-first-win/",
      // A question about a copy. Storing one would be PUT, and removing one DELETE.
      "POST /api/sync",
    ]);
  });

  it("looks for words that the pages have", () => {
    const words = (url: string) => PAGES.find((page) => page.path === url)?.words;
    expect(words("/learn/home-fj/")).toEqual([UNIT_LIST.find((u) => u.id === "home-fj")?.title]);
    expect(words("/vim/vim-first-win/")).toEqual([VIM_UNITS.find((u) => u.id === "vim-first-win")?.title]);
    const source = (file: string) => readFileSync(path.join(import.meta.dirname, "..", file), "utf8");
    for (const word of words("/")!) expect(source("src/app/page.tsx")).toContain(word);
    for (const word of words("/there-is-no-such-page/")!) expect(source("src/features/guides/NotFoundPage.tsx")).toContain(word);
  });

  it("says which page does not answer as it should", async () => {
    spoil["/learn/home-fj/"] = { status: 500 };
    spoil["/"] = { body: "<title>Welcome to nginx</title>" };
    expect(await look()).toEqual([
      `The start page (${site}/) does not say "free typing test and touch-typing lessons".`,
      `A typing lesson (${site}/learn/home-fj/) answered 500. It should answer 200.`,
    ]);
  });

  it("notices an unknown address that is answered as if it were a page", async () => {
    spoil["/there-is-no-such-page/"] = { status: 200 };
    expect(await look()).toEqual([`An address that does not exist (${site}/there-is-no-such-page/) answered 200. It should answer 404.`]);
  });

  it("notices a site map that names another address", async () => {
    spoil["/sitemap.xml"] = { body: "<urlset><url><loc>https://typid.example/</loc></url></urlset>" };
    expect(await look()).toEqual([`The site map (${site}/sitemap.xml) does not say "<loc>${site}/</loc>".`, `The site map (${site}/sitemap.xml) does not say "<loc>${site}/learn/home-fj/</loc>".`]);
  });

  it("notices the version from before, and an offline worker that was never stamped", async () => {
    spoil["/sw.js"] = { body: `const BUILD = "${OLD}";` };
    expect(await look(NEW)).toEqual([`The site still shows the version from before (${OLD}, and not ${NEW}).`]);
    // Without a build to compare with, any version will do.
    expect(await look()).toEqual([]);
    spoil["/sw.js"] = { body: 'const BUILD = "dev";' };
    expect(await look()).toEqual([`The offline worker (${site}/sw.js) has no version in it. Was the site built with npm run build?`]);
  });

  it("tells a sync service that is not there from one whose database is not well", async () => {
    spoil["/api/sync"] = { status: 404, body: "<h1>This page is not here</h1>" };
    expect(await look()).toEqual(["The sync service is not there: /api/sync answered 404 like any unknown address."]);
    delete spoil["/api/sync"];
    env = {
      ...env,
      DB: {
        prepare: () => {
          throw new Error("D1_ERROR");
        },
      },
    };
    expect(await look()).toEqual(["The sync service cannot use its database: it answered 503 (storage)."]);
  });

  it("says so when nothing answers", async () => {
    await new Promise((resolve) => server.close(resolve));
    const problems = await look();
    expect(problems).toHaveLength(7);
    for (const problem of problems) expect(problem).toContain("did not answer");
    server = createServer();
    await new Promise<void>((resolve) => server.listen(0, resolve));
  });

  it("tries again while a new version is on its way", async () => {
    spoil["/sw.js"] = { body: `const BUILD = "${OLD}";` };
    setTimeout(() => delete spoil["/sw.js"], 120);
    expect(await checkLive(site, { build: NEW, patience: 5000, pause: 50 })).toEqual([]);
    expect(asked.filter((one) => one === "GET /sw.js").length).toBeGreaterThan(1);
  });

  it("gives up after its time", async () => {
    spoil["/"] = { status: 503 };
    const began = Date.now();
    expect(await checkLive(site, { patience: 200, pause: 50 })).toHaveLength(1);
    expect(Date.now() - began).toBeGreaterThanOrEqual(150);
  });
});

describe("check-live, as a command", () => {
  let folder: string;
  beforeEach(() => void (folder = mkdtempSync(path.join(tmpdir(), "check-live-"))));
  afterEach(() => rmSync(folder, { recursive: true }));

  const run = (...args: string[]) =>
    new Promise<{ code: number | null; said: string }>((resolve) => {
      const child = spawn(process.execPath, [path.join(import.meta.dirname, "check-live.mjs"), "--patience", "0", ...args], { cwd: folder });
      let said = "";
      for (const stream of [child.stdout, child.stderr]) stream.on("data", (data) => (said += data));
      child.on("close", (code) => resolve({ code, said }));
    });

  it("ends well when all is well", async () => {
    writeFileSync(path.join(folder, ".env.production"), `# The address\nNEXT_PUBLIC_SITE_URL=${site}\n`);
    expect(await run()).toEqual({ code: 0, said: expect.stringContaining(`${site} is well`) });
  });

  it("fails when something is wrong, and says what, and how to go back", async () => {
    writeFileSync(path.join(folder, ".env.production"), `NEXT_PUBLIC_SITE_URL=${site}\n`);
    spoil["/"] = { status: 500 };
    const { code, said } = await run();
    expect(code).toBe(1);
    expect(said).toContain(`The start page (${site}/) answered 500. It should answer 200.`);
    expect(said).toContain("npx wrangler rollback");
  });

  it("after publishing, wants the version that was just built", async () => {
    writeFileSync(path.join(folder, ".env.production"), `NEXT_PUBLIC_SITE_URL=${site}\n`);
    const { code, said } = await run("--published");
    expect(code).toBe(1);
    expect(said).toContain("There is no build in out/");
  });

  it("says when there is no address to look at", async () => {
    writeFileSync(path.join(folder, ".env.production"), "NEXT_PUBLIC_SITE_URL=\n");
    const { code, said } = await run();
    expect(code).toBe(1);
    expect(said).toContain("NEXT_PUBLIC_SITE_URL");
    expect(asked).toEqual([]);
  });
});

describe("what check-live reads here", () => {
  it("takes the address out of .env.production", () => {
    expect(siteIn("# NEXT_PUBLIC_SITE_URL=https://no.example\nNEXT_PUBLIC_SITE_URL=https://typid.example/\n")).toBe("https://typid.example");
    expect(siteIn('NEXT_PUBLIC_SITE_URL="https://typid.example"')).toBe("https://typid.example");
    for (const none of ["", "NEXT_PUBLIC_SITE_URL=", "NEXT_PUBLIC_SITE_URL=typid"]) expect(siteIn(none)).toBeNull();
    // The real file has one.
    expect(siteIn(readFileSync(path.join(import.meta.dirname, "../.env.production"), "utf8"))).toMatch(/^https:\/\//);
  });

  it("finds the version in the offline worker as stamp-sw.mjs writes it", () => {
    expect(buildIn(`x\nconst BUILD = "${NEW}";\n`)).toBe(NEW);
    // What it stamps is this line of the source.
    const source = readFileSync(path.join(import.meta.dirname, "../public/sw.js"), "utf8");
    expect(buildIn(source)).toBeNull();
    expect(buildIn(source.replace('const BUILD = "dev";', `const BUILD = "${NEW}";`))).toBe(NEW);
  });
});
