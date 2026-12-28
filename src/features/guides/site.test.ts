import { readdirSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GUIDES } from "@/content/guides";
import { UNIT_LIST } from "@/content/curriculum";
import { GAME_SLUGS } from "@/features/games/catalog";
import { MODE_IDS } from "@/features/practice/catalog";
import { EXERCISE_IDS } from "@/features/recall/exercises";
import { VIM_UNITS } from "@/content/vim/units";
import { VIM_MODES } from "@/features/vim/practice/catalog";
import {
  PLACEHOLDER_SITE_URL,
  SITE_URL,
  STATIC_ROUTES,
  absoluteUrl,
  gamePath,
  guidePath,
  hostName,
  practicePath,
  recallPath,
  siteUrl,
  sitemapEntries,
  unitPath,
} from "./site";

describe("SITE_URL", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("is an https address with no slash at the end", () => {
    expect(SITE_URL).toMatch(/^https:\/\/[a-z0-9.-]+$/);
  });

  it("is the address the build was given in NEXT_PUBLIC_SITE_URL, and the sitemap uses it", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://typid.app/");
    vi.resetModules();
    const site = await import("./site");
    expect(site.SITE_URL).toBe("https://typid.app");
    expect(site.absoluteUrl("/sitemap.xml")).toBe("https://typid.app/sitemap.xml");
    for (const entry of site.sitemapEntries(["home-fj"])) expect(entry.url.startsWith("https://typid.app/")).toBe(true);
  });
});

describe("siteUrl", () => {
  it("is the placeholder when the build was given no address", () => {
    expect(siteUrl(undefined)).toBe(PLACEHOLDER_SITE_URL);
    expect(siteUrl("")).toBe(PLACEHOLDER_SITE_URL);
    expect(siteUrl("   ")).toBe(PLACEHOLDER_SITE_URL);
  });

  it("gives the address with no slash at the end", () => {
    expect(siteUrl("https://typid.app")).toBe("https://typid.app");
    expect(siteUrl("https://typid.app/")).toBe("https://typid.app");
    expect(siteUrl("  https://Typid.App//  ")).toBe("https://typid.app");
    // A site kept in a folder of its host.
    expect(siteUrl("https://someone.example.org/typid/")).toBe("https://someone.example.org/typid");
  });

  it("stops the build when the address is not a full web address", () => {
    expect(() => siteUrl("typid.app")).toThrow(/NEXT_PUBLIC_SITE_URL/);
    expect(() => siteUrl("ftp://typid.app")).toThrow(/NEXT_PUBLIC_SITE_URL/);
    expect(() => siteUrl("https://typid.app/?page=1")).toThrow(/NEXT_PUBLIC_SITE_URL/);
  });
});

describe("absoluteUrl", () => {
  it("joins the site address and a path", () => {
    expect(absoluteUrl("/guide/posture/")).toBe(`${SITE_URL}/guide/posture/`);
    expect(absoluteUrl("/")).toBe(`${SITE_URL}/`);
  });

  it("copes with a base that ends in a slash and a path that does not start with one", () => {
    expect(absoluteUrl("about/", "https://example.org/")).toBe("https://example.org/about/");
    expect(absoluteUrl("/about/", "https://example.org/")).toBe("https://example.org/about/");
    expect(absoluteUrl("about/", "https://example.org")).toBe("https://example.org/about/");
  });
});

describe("paths", () => {
  it("end with a slash, as the static export writes them", () => {
    expect(guidePath("plateaus")).toBe("/guide/plateaus/");
    expect(unitPath("home-fj")).toBe("/learn/home-fj/");
    expect(practicePath("sprint")).toBe("/practice/sprint/");
    expect(recallPath("find")).toBe("/recall/find/");
    expect(gamePath("word-rain")).toBe("/games/word-rain/");
    for (const route of STATIC_ROUTES) expect(route).toMatch(/^\/([a-z0-9-]+\/)*$/);
  });

  it("list each static route once, with the pages this feature adds among them", () => {
    expect(new Set(STATIC_ROUTES).size).toBe(STATIC_ROUTES.length);
    for (const route of ["/", "/learn/", "/guide/", "/chart/", "/about/", "/privacy/", "/credits/"]) {
      expect(STATIC_ROUTES).toContain(route);
    }
  });

  it("leave out pages made only for development", () => {
    for (const route of STATIC_ROUTES) expect(route.startsWith("/dev/")).toBe(false);
  });
});

