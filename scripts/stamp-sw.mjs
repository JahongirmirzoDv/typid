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
//   0. Removes the dev/ folder of the export. The pages under /dev/ are for
//      working on Typid; the build writes each of them out as a "Page not
//      found" screen, and a plain static host would serve that as a real
//      page. The scripts, styles and fonts that only those pages used go
//      with them, so no learner's browser fetches a file made for a review
//      page. This comes first, so the stamp and the lists below are taken
//      from the folder that ships.
//   1. Reads public/sw.js as the template. (It never reads the stamped copy,
//      so running it twice gives the same file.)
//   2. Works out the build stamp: the first 12 hex digits of a SHA-256 over
//      every file in the export, path and contents, sw.js itself left out.
//      The same export always gets the same stamp; any change gets a new one,
//      and with it a new worker and a fresh cache.
//   3. Lists what the worker stores when it installs: the home page, the page
//      data Next fetches for it, and the scripts, styles and fonts the home
//      page refers to. Nothing more: an install is all or nothing, so a short
//      list is one that succeeds on a slow connection.
//   4. Lists what the worker stores afterwards, in the background: every
//      other page, and every other hashed script, style and font. With these
//      the site opens offline after one visit. The units of the Vim course
//      are the one exception (WHEN_OPENED): there are many and few learners
//      need them all, so each is stored when it is first opened. They have a
//      list of their own, by which the worker knows them again after an
//      update. Books, and the page data Next fetches to move between pages,
//      are not listed at all: they are stored as the learner uses them.
//   5. Writes the template with all of these filled in to <out-dir>/sw.js.
//   6. Warns, without failing, when sitemap.xml or robots.txt still carries
//      the placeholder address: the build was not told the site's real one.
//
// Skipping this step still leaves a working site: the worker keeps the
// placeholder stamp "dev" and stores only "/". But its cache is then never
// cleared out between deployments, so do not skip it for a real release.

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = resolve(import.meta.dirname, "..");

/**
 * Pages whose shell is stored at install. "/" must stay in the list: the note
 * the worker shows for a page it does not hold links to it.
 */
const PAGES = ["/"];

/** The folder of the export that holds the pages for development: src/app/dev/. */
const DEV_DIR = "dev";

/**
 * Folders of the export with no page for a learner in them: the two "not
 * found" screens, and the pages for development, which the shipped build
 * answers with "not found" as well. (`main` removes that last folder before
 * anything is listed; it is named here too so that no list can ever hold it.)
 */
const NOT_PAGES = new RegExp(`^(?:404|_not-found|${DEV_DIR})/`);

/** Pages the worker stores only when a learner opens them: the units of the Vim course. */
const WHEN_OPENED = /^\/vim\/vim-[^/]+\/$/;

/**
 * The host of the address the sitemap and robots.txt carry until the build is
 * told the real one: `PLACEHOLDER_SITE_URL` in src/features/guides/site.ts.
 * A test keeps the two the same.
 */
export const PLACEHOLDER_HOST = "typid.example";

/** The files of the export that the site's address is written into. */
const ADDRESS_FILES = ["sitemap.xml", "robots.txt"];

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
 * Fills the four placeholder lines of the worker. No list may name a
 * file under /dev/: those pages do not ship, and one file the worker cannot
 * fetch makes every install fail.
 * @param {string} source  public/sw.js, stamped or not
 * @param {string} build   the build stamp
 * @param {string[]} precache  site paths to store at install
 * @param {string[]} [later]   site paths to store afterwards, in the background
 * @param {string[]} [whenOpened]  site paths to store when a learner opens them
 * @returns {string}
 */
