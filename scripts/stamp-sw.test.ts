import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PLACEHOLDER_SITE_URL } from "@/features/guides/site";
import {
  buildStamp,
  laterList,
  PLACEHOLDER_HOST,
  placeholderWarning,
  precacheList,
  removeDevPages,
  stampWorker,
  whenOpenedList,
} from "./stamp-sw.mjs";

const SCRIPT = fileURLToPath(new URL("./stamp-sw.mjs", import.meta.url));
const WORKER_SOURCE = readFileSync(fileURLToPath(new URL("../public/sw.js", import.meta.url)), "utf8");

const page = (...files: string[]) =>
  `<html><head>${files
    .map((file) => (file.endsWith(".css") ? `<link rel="stylesheet" href="${file}"/>` : `<script src="${file}" async=""></script>`))
    .join("")}<script src="/_next/static/chunks/polyfills.js" noModule=""></script></head><body></body></html>`;

/** A small export, shaped like the real one. */
const EXPORT: Record<string, string> = {
  "index.html": page("/_next/static/chunks/site.css", "/_next/static/chunks/main.js", "/_next/static/chunks/home.js"),
  "index.txt": "flight",
  "__next._tree.txt": "flight",
  "learn/index.html": page("/_next/static/chunks/site.css", "/_next/static/chunks/main.js", "/_next/static/chunks/learn.js"),
  "learn/index.txt": "flight",
  "learn/keyboard-tour/index.html": page("/_next/static/chunks/site.css", "/_next/static/chunks/main.js"),
  "learn/keyboard-tour/index.txt": "flight",
  "games/word-rain/index.html": page("/_next/static/chunks/main.js"),
  // The Vim course: its front pages, one way to practise, and a unit.
  "vim/index.html": page("/_next/static/chunks/main.js", "/_next/static/chunks/vim-hub.js"),
  "vim/practice/index.html": page("/_next/static/chunks/main.js"),
  "vim/practice/hop/index.html": page("/_next/static/chunks/main.js"),
  "vim/vim-first-win/index.html": page("/_next/static/chunks/main.js", "/_next/static/chunks/vim-unit.js"),
  "vim/vim-first-win/index.txt": "flight",
  // Names a script the export does not have, so the worker could never store it whole.
  "guide/broken/index.html": page("/_next/static/chunks/main.js", "/_next/static/chunks/not-built.js"),
  // Not pages a learner can open: the two "not found" screens and the development pages.
  "404.html": page("/_next/static/chunks/main.js"),
  "404/index.html": page("/_next/static/chunks/main.js"),
  "_not-found/index.html": page("/_next/static/chunks/main.js"),
  "dev/editor/index.html": page("/_next/static/chunks/main.js"),
  "_next/static/chunks/site.css": "body{}",
  "_next/static/chunks/main.js": "main",
  "_next/static/chunks/home.js": "home",
  "_next/static/chunks/learn.js": "learn",
  "_next/static/chunks/vim-hub.js": "vim hub",
  "_next/static/chunks/vim-unit.js": "vim unit",
  // Loaded by a script when it is needed, so no page names it.
  "_next/static/chunks/words-10k.js": "words",
  "_next/static/chunks/polyfills.js": "old browsers",
  "_next/static/media/lexend-s.p.woff2": "font",
  "_next/static/media/icon.svg": "<svg/>",
  "_next/static/abc123/_buildManifest.js": "manifest",
  "books/emma.json": "{}",
  "icon.svg": "<svg/>",
  "sw.js": "old worker",
};

/** Writes `files` into a new temporary folder and gives its path. */
function folderWith(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "typid-stamp-"));
  for (const [file, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), body);
  }
  return dir;
}

let out: string;

beforeAll(() => {
  out = folderWith(EXPORT);
});

afterAll(() => rmSync(out, { recursive: true, force: true }));

describe("precacheList", () => {
  it("lists the home page, its page data and the files it names: what must be there for the install to count", () => {
    expect(precacheList(out)).toEqual([
      "/",
      "/index.txt",
      "/_next/static/chunks/site.css",
      "/_next/static/chunks/main.js",
      "/_next/static/chunks/home.js",
    ]);
  });
});

