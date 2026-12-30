/**
 * The site's address and the list of its pages, for the sitemap, robots.txt
 * and anything else that needs a full URL. Pure: no DOM, no clock.
 */
import { GUIDES } from "@/content/guides";
import { VIM_UNITS } from "@/content/vim/units";
import { GAME_SLUGS } from "@/features/games/catalog";
import { MODE_IDS } from "@/features/practice/catalog";
import { EXERCISE_IDS } from "@/features/recall/exercises";
import { VIM_MODES } from "@/features/vim/practice/catalog";
import { absoluteUrl } from "./siteUrl";

export { PLACEHOLDER_SITE_URL, SITE_URL, absoluteUrl, hostName, siteUrl } from "./siteUrl";

/**
 * Every page that is not made from a list (guides, course units, practice
 * modes, recall exercises, games and the Vim course are added by `sitemapEntries`). Pages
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
  "/vim/",
  "/vim/practice/",
  "/vim/commands/",
  "/vim/exit/",
  "/vim/certificate/",
  "/guide/",
  "/chart/",
  "/stats/",
  "/badges/",
  "/certificate/",
  "/settings/",
  "/challenge/",
  "/teacher/",
  "/assignment/",
  "/about/",
  "/support/",
  "/privacy/",
  "/credits/",
];

/** Pages that show the visitor's own saved data, or what a link brought: listed, but of little use to a search engine. */
const PERSONAL: ReadonlySet<string> = new Set([
  "/stats/",
  "/badges/",
  "/certificate/",
  "/vim/certificate/",
  "/settings/",
  "/today/",
  "/challenge/",
  "/assignment/",
]);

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

/** The page of one unit of the Vim course. */
export function vimUnitPath(id: string): string {
  return `/vim/${id}/`;
}

/** The page of one way to practise Vim. */
export function vimModePath(id: string): string {
  return `/vim/practice/${id}/`;
}

export interface SitemapEntry {
  url: string;
  changeFrequency: "weekly" | "monthly" | "yearly";
  /** 0 to 1: how much this page matters next to the site's other pages. */
  priority: number;
}

function staticPriority(route: string): number {
  if (route === "/") return 1;
  if (route === "/learn/" || route === "/vim/") return 0.9;
  if (PERSONAL.has(route)) return 0.3;
  if (route === "/about/" || route === "/support/" || route === "/privacy/" || route === "/credits/") return 0.4;
  return 0.8;
}

/**
 * Everything the sitemap lists: the static routes, then every guide, every
 * course unit, every practice mode, every recall exercise, every game and every
 * page of the Vim course, each once. `unitIds` comes from the course's `UNIT_LIST`; the other lists are the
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
  for (const { id } of VIM_UNITS) add(vimUnitPath(id), "monthly", 0.6);
  for (const { id } of VIM_MODES) add(vimModePath(id), "monthly", 0.6);
  return entries;
}