export function stampWorker(source, build, precache, later = [], whenOpened = []) {
  if (!/^[\w.-]+$/.test(build)) throw new Error(`"${build}" cannot be a build stamp: use letters, digits, ".", "_" or "-".`);
  const dev = [...precache, ...later, ...whenOpened].filter((path) => path.startsWith(`/${DEV_DIR}/`));
  if (dev.length > 0) throw new Error(`The worker must not store the pages for development, which do not ship: ${dev.join(", ")}.`);
  const lines = [
    { name: "BUILD", pattern: /^const BUILD = .*;$/gm, line: `const BUILD = ${JSON.stringify(build)};` },
    { name: "PRECACHE", pattern: /^const PRECACHE = .*;$/gm, line: `const PRECACHE = ${JSON.stringify(precache)};` },
    { name: "LATER", pattern: /^const LATER = .*;$/gm, line: `const LATER = ${JSON.stringify(later)};` },
    { name: "WHEN_OPENED", pattern: /^const WHEN_OPENED = .*;$/gm, line: `const WHEN_OPENED = ${JSON.stringify(whenOpened)};` },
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

/** The hashed scripts, styles and fonts of the export: the files `assetsIn` finds named. */
const HASHED = /^_next\/static\/.+\.(?:js|css|woff2)$/;

/** A file of the export as a site path, the way `assetsIn` gives it. */
const sitePath = (file) => `/${file.split("/").map(encodeURIComponent).join("/")}`;

/** The file of the export a site path stands for. A path that cannot be read as an address is taken as written. */
function fileOf(path) {
  try {
    return decodeURIComponent(path).slice(1);
  } catch {
    return path.slice(1);
  }
}

/**
 * How another file would name `file`: by its name alone, as it is on disk and
 * as an address writes it. A page names "/_next/static/chunks/a.js", a script
 * "static/chunks/a.js" and a style sheet "../media/a.woff2"; the name is the
 * part they share. (A longer name that ends the same way counts as well, which
 * can only keep a file, never remove one.)
 */
function namesOf(file) {
  const name = file.slice(file.lastIndexOf("/") + 1);
  return [...new Set([name, encodeURIComponent(name)])];
}

/**
 * Deletes the hashed files that only removed pages used, and gives their site
 * paths. `named` is what those pages named. A file is kept when anything left
 * in the export still leads to it: a page, its page data, or a script or style
 * that is itself kept. The rest were there for the removed pages alone,
 * including a file that only such a script loads, and files that name nothing
 * but each other.
 *
 * It can only delete what the removed pages led to. Every other file stays,
 * whether anything names it or not: Next fetches a few by an address it puts
 * together itself.
 * @param {string} outDir
 * @param {string[]} named  site paths, as `assetsIn` gives them
 * @returns {string[]}
 */
function removeUnused(outDir, named) {
  const files = filesIn(outDir);
  const hashed = files.filter((file) => HASHED.test(file));
  const read = (file) => readFileSync(join(outDir, file));
  const namedIn = (body, file) => namesOf(file).some((name) => body.includes(name));

  // In doubt: what the removed pages named, and whatever those files name in turn.
  const onDisk = new Set(hashed);
  const doubt = new Set(named.map(fileOf).filter((file) => onDisk.has(file)));
  for (const file of doubt) {
    const body = read(file);
    for (const other of hashed) if (!doubt.has(other) && namedIn(body, other)) doubt.add(other);
  }
  if (doubt.size === 0) return [];

  // Kept: named by a file that was never in doubt. The old worker does not count; it is written anew.
  const kept = [];
  for (const file of files) {
    if (doubt.size === 0) break;
    if (file === "sw.js" || doubt.has(file) || kept.includes(file)) continue;
    const body = read(file);
    for (const other of doubt) {
      if (!namedIn(body, other)) continue;
      doubt.delete(other);
      kept.push(other);
    }
  }
  // Kept as well: named by a file that is kept.
  for (const file of kept) {
    if (doubt.size === 0) break;
    const body = read(file);
    for (const other of doubt) {
      if (!namedIn(body, other)) continue;
      doubt.delete(other);
      kept.push(other);
    }
  }

  const unused = [...doubt].sort();
  for (const file of unused) rmSync(join(outDir, file));
  return unused.map(sitePath);
}

/**
 * Removes the pages for development from the export, with their page data and
 * with the hashed files that only they used. An export that has none is left
 * as it is.
 * @param {string} outDir
 * @returns {string[]}  site paths of the hashed files removed with the pages
 */
export function removeDevPages(outDir) {
  const devDir = join(outDir, DEV_DIR);
  // Before the folder goes: every hashed file its pages and their page data name.
  const named = existsSync(devDir) ? filesIn(devDir).flatMap((file) => assetsIn(readFileSync(join(devDir, file), "utf8"))) : [];
  rmSync(devDir, { recursive: true, force: true });
  return removeUnused(outDir, [...new Set(named)]);
}

/**
 * One line to print when the export's sitemap.xml or robots.txt still names
 * the placeholder address, saying what to set; null when neither does.
 * @param {string} outDir
 * @returns {string | null}
 */
export function placeholderWarning(outDir) {
  // The placeholder itself, not a real address that starts the same way ("typid.example.org").
  const placeholder = new RegExp(`//${PLACEHOLDER_HOST.replace(/\./g, "\\.")}(?![\\w.-])`);
  const named = ADDRESS_FILES.filter((file) => {
    const path = join(outDir, file);
    return isFile(path) && placeholder.test(readFileSync(path, "utf8"));
  });
  if (named.length === 0) return null;
  return (
    `stamp-sw: WARNING: ${named.join(" and ")} still ${named.length === 1 ? "names" : "name"} https://${PLACEHOLDER_HOST}, ` +
    "a placeholder address where no site lives. Before you put the site online, set NEXT_PUBLIC_SITE_URL to the " +
    'site\'s real address: add the line NEXT_PUBLIC_SITE_URL=https://your.address to .env.production, then run "npm run build" again.'
  );
}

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

/** The scripts a page loads only in a browser too old to run a service worker. */
function polyfillsIn(html) {
  const tags = html.match(/<script\b[^>]*\snomodule\b[^>]*>/gi) ?? [];
  return tags.flatMap((tag) => tag.match(/\/_next\/static\/[^"'\\\s<>?#&)]+/g) ?? []);
}

/**
 * What the worker stores after it has taken over, as site paths, in the order
 * it fetches them: every page a learner can open but those in WHEN_OPENED,
 * the ones nearest the home page first, then every hashed script, style and font of the export. (The worker
 * fetches a page's own files along with it, so a list cut short has stored
 * whole pages.) What the install stores already is left out, and so are the
 * polyfills for old browsers. A page that names a file the export does not
 * have is left out too: the worker stores a page whole or not at all, so it
 * would only ask for that one again and again.
 * @param {string} outDir
 * @param {string[]} [precache]  the install list
 * @returns {string[]}
 */
export function laterList(outDir, precache = precacheList(outDir)) {
  const depth = (path) => path.split("/").length;
  const files = filesIn(outDir);
  const skip = new Set(precache);
  const pages = [];
  for (const file of files) {
    if (!/(?:^|\/)index\.html$/.test(file) || NOT_PAGES.test(file)) continue;
    const page = sitePath(file).slice(0, -"index.html".length);
    const html = readFileSync(join(outDir, file), "utf8");
    for (const polyfill of polyfillsIn(html)) skip.add(polyfill);
    const missing = assetsIn(html).filter((asset) => !isFile(join(outDir, decodeURIComponent(asset))));
    if (missing.length === 0) {
      if (!WHEN_OPENED.test(page)) pages.push(page);
    } else console.warn(`stamp-sw: ${page} refers to ${missing.join(", ")}, not in the export. The page is left out.`);
  }
  pages.sort((a, b) => depth(a) - depth(b));
  const hashed = files.filter((file) => HASHED.test(file)).map(sitePath);
  return [...pages, ...hashed].filter((path) => !skip.has(path));
}

/**
 * The pages neither list names, because the worker stores each of them when a learner opens it.
 * After an update it fetches those the learner had opened, and knows them by this list.
 * @param {string} outDir
 * @returns {string[]}
 */
export function whenOpenedList(outDir) {
  return filesIn(outDir)
    .filter((file) => /(?:^|\/)index\.html$/.test(file))
    .map((file) => sitePath(file).slice(0, -"index.html".length))
    .filter((page) => WHEN_OPENED.test(page));
}

function main() {
  const outDir = resolve(ROOT, process.argv[2] ?? "out");
  if (!isFile(join(outDir, "index.html"))) {
    console.error(`stamp-sw: no index.html in ${outDir}. Run "next build" first.`);
    process.exit(1);
  }

  // First of all: the stamp and the lists must describe the folder that ships.
  const unused = removeDevPages(outDir);
  if (unused.length > 0) {
    console.log(
      `stamp-sw: removed ${unused.length} ${unused.length === 1 ? "file" : "files"} that only the pages for development used: ${unused.join(", ")}.`,
    );
  }

  const build = buildStamp(outDir);
  const precache = precacheList(outDir);
  const later = laterList(outDir, precache);
  const opened = whenOpenedList(outDir);
  const template = readFileSync(join(ROOT, "public", "sw.js"), "utf8");
  writeFileSync(join(outDir, "sw.js"), stampWorker(template, build, precache, later, opened));

  const kB = (paths) => {
    const bytes = paths.reduce((sum, path) => {
      const file = join(outDir, decodeURIComponent(path));
      return sum + statSync(isFile(file) ? file : join(file, "index.html")).size;
    }, 0);
    return `${Math.round(bytes / 1024)} kB`;
  };
  console.log(
    `stamp-sw: build ${build}, ${precache.length} files to store at install (${kB(precache)}), ` +
      `${later.length} more afterwards (${kB(later)}).`,
  );
  if (opened.length > 0) {
    const what = opened.length === 1 ? "1 page is stored when it is opened" : `${opened.length} pages are stored when they are opened`;
    console.log(`stamp-sw: ${what} (${kB(opened)}).`);
  }

  // Last, so it is the line left on screen. A warning only: a build for trying the site out needs no address.
  const warning = placeholderWarning(outDir);
  if (warning) console.warn(warning);
}

// Only when run as a script; the tests import the functions above.
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