describe("sitemapEntries", () => {
  const unitIds = UNIT_LIST.map((u) => u.id);
  const entries = sitemapEntries(unitIds);
  const urls = entries.map((e) => e.url);

  /** The pages made from a list other than the course: 32 practice modes, 8 recall exercises, 5 games, and 91 units and 14 ways to practise of the Vim course. */
  const LIST_PAGES = 32 + 8 + 5 + 91 + 14;

  it("lists every static route, every guide and every unit", () => {
    for (const route of STATIC_ROUTES) expect(urls).toContain(absoluteUrl(route));
    for (const guide of GUIDES) expect(urls).toContain(`${SITE_URL}/guide/${guide.slug}/`);
    for (const id of unitIds) expect(urls).toContain(`${SITE_URL}/learn/${id}/`);
  });

  it("lists every practice mode, every recall exercise and every game", () => {
    for (const id of MODE_IDS) expect(urls).toContain(`${SITE_URL}/practice/${id}/`);
    for (const id of EXERCISE_IDS) expect(urls).toContain(`${SITE_URL}/recall/${id}/`);
    for (const slug of GAME_SLUGS) expect(urls).toContain(`${SITE_URL}/games/${slug}/`);
    expect([MODE_IDS.length, EXERCISE_IDS.length, GAME_SLUGS.length]).toEqual([32, 8, 5]);
  });

  it("lists every public page of the Vim course", () => {
    for (const route of ["/vim/", "/vim/practice/", "/vim/commands/", "/vim/exit/", "/vim/certificate/"]) expect(urls).toContain(`${SITE_URL}${route}`);
    for (const { id } of VIM_UNITS) expect(urls).toContain(`${SITE_URL}/vim/${id}/`);
    for (const { id } of VIM_MODES) expect(urls).toContain(`${SITE_URL}/vim/practice/${id}/`);
    expect([VIM_UNITS.length, VIM_MODES.length]).toEqual([91, 14]);
  });

  it("lists as many pages as the site has", () => {
    // 25 static routes + 15 guides + 81 units + 32 practice modes + 8 recall exercises + 5 games + 91 Vim units + 14 Vim modes = 271.
    expect(entries).toHaveLength(STATIC_ROUTES.length + 15 + 81 + LIST_PAGES);
    expect(entries).toHaveLength(271);
  });

  it("has an entry for every kind of page in src/app, apart from the pages for development", () => {
    // Each folder of src/app with a page.tsx, as a pattern: "/practice/[mode]/" becomes /^\/practice\/[^/]+\/$/.
    const appDir = path.resolve(import.meta.dirname, "../../app");
    const routes = (readdirSync(appDir, { recursive: true }) as string[])
      .map((file) => file.split(path.sep).join("/"))
      .filter((file) => file === "page.tsx" || file.endsWith("/page.tsx"))
      .map((file) => `/${file.slice(0, -"page.tsx".length)}`)
      .filter((route) => !route.startsWith("/dev/"));
    expect(routes.length).toBeGreaterThan(STATIC_ROUTES.length);

    const paths = urls.map((url) => url.slice(SITE_URL.length));
    for (const route of routes) {
      const pattern = new RegExp(`^${route.replace(/\[[^\]]+\]/g, "[^/]+")}$`);
      expect(paths.some((p) => pattern.test(p)), `no sitemap entry for ${route}`).toBe(true);
    }
  });

  it("lists nothing twice", () => {
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("uses full addresses on this site", () => {
    for (const url of urls) expect(url.startsWith(`${SITE_URL}/`)).toBe(true);
  });

  it("puts the home page first and gives every entry a priority from 0 to 1", () => {
    expect(entries[0]).toMatchObject({ url: `${SITE_URL}/`, priority: 1 });
    for (const entry of entries) {
      expect(entry.priority).toBeGreaterThan(0);
      expect(entry.priority).toBeLessThanOrEqual(1);
    }
  });

  it("gives the pages made from a list the same weight as a course unit", () => {
    const priority = (p: string) => entries.find((e) => e.url === absoluteUrl(p))?.priority;
    expect(priority("/learn/home-fj/")).toBe(0.6);
    expect(priority("/practice/sprint/")).toBe(0.6);
    expect(priority("/recall/find/")).toBe(0.6);
    expect(priority("/games/word-rain/")).toBe(0.6);
  });

  it("still lists everything else when the course is not there", () => {
    expect(sitemapEntries([])).toHaveLength(STATIC_ROUTES.length + 15 + LIST_PAGES);
  });

  it("skips a unit id that is repeated", () => {
    expect(sitemapEntries(["home-fj", "home-fj"])).toHaveLength(STATIC_ROUTES.length + 15 + 1 + LIST_PAGES);
  });
});

describe("hostName", () => {
  it("gives the site a link goes to, without www", () => {
    expect(hostName("https://www.gutenberg.org/ebooks/11")).toBe("gutenberg.org");
    expect(hostName("https://github.com/orgtre/google-books-ngram-frequency")).toBe("github.com");
    expect(hostName("https://fonts.google.com/")).toBe("fonts.google.com");
  });

  it("gives back the text unchanged when it is not an address", () => {
    expect(hostName("not a link")).toBe("not a link");
  });
});