describe("laterList", () => {
  it("lists every other page a learner can open, those nearest the home page first", () => {
    const pages = laterList(out).filter((path) => path.endsWith("/"));
    expect(pages).toEqual([
      "/learn/",
      "/vim/",
      "/games/word-rain/",
      "/learn/keyboard-tour/",
      "/vim/practice/",
      "/vim/practice/hop/",
    ]);
  });

  it("leaves the units of the Vim course for when they are opened, and still lists the files they need", () => {
    const later = laterList(out);
    expect(later).not.toContain("/vim/vim-first-win/");
    expect(later).toContain("/_next/static/chunks/vim-unit.js");
    expect(whenOpenedList(out)).toEqual(["/vim/vim-first-win/"]);
  });

  it("lists pages before files, so that a list cut short has stored whole pages", () => {
    const later = laterList(out);
    const lastPage = later.findLastIndex((path) => path.endsWith("/"));
    const firstFile = later.findIndex((path) => !path.endsWith("/"));
    expect(lastPage).toBeLessThan(firstFile);
  });

  it("lists every other hashed script, style and font, named by a page or not", () => {
    const files = laterList(out).filter((path) => !path.endsWith("/"));
    expect(files).toEqual([
      "/_next/static/abc123/_buildManifest.js",
      "/_next/static/chunks/learn.js",
      "/_next/static/chunks/vim-hub.js",
      "/_next/static/chunks/vim-unit.js",
      "/_next/static/chunks/words-10k.js",
      "/_next/static/media/lexend-s.p.woff2",
    ]);
  });

  it("repeats nothing that is stored at install", () => {
    const first = new Set(precacheList(out));
    expect(laterList(out).filter((path) => first.has(path))).toEqual([]);
  });

  it("leaves out the 'not found' screens, the development pages and the polyfills for old browsers", () => {
    const later = laterList(out);
    expect(later.filter((path) => /404|_not-found|\/dev\/|polyfills/.test(path))).toEqual([]);
  });

  it("leaves out page data, books and icons: those are stored as the learner uses them", () => {
    expect(laterList(out).filter((path) => /\.txt$|\.json$|\.svg$/.test(path))).toEqual([]);
  });

  it("leaves out a page that names a file the export does not have, and says so", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      expect(laterList(out)).not.toContain("/guide/broken/");
      expect(warn).toHaveBeenCalledWith(expect.stringMatching(/\/guide\/broken\/ .*not-built\.js/));
    } finally {
      warn.mockRestore();
    }
  });

  it("together with the install list and the pages stored when opened, covers every page of the export", () => {
    const stored = new Set([...precacheList(out), ...laterList(out), ...whenOpenedList(out)]);
    for (const path of ["/", "/learn/", "/learn/keyboard-tour/", "/games/word-rain/", "/vim/", "/vim/vim-first-win/"]) expect(stored).toContain(path);
  });
});

describe("stampWorker with a list for later", () => {
  it("writes the list into the shipped worker", () => {
    const stamped = stampWorker(WORKER_SOURCE, "abc123", ["/"], ["/learn/", "/_next/static/chunks/learn.js"]);
    expect(stamped).toContain('const LATER = ["/learn/","/_next/static/chunks/learn.js"];');
    expect(stamped).toContain('const PRECACHE = ["/"];');
  });

  it("leaves the list empty when none is given", () => {
    expect(stampWorker(WORKER_SOURCE, "abc123", ["/"])).toContain("const LATER = [];");
  });

  it("refuses a worker that has lost the line for it", () => {
    expect(() => stampWorker('const BUILD = "dev";\nconst PRECACHE = ["/"];', "abc", ["/"], [])).toThrow(/LATER/);
  });
});

