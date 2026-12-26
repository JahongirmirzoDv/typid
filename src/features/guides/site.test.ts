import { describe, expect, it } from "vitest";
import { GUIDES } from "@/content/guides";
import { UNIT_LIST } from "@/content/curriculum";
import { SITE_URL, STATIC_ROUTES, absoluteUrl, guidePath, hostName, sitemapEntries, unitPath } from "./site";

describe("SITE_URL", () => {
  it("is an https address with no slash at the end", () => {
    expect(SITE_URL).toMatch(/^https:\/\/[a-z0-9.-]+$/);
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

  it("lists every static route, every guide and every unit", () => {
    for (const route of STATIC_ROUTES) expect(urls).toContain(absoluteUrl(route));
    for (const guide of GUIDES) expect(urls).toContain(`${SITE_URL}/guide/${guide.slug}/`);
    for (const id of unitIds) expect(urls).toContain(`${SITE_URL}/learn/${id}/`);
    // 81 units in the course, 14 guides.
    expect(entries).toHaveLength(STATIC_ROUTES.length + 14 + 81);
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

  it("still lists the static routes and guides when the course is not there", () => {
    expect(sitemapEntries([])).toHaveLength(STATIC_ROUTES.length + 14);
  });

  it("skips a unit id that is repeated", () => {
    expect(sitemapEntries(["home-fj", "home-fj"])).toHaveLength(STATIC_ROUTES.length + 14 + 1);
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
