import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { laterList, precacheList, stampWorker } from "./stamp-sw.mjs";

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

let out: string;

beforeAll(() => {
  out = mkdtempSync(join(tmpdir(), "typid-stamp-"));
  for (const [file, body] of Object.entries(EXPORT)) {
    mkdirSync(dirname(join(out, file)), { recursive: true });
    writeFileSync(join(out, file), body);
  }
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
    expect(pages).toEqual(["/learn/", "/games/word-rain/", "/learn/keyboard-tour/"]);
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

  it("together with the install list, covers every page of the export", () => {
    const stored = new Set([...precacheList(out), ...laterList(out)]);
    for (const path of ["/", "/learn/", "/learn/keyboard-tour/", "/games/word-rain/"]) expect(stored).toContain(path);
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
