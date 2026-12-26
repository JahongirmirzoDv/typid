// Stamps the service worker after a build, so that every deployment gets a
// worker of its own and a cache of its own.
//
//   node scripts/stamp-sw.mjs [out-dir]        (out-dir defaults to out/)
//
// Run it straight after `next build`, every time. In package.json:
//
//   "build": "next build && node scripts/stamp-sw.mjs"
//
// What it does:
//   1. Reads public/sw.js as the template. (It never reads the stamped copy,
//      so running it twice gives the same file.)
//   2. Works out the build stamp: the first 12 hex digits of a SHA-256 over
//      every file in the export, path and contents, sw.js itself left out.
//      The same export always gets the same stamp; any change gets a new one,
//      and with it a new worker and a fresh cache.
//   3. Lists what the worker stores when it installs: the home page, the page
//      data Next fetches for it, and the scripts, styles and fonts the home
//      page refers to. Nothing more: no books, no other pages. Those are
//      stored as the learner opens them.
//   4. Writes the template with both filled in to <out-dir>/sw.js.
//
// Skipping this step still leaves a working site: the worker keeps the
// placeholder stamp "dev" and stores only "/". But its cache is then never
// cleared out between deployments, so do not skip it for a real release.

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = resolve(import.meta.dirname, "..");

/** Pages whose shell is stored at install. "/" is the worker's offline fallback, so it must stay in the list. */
const PAGES = ["/"];

/**
 * The hashed scripts, styles and fonts a page of HTML refers to, in order,
 * once each. It reads tags and Next's inline data alike, where the same paths
 * appear inside escaped strings. Scripts marked `nomodule` are left out: they
 * are polyfills for browsers too old to run a service worker.
 * @param {string} html
 * @returns {string[]}
 */
export function assetsIn(html) {
  const modern = html.replace(/<script\b[^>]*\snomodule\b[^>]*>/gi, "");
  const found = modern.match(/\/_next\/static\/[^"'\\\s<>?#&)]+/g) ?? [];
  return [...new Set(found.filter((path) => /\.(?:js|css|woff2)$/.test(path)))];
}

/**
 * Fills the two placeholder lines of the worker.
 * @param {string} source  public/sw.js, stamped or not
 * @param {string} build   the build stamp
 * @param {string[]} precache  site paths to store at install
 * @returns {string}
 */
export function stampWorker(source, build, precache) {
  if (!/^[\w.-]+$/.test(build)) throw new Error(`"${build}" cannot be a build stamp: use letters, digits, ".", "_" or "-".`);
  const lines = [
    { name: "BUILD", pattern: /^const BUILD = .*;$/gm, line: `const BUILD = ${JSON.stringify(build)};` },
    { name: "PRECACHE", pattern: /^const PRECACHE = .*;$/gm, line: `const PRECACHE = ${JSON.stringify(precache)};` },
  ];
  let stamped = source;
  for (const { name, pattern, line } of lines) {
    const count = (stamped.match(pattern) ?? []).length;
    if (count !== 1) throw new Error(`sw.js must have exactly one "const ${name} = ...;" line, found ${count}.`);
    stamped = stamped.replace(pattern, () => line);
  }
  return stamped;
}

/** Every file under `dir`, as sorted paths relative to it, with "/" separators. */
function filesIn(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .sort();
}

/**
 * A short fingerprint of the whole export.
 * @param {string} outDir
 * @returns {string}
 */
export function buildStamp(outDir) {
  const hash = createHash("sha256");
  for (const file of filesIn(outDir)) {
    if (file === "sw.js") continue;
    hash.update(`${file}\0`);
    hash.update(readFileSync(join(outDir, file)));
    hash.update("\0");
  }
  return hash.digest("hex").slice(0, 12);
}

const isFile = (path) => existsSync(path) && statSync(path).isFile();

/**
 * What the worker stores at install, as site paths. Only files that really
 * exist are listed: one missing file would make every install fail.
 * @param {string} outDir
 * @param {string[]} [pages]
 * @returns {string[]}
 */
export function precacheList(outDir, pages = PAGES) {
  const list = [];
  for (const page of pages) {
    const dir = join(outDir, page);
    const html = readFileSync(join(dir, "index.html"), "utf8");
    list.push(page);
    if (isFile(join(dir, "index.txt"))) list.push(`${page}index.txt`);
    for (const asset of assetsIn(html)) {
      if (isFile(join(outDir, decodeURIComponent(asset)))) list.push(asset);
      else console.warn(`stamp-sw: ${page} refers to ${asset}, which is not in the export. Left out.`);
    }
  }
  return [...new Set(list)];
}

function main() {
  const outDir = resolve(ROOT, process.argv[2] ?? "out");
  if (!isFile(join(outDir, "index.html"))) {
    console.error(`stamp-sw: no index.html in ${outDir}. Run "next build" first.`);
    process.exit(1);
  }

  const build = buildStamp(outDir);
  const precache = precacheList(outDir);
  const template = readFileSync(join(ROOT, "public", "sw.js"), "utf8");
  writeFileSync(join(outDir, "sw.js"), stampWorker(template, build, precache));

  const bytes = precache.reduce((sum, path) => {
    const file = join(outDir, decodeURIComponent(path));
    return sum + statSync(isFile(file) ? file : join(file, "index.html")).size;
  }, 0);
  console.log(`stamp-sw: build ${build}, ${precache.length} files to store at install (${Math.round(bytes / 1024)} kB).`);
}

// Only when run as a script; the tests import the functions above.
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
