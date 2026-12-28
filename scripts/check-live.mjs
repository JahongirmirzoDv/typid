/**
 * Looks at the published site and says whether it is well:
 *
 *   npm run check-live
 *
 * `npm run deploy` does this at its end, and then also wants the version that
 * was just built. It only reads: pages, and one question to the sync service
 * about a copy that does not exist. Nothing is stored or removed on the site.
 *
 * The address comes from `.env.production`.
 */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

/** How long a new version may need to arrive everywhere, and how long to wait between two looks. */
const PATIENCE_MS = 60_000;
const PAUSE_MS = 5_000;
/** How long one answer may take. */
const ANSWER_MS = 15_000;

/** The files to look at, and words each must have. `SITE` stands for the site's address. A test compares the words with the site's own. */
export const PAGES = [
  { name: "The start page", path: "/", status: 200, words: ["free typing test and touch-typing lessons"] },
  { name: "The site map", path: "/sitemap.xml", status: 200, words: ["<loc>SITE/</loc>", "<loc>SITE/learn/home-fj/</loc>"] },
  { name: "A typing lesson", path: "/learn/home-fj/", status: 200, words: ["F and J"] },
  { name: "A Vim lesson", path: "/vim/vim-first-win/", status: 200, words: ["Your first win"] },
  { name: "An address that does not exist", path: "/there-is-no-such-page/", status: 404, words: ["This page is not here"] },
];

/** The site's address in the text of `.env.production`, with no slash at the end, or null. */
export function siteIn(text) {
  const given = /^NEXT_PUBLIC_SITE_URL=(.*)$/m.exec(text)?.[1].trim().replace(/^(["'])(.*)\1$/, "$2") ?? "";
  return /^https?:\/\/[^/]/.test(given) ? given.replace(/\/+$/, "") : null;
}

/** The version in an offline worker that `stamp-sw.mjs` has stamped, or null. */
export function buildIn(worker) {
  return /^const BUILD = "([0-9a-f]{12})";$/m.exec(worker)?.[1] ?? null;
}

const get = (url, init = {}) => fetch(url, { ...init, redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(ANSWER_MS) });

/** A browser says no more than "fetch failed"; the reason is one level down. */
const reasonOf = (error) => error?.cause?.code ?? error?.cause?.message ?? error?.message ?? String(error);

async function lookAtPage(site, { name, path, status, words }) {
  const it = `${name} (${site}${path})`;
  try {
    const answer = await get(`${site}${path}`);
    const text = await answer.text();
    if (answer.status !== status) return [`${it} answered ${answer.status}. It should answer ${status}.`];
    return words
      .map((word) => word.replace("SITE", site))
      .filter((word) => !text.includes(word))
      .map((word) => `${it} does not say "${word}".`);
  } catch (error) {
    return [`${it} did not answer: ${reasonOf(error)}.`];
  }
}

/** The offline worker carries the version of the whole site. `build` is the version it should be, or null for any. */
async function lookAtVersion(site, build) {
  const it = `The offline worker (${site}/sw.js)`;
  try {
    const answer = await get(`${site}/sw.js`);
    const text = await answer.text();
    if (answer.status !== 200) return [`${it} answered ${answer.status}. It should answer 200.`];
    const found = buildIn(text);
    if (found === null) return [`${it} has no version in it. Was the site built with npm run build?`];
    return build === null || found === build ? [] : [`The site still shows the version from before (${found}, and not ${build}).`];
  } catch (error) {
    return [`${it} did not answer: ${reasonOf(error)}.`];
  }
}

/**
 * Asks for a copy under a name just made up, as a device does with a wrong
 * code. A service that is well looks it up in its database and answers 404
 * with "none" (`read` in worker/sync.ts). Nothing is written for that.
 */
async function lookAtSync(site) {
  try {
    const answer = await get(`${site}/api/sync`, { method: "POST", headers: { Authorization: `Bearer ${randomBytes(32).toString("base64url")}` } });
    const text = await answer.text();
    if (answer.headers.get("X-Typid-Sync") !== "1") return [`The sync service is not there: /api/sync answered ${answer.status} like any unknown address.`];
    const said = /^\{"error":"(\w+)"\}$/.exec(text)?.[1] ?? "nothing it should say";
    if (answer.status === 404 && said === "none") return [];
    const what = answer.status === 503 ? "cannot use its database" : "does not answer as it should";
    return [`The sync service ${what}: it answered ${answer.status} (${said}).`];
  } catch (error) {
    return [`The sync service (${site}/api/sync) did not answer: ${reasonOf(error)}.`];
  }
}

const pauseFor = (ms) => new Promise((done) => setTimeout(done, ms));

/**
 * What is wrong with the site, in sentences; an empty list when it is well. Looks again until it is, or until `patience` is over.
 *
 * @param {string} site
 * @param {{ build?: string | null, patience?: number, pause?: number, again?: (problems: string[]) => void }} [options]
 */
export async function checkLive(site, { build = null, patience = PATIENCE_MS, pause = PAUSE_MS, again = () => {} } = {}) {
  const until = Date.now() + patience;
  for (;;) {
    const found = await Promise.all([...PAGES.map((page) => lookAtPage(site, page)), lookAtVersion(site, build), lookAtSync(site)]);
    const problems = found.flat();
    if (problems.length === 0 || Date.now() + pause > until) return problems;
    again(problems);
    await pauseFor(pause);
  }
}

const HOW_TO_GO_BACK = `
What to do:
  1. Open the site and look. If it was only slow, run "npm run check-live" again in a few minutes.
  2. To go back to the version before, run "npx wrangler rollback". It shows which version that
     is and asks first. The learners' synced copies in the database stay as they are.
  3. Then find the mistake, and publish again with "npm run deploy".`;

function fail(text) {
  console.error(text);
  process.exitCode = 1;
}

async function main(args) {
  const site = existsSync(".env.production") ? siteIn(readFileSync(".env.production", "utf8")) : null;
  if (site === null) return fail("check-live: there is no address to look at. Set NEXT_PUBLIC_SITE_URL in .env.production.");
  const built = resolve("out", "sw.js");
  const build = args.includes("--published") && existsSync(built) ? buildIn(readFileSync(built, "utf8")) : null;
  if (args.includes("--published") && build === null) return fail("check-live: There is no build in out/ to compare the site with. Run npm run build first.");

  // Shorter for the tests.
  const patience = args.includes("--patience") ? Number(args[args.indexOf("--patience") + 1]) : PATIENCE_MS;
  console.log(`check-live: looking at ${site} …`);
  const problems = await checkLive(site, {
    build,
    patience,
    again: ([first, ...more]) => console.log(`check-live: not yet. ${first}${more.length > 0 ? ` And ${more.length} more.` : ""}`),
  });
  if (problems.length === 0) return console.log(`check-live: ${site} is well${build ? `, and shows the new version (${build})` : ""}.`);
  fail(`check-live: something is wrong with ${site}:\n${problems.map((problem) => `  - ${problem}`).join("\n")}\n${HOW_TO_GO_BACK}`);
}

// Only when run as a script; the tests import the functions above.
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main(process.argv.slice(2));
