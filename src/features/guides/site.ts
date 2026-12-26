/**
 * The site's address and the list of its pages, for the sitemap, robots.txt
 * and anything else that needs a full URL. Pure: no DOM, no clock.
 */
import { GUIDES } from "@/content/guides";

/**
 * The public address of the site, with no slash at the end.
 *
 * OWNER: this is a placeholder. Change it to the real address (for example
 * "https://typid.app") when the site goes online. The sitemap and robots.txt
 * are built from it, so search engines are told the wrong address until you do.
 */
export const SITE_URL = "https://typid.example";

/**
 * Every page that is not made from a list (guides and course units are added
 * by `sitemapEntries`). Pages under /dev/ are for development and stay out.
 * Add a route here when a new page is added to `src/app`.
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
 * Everything the sitemap lists: the static routes, then every guide, then
 * every course unit, each once. `unitIds` comes from the course's `UNIT_LIST`.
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
