/**
 * The site's address and the list of its pages, for the sitemap, robots.txt
 * and anything else that needs a full URL. Pure: no DOM, no clock.
 */
import { GUIDES } from "@/content/guides";
import { GAME_SLUGS } from "@/features/games/catalog";
import { MODE_IDS } from "@/features/practice/catalog";
import { EXERCISE_IDS } from "@/features/recall/exercises";

/** The address the sitemap and robots.txt carry until the build is told the real one. No site lives there. */
export const PLACEHOLDER_SITE_URL = "https://typid.example";

/**
 * The site's address as the build was given it, with no slash at the end, or
 * the placeholder when it was given none. An address that is not a full web
 * address stops the build: a sitemap with a broken address is worse than none.
 */
export function siteUrl(given: string | undefined): string {
  const text = given?.trim() ?? "";
  if (text === "") return PLACEHOLDER_SITE_URL;
  let url: URL | null = null;
  try {
    url = new URL(text);
  } catch {
    // Not an address at all: refused below.
  }
  if (!url || !/^https?:$/.test(url.protocol) || url.search !== "" || url.hash !== "") {
    throw new Error(`NEXT_PUBLIC_SITE_URL must be the site's full address, such as https://typid.app, not "${text}".`);
  }
  return `${url.origin}${url.pathname}`.replace(/\/+$/, "");
}

/**
 * The public address of the site, with no slash at the end.
 *
 * OWNER: give the real address when you build the site for going online:
 *
 *   NEXT_PUBLIC_SITE_URL=https://typid.app npm run build
 *
 * (or put that line, without the command, in a file named `.env.production`).
 * The sitemap and robots.txt are built from it. Without it they carry the
 * placeholder above, and search engines are told an address that does not exist.
 */
export const SITE_URL = siteUrl(process.env.NEXT_PUBLIC_SITE_URL);

/**
 * Every page that is not made from a list (guides, course units, practice
 * modes, recall exercises and games are added by `sitemapEntries`). Pages
 * under /dev/ are for development and stay out. Add a route here when a new
 * page is added to `src/app`; a test checks that none is forgotten.
 */
export const STATIC_ROUTES: readonly string[] = [
  "/",
  "/learn/",
  "/recall/",
  "/today/",
  "/start/",
  "/practice/",
  "/trainer/",
  "/games/",
  "/guide/",
  "/chart/",
  "/stats/",
  "/badges/",
  "/certificate/",
  "/settings/",
  "/about/",
  "/privacy/",
  "/credits/",
];

/** Pages that only show the visitor's own saved data: listed, but of little use to a search engine. */
const PERSONAL: ReadonlySet<string> = new Set(["/stats/", "/badges/", "/certificate/", "/settings/", "/today/"]);

/** A full address for a path on this site. */
export function absoluteUrl(path: string, base: string = SITE_URL): string {
  return `${base.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}

/** The page of one guide. */
export function guidePath(slug: string): string {
  return `/guide/${slug}/`;
}

/** The page of one course unit. */
export function unitPath(id: string): string {
  return `/learn/${id}/`;
}

/** The page of one practice mode. */
export function practicePath(id: string): string {
  return `/practice/${id}/`;
}

/** The page of one recall exercise. */
export function recallPath(id: string): string {
  return `/recall/${id}/`;
}

/** The page of one game. */
export function gamePath(slug: string): string {
  return `/games/${slug}/`;
}

export interface SitemapEntry {
  url: string;
  changeFrequency: "weekly" | "monthly" | "yearly";
  /** 0 to 1: how much this page matters next to the site's other pages. */
  priority: number;
}

function staticPriority(route: string): number {
  if (route === "/") return 1;
  if (route === "/learn/") return 0.9;
  if (PERSONAL.has(route)) return 0.3;
  if (route === "/about/" || route === "/privacy/" || route === "/credits/") return 0.4;
  return 0.8;
}

/**
 * Everything the sitemap lists: the static routes, then every guide, every
 * course unit, every practice mode, every recall exercise and every game, each
 * once. `unitIds` comes from the course's `UNIT_LIST`; the other lists are the
 * ones the pages themselves are built from.
 */
export function sitemapEntries(unitIds: readonly string[]): SitemapEntry[] {
  const entries: SitemapEntry[] = [];
  const seen = new Set<string>();
  const add = (path: string, changeFrequency: SitemapEntry["changeFrequency"], priority: number) => {
    if (seen.has(path)) return;
    seen.add(path);
    entries.push({ url: absoluteUrl(path), changeFrequency, priority });
  };

  for (const route of STATIC_ROUTES) add(route, PERSONAL.has(route) ? "yearly" : "monthly", staticPriority(route));
  for (const guide of GUIDES) add(guidePath(guide.slug), "monthly", 0.7);
  for (const id of unitIds) add(unitPath(id), "monthly", 0.6);
  for (const id of MODE_IDS) add(practicePath(id), "monthly", 0.6);
  for (const id of EXERCISE_IDS) add(recallPath(id), "monthly", 0.6);
  for (const slug of GAME_SLUGS) add(gamePath(slug), "monthly", 0.6);
  return entries;
}

/** The site a link goes to, for showing in place of a long address: "gutenberg.org". */
export function hostName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