describe("stampWorker and the pages for development", () => {
  it("refuses a list for the install that names a file under /dev/", () => {
    expect(() => stampWorker(WORKER_SOURCE, "abc123", ["/", "/dev/editor/"], [])).toThrow(/\/dev\/editor\//);
    expect(() => stampWorker(WORKER_SOURCE, "abc123", ["/", "/dev/editor/index.txt"], [])).toThrow(/development/);
  });

  it("refuses a list for later that names a file under /dev/", () => {
    expect(() => stampWorker(WORKER_SOURCE, "abc123", ["/"], ["/learn/", "/dev/visuals/"])).toThrow(/\/dev\/visuals\//);
  });

  it("has nothing against a page whose address only starts the same way", () => {
    expect(() => stampWorker(WORKER_SOURCE, "abc123", ["/"], ["/devices/", "/learn/dev/"])).not.toThrow();
  });
});

/** The two files the build writes the site's address into. */
const sitemap = (base: string) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<url>\n<loc>${base}/</loc>\n</url>\n<url>\n<loc>${base}/learn/</loc>\n</url>\n</urlset>\n`;
const robots = (base: string) => `User-Agent: *\nAllow: /\nDisallow: /dev/\n\nSitemap: ${base}/sitemap.xml\n`;

/** The stub pages the export still writes for /dev/, each with its page data. */
const DEV_STUBS: Record<string, string> = {
  "dev/editor/index.html": page("/_next/static/chunks/main.js"),
  "dev/editor/index.txt": "flight",
  "dev/editor/__next._tree.txt": "flight",
  "dev/visuals/index.html": page("/_next/static/chunks/main.js"),
  "dev/visuals/index.txt": "flight",
};

describe("removeDevPages", () => {
  let dir: string;
  beforeEach(() => {
    dir = folderWith({ ...EXPORT, ...DEV_STUBS });
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("removes the dev folder of the export and everything in it", () => {
    expect(existsSync(join(dir, "dev/visuals/index.html"))).toBe(true);
    removeDevPages(dir);
    expect(existsSync(join(dir, "dev"))).toBe(false);
  });

  it("touches nothing else", () => {
    removeDevPages(dir);
    for (const file of Object.keys(EXPORT).filter((name) => !name.startsWith("dev/"))) {
      expect(existsSync(join(dir, file)), file).toBe(true);
    }
  });

  it("is content with an export that has no dev folder", () => {
    removeDevPages(dir);
    expect(() => removeDevPages(dir)).not.toThrow();
  });

  it("leaves no page under /dev/ for either list of the worker", () => {
    removeDevPages(dir);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const install = precacheList(dir);
      expect([...install, ...laterList(dir, install)].filter((path) => path.startsWith("/dev/"))).toEqual([]);
    } finally {
      warn.mockRestore();
    }
  });
});

/** A script of the export, in the folder for hashed files. */
const chunk = (name: string) => `_next/static/chunks/${name}`;

/**
 * Development pages as a real build writes them: each names scripts of its own
 * beside the ones every page shares, in its tags and in its page data.
 */
const DEV_PAGES: Record<string, string> = {
  "dev/editor/index.html": page("/_next/static/chunks/site.css", "/_next/static/chunks/main.js", "/_next/static/chunks/dev-editor.js"),
  "dev/editor/index.txt": '1:I[7,["/_next/static/chunks/main.js","/_next/static/chunks/dev-editor.js"],"EditorDevPage"]',
  // Named in the page data only.
  "dev/editor/__next._tree.txt": '2:I[8,["/_next/static/chunks/dev-tree.js"],"default"]',
  "dev/visuals/index.html": page("/_next/static/chunks/main.js", "/_next/static/chunks/learn.js", "/_next/static/chunks/dev-visuals.js"),
  [chunk("dev-editor.js")]: 'review page; e.l("static/chunks/dev-editor-more.js"); e.l("static/chunks/lazy.js")',
  // No page names this one: the review page's script loads it when it is needed.
  [chunk("dev-editor-more.js")]: 'more of the review page; e.l("static/chunks/dev-editor.js")',
  [chunk("dev-tree.js")]: "review page data",
  [chunk("dev-visuals.js")]: "gallery",
};

const DEV_ONLY = ["dev-editor-more.js", "dev-editor.js", "dev-tree.js", "dev-visuals.js"].map((name) => `/${chunk(name)}`);

describe("removeDevPages and the files only those pages used", () => {
  const dirs: string[] = [];
  const folder = (files: Record<string, string>) => {
    const dir = folderWith(files);
    dirs.push(dir);
    return dir;
  };
  afterAll(() => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  });
  const has = (dir: string, name: string) => existsSync(join(dir, chunk(name)));

  it("removes the scripts that no page left in the export names, and says which", () => {
    const dir = folder({ ...EXPORT, ...DEV_PAGES });
    expect(removeDevPages(dir)).toEqual(DEV_ONLY);
    for (const name of ["dev-editor.js", "dev-tree.js", "dev-visuals.js"]) expect(has(dir, name), name).toBe(false);
  });

  it("removes a script that only a removed script loaded", () => {
    const dir = folder({ ...EXPORT, ...DEV_PAGES });
    removeDevPages(dir);
    expect(has(dir, "dev-editor-more.js")).toBe(false);
  });

  it("keeps every file a page left in the export names", () => {
    const dir = folder({ ...EXPORT, ...DEV_PAGES });
    removeDevPages(dir);
    // main.js and site.css are on every page; learn.js is on /learn/ as well as on the gallery.
    for (const name of ["main.js", "site.css", "learn.js", "home.js"]) expect(has(dir, name), name).toBe(true);
  });

  it("keeps a file that a script left in the export loads, though the review page's script loaded it too", () => {
    // No page names lazy.js. learn.js loads it, and learn.js stays, so it stays.
    const dir = folder({
      ...EXPORT,
      ...DEV_PAGES,
      [chunk("learn.js")]: 'learn; e.l("static/chunks/lazy.js")',
      [chunk("lazy.js")]: "loaded when it is needed",
    });
    expect(removeDevPages(dir)).toEqual(DEV_ONLY);
    expect(has(dir, "lazy.js")).toBe(true);
  });

  it("removes that file too when the removed script was the only one to load it", () => {
    const dir = folder({ ...EXPORT, ...DEV_PAGES, [chunk("lazy.js")]: "loaded when it is needed" });
    expect(removeDevPages(dir)).toEqual([...DEV_ONLY, `/${chunk("lazy.js")}`].sort());
  });

  it("never touches a file the development pages did not lead to, named by a page or not", () => {
    const dir = folder({ ...EXPORT, ...DEV_STUBS, [chunk("dev-editor.js")]: "left from an older build" });
    expect(removeDevPages(dir)).toEqual([]);
    for (const name of ["dev-editor.js", "words-10k.js", "polyfills.js"]) expect(has(dir, name), name).toBe(true);
    expect(existsSync(join(dir, "_next/static/abc123/_buildManifest.js"))).toBe(true);
  });

  it("is not held back by the old worker, whose list names every script", () => {
    const dir = folder({ ...EXPORT, ...DEV_PAGES, "sw.js": `const LATER = ${JSON.stringify(DEV_ONLY)};` });
    expect(removeDevPages(dir)).toEqual(DEV_ONLY);
  });

  it("removes two scripts that only name each other", () => {
    const dir = folder({
      ...EXPORT,
      "dev/editor/index.html": page("/_next/static/chunks/main.js", "/_next/static/chunks/dev-a.js"),
      [chunk("dev-a.js")]: 'e.l("static/chunks/dev-b.js")',
      [chunk("dev-b.js")]: 'e.l("static/chunks/dev-a.js")',
    });
    expect(removeDevPages(dir)).toEqual([`/${chunk("dev-a.js")}`, `/${chunk("dev-b.js")}`]);
  });

  it("knows a file by its name on disk and by the way an address writes it", () => {
    const dir = folder({
      ...EXPORT,
      "dev/editor/index.html": page("/_next/static/chunks/dev%5Bone%5D.js", "/_next/static/chunks/kept%5Btwo%5D.js"),
      "learn/index.html": page("/_next/static/chunks/main.js", "/_next/static/chunks/kept%5Btwo%5D.js"),
      [chunk("dev[one].js")]: "review page",
      [chunk("kept[two].js")]: "lessons",
    });
    expect(removeDevPages(dir)).toEqual(["/_next/static/chunks/dev%5Bone%5D.js"]);
    expect(has(dir, "dev[one].js")).toBe(false);
    expect(has(dir, "kept[two].js")).toBe(true);
  });

  it("removes nothing outside the folder of hashed files, whatever a development page names", () => {
    const dir = folder({
      ...EXPORT,
      "dev/editor/index.html": page("/_next/static/../../icon.js", "/_next/static/chunks/../../../books/emma.js"),
      "icon.js": "not a hashed file",
      "books/emma.js": "not a hashed file",
    });
    expect(removeDevPages(dir)).toEqual([]);
    expect(existsSync(join(dir, "icon.js"))).toBe(true);
    expect(existsSync(join(dir, "books/emma.js"))).toBe(true);
  });

  it("leaves the worker's lists with no file that is gone, and no page short of a file", () => {
    const dir = folder({ ...EXPORT, ...DEV_PAGES });
    removeDevPages(dir);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const install = precacheList(dir);
      const later = laterList(dir, install);
      expect([...install, ...later].filter((path) => /\/dev[-/]/.test(path))).toEqual([]);
      // Only the page that was broken to begin with is left out.
      expect(warn.mock.calls.map(([line]) => String(line)).filter((line) => !line.includes("/guide/broken/"))).toEqual([]);
      for (const path of ["/learn/", "/learn/keyboard-tour/", "/games/word-rain/"]) expect(later).toContain(path);
    } finally {
      warn.mockRestore();
    }
  });
});

describe("placeholderWarning", () => {
  const dirs: string[] = [];
  const folder = (files: Record<string, string>) => {
    const dir = folderWith(files);
    dirs.push(dir);
    return dir;
  };
  afterAll(() => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  });

  it("knows the same placeholder address as the site does", () => {
    expect(PLACEHOLDER_HOST).toBe(new URL(PLACEHOLDER_SITE_URL).hostname);
  });

  it("says what to set when the sitemap and robots.txt still name the placeholder", () => {
    const dir = folder({ "sitemap.xml": sitemap(PLACEHOLDER_SITE_URL), "robots.txt": robots(PLACEHOLDER_SITE_URL) });
    const warning = placeholderWarning(dir);
    expect(warning).toMatch(/^stamp-sw: WARNING/);
    expect(warning).toContain("sitemap.xml and robots.txt");
    expect(warning).toContain("https://typid.example");
    expect(warning).toContain("NEXT_PUBLIC_SITE_URL=");
    expect(warning).toContain(".env.production");
    expect(warning).toContain("npm run build");
  });

  it("names only the file that still has it", () => {
    const onlySitemap = folder({ "sitemap.xml": sitemap(PLACEHOLDER_SITE_URL), "robots.txt": robots("https://typid.app") });
    expect(placeholderWarning(onlySitemap)).toContain("sitemap.xml still names");
    expect(placeholderWarning(onlySitemap)).not.toContain("robots.txt");

    const onlyRobots = folder({ "sitemap.xml": sitemap("https://typid.app"), "robots.txt": robots(PLACEHOLDER_SITE_URL) });
    expect(placeholderWarning(onlyRobots)).toContain("robots.txt still names");
    expect(placeholderWarning(onlyRobots)).not.toContain("sitemap.xml");
  });

  it("says nothing once both carry the real address", () => {
    const dir = folder({ "sitemap.xml": sitemap("https://typid.app"), "robots.txt": robots("https://typid.app") });
    expect(placeholderWarning(dir)).toBeNull();
  });

  it("does not mistake a real address that only starts the same way", () => {
    const dir = folder({
      "sitemap.xml": sitemap("https://typid.example.org"),
      "robots.txt": robots("https://typid.example-school.com"),
    });
    expect(placeholderWarning(dir)).toBeNull();
  });

  it("says nothing about an export that has neither file", () => {
    expect(placeholderWarning(folder({ "index.html": "<html></html>" }))).toBeNull();
  });
});

describe("the script, run on an export", () => {
  const dirs: string[] = [];
  afterAll(() => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  });

  /** Runs `node scripts/stamp-sw.mjs <dir>` on a copy of the small export, with `extra` files added. */
  function run(extra: Record<string, string>) {
    const dir = folderWith({ ...EXPORT, ...extra });
    dirs.push(dir);
    const result = spawnSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" });
    const worker = existsSync(join(dir, "sw.js")) ? readFileSync(join(dir, "sw.js"), "utf8") : "";
    const line = (name: string): string => new RegExp(`^const ${name} = (.*);$`, "m").exec(worker)?.[1] ?? "null";
    return {
      dir,
      status: result.status,
      stdout: result.stdout,
      stderr: result.stderr,
      build: JSON.parse(line("BUILD")) as string | null,
      precache: JSON.parse(line("PRECACHE")) as string[] | null,
      later: JSON.parse(line("LATER")) as string[] | null,
      whenOpened: JSON.parse(line("WHEN_OPENED")) as string[] | null,
    };
  }

  it("removes the development pages before it works out the build stamp", () => {
    const ran = run({ ...DEV_STUBS, "sitemap.xml": sitemap("https://typid.app"), "robots.txt": robots("https://typid.app") });
    expect(ran.status).toBe(0);
    expect(existsSync(join(ran.dir, "dev"))).toBe(false);
    // The stamp is a fingerprint of the folder that ships: the one without dev/.
    expect(ran.build).toBe(buildStamp(ran.dir));
  });

  it("gives an export the same stamp whether or not it came with development pages", () => {
    const address = { "sitemap.xml": sitemap("https://typid.app"), "robots.txt": robots("https://typid.app") };
    const withDev = run({ ...DEV_STUBS, ...address });
    const neverHadDev = folderWith(
      Object.fromEntries(Object.entries({ ...EXPORT, ...address }).filter(([file]) => !file.startsWith("dev/"))),
    );
    dirs.push(neverHadDev);
    expect(withDev.build).toMatch(/^[0-9a-f]{12}$/);
    expect(withDev.build).toBe(buildStamp(neverHadDev));
  });

  it("removes the files only the development pages used, and stores none of them", () => {
    const address = { "sitemap.xml": sitemap("https://typid.app"), "robots.txt": robots("https://typid.app") };
    const ran = run({ ...DEV_PAGES, ...address });
    expect(ran.status).toBe(0);
    for (const path of DEV_ONLY) expect(existsSync(join(ran.dir, path)), path).toBe(false);
    expect([...ran.precache!, ...ran.later!].filter((path) => /\/dev[-/]/.test(path))).toEqual([]);
    // What every page shares is still stored.
    expect(ran.precache).toContain("/_next/static/chunks/main.js");
    expect(ran.later).toContain("/_next/static/chunks/learn.js");
    // The log says what went.
    expect(ran.stdout).toMatch(/removed 4 files that only the pages for development used/);
    expect(ran.stdout).toContain("/_next/static/chunks/dev-editor.js");
  });

  it("gives an export the same stamp whether or not it came with development pages and their own scripts", () => {
    const address = { "sitemap.xml": sitemap("https://typid.app"), "robots.txt": robots("https://typid.app") };
    const withDev = run({ ...DEV_PAGES, ...address });
    const neverHadDev = folderWith(
      Object.fromEntries(Object.entries({ ...EXPORT, ...address }).filter(([file]) => !file.startsWith("dev/"))),
    );
    dirs.push(neverHadDev);
    expect(withDev.build).toMatch(/^[0-9a-f]{12}$/);
    expect(withDev.build).toBe(buildStamp(neverHadDev));
  });

  it("says nothing about removed files when the development pages had none of their own", () => {
    const ran = run({ ...DEV_STUBS, "sitemap.xml": sitemap("https://typid.app"), "robots.txt": robots("https://typid.app") });
    expect(ran.status).toBe(0);
    expect(ran.stdout).not.toContain("removed");
  });

  it("removes nothing from a folder that is not an export", () => {
    // No index.html: the wrong folder was named, and its dev folder is not ours to remove.
    const dir = folderWith({ "dev/notes.txt": "keep me", "readme.txt": "not an export" });
    dirs.push(dir);
    const result = spawnSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("no index.html");
    expect(readFileSync(join(dir, "dev/notes.txt"), "utf8")).toBe("keep me");
    expect(existsSync(join(dir, "sw.js"))).toBe(false);
  });

  it("says how much is stored at install, afterwards, and only when a page is opened", () => {
    const ran = run({ "sitemap.xml": sitemap("https://typid.app"), "robots.txt": robots("https://typid.app") });
    expect(ran.stdout).toMatch(/\d+ files to store at install \(\d+ kB\), \d+ more afterwards \(\d+ kB\)/);
    expect(ran.stdout).toMatch(/1 page is stored when it is opened \(\d+ kB\)/);
    expect(ran.later).not.toContain("/vim/vim-first-win/");
    // The worker knows them by name: after an update it fetches those the learner had opened.
    expect(ran.whenOpened).toEqual(["/vim/vim-first-win/"]);
  });

  it("names nothing under /dev/ in either list of the stamped worker", () => {
    const ran = run({ ...DEV_STUBS, "sitemap.xml": sitemap("https://typid.app"), "robots.txt": robots("https://typid.app") });
    expect(ran.precache).toContain("/");
    expect(ran.later).toContain("/learn/");
    expect([...ran.precache!, ...ran.later!].filter((path) => path.startsWith("/dev/"))).toEqual([]);
  });

  it("warns, without failing the build, when the sitemap still names the placeholder address", () => {
    const ran = run({ "sitemap.xml": sitemap(PLACEHOLDER_SITE_URL), "robots.txt": robots(PLACEHOLDER_SITE_URL) });
    expect(ran.status).toBe(0);
    expect(ran.build).toMatch(/^[0-9a-f]{12}$/);
    const warnings = ran.stderr.split("\n").filter((text) => text.includes("typid.example"));
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("NEXT_PUBLIC_SITE_URL=");
  });

  it("prints no such warning once the site has its real address", () => {
    const ran = run({ "sitemap.xml": sitemap("https://typid.app"), "robots.txt": robots("https://typid.app") });
    expect(ran.status).toBe(0);
    expect(ran.stderr).not.toContain("typid.example");
    expect(ran.stderr).not.toContain("NEXT_PUBLIC_SITE_URL");
  });
});
