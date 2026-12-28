import { afterEach, describe, expect, it, vi } from "vitest";
import { GUIDES } from "@/content/guides";
import {
  SITE_NAME,
  courseLd,
  guideArticleLd,
  guideBreadcrumbsLd,
  guideIndexBreadcrumbsLd,
  guideListLd,
  serializeJsonLd,
  webApplicationLd,
  type JsonLdObject,
  type JsonLdValue,
} from "./jsonLd";
import { SITE_URL, sitemapEntries } from "./site";

const HOME = `${SITE_URL}/`;
const TYPID = { "@type": "Organization", name: "Typid", url: HOME };

const HOME_TEXT = "Take a free typing test. No ads, no sign-up.";
const COURSE_NAME = "Learn to touch type";
const COURSE_TEXT = "Short units that teach where every key is and which finger presses it.";

const home = webApplicationLd({ description: HOME_TEXT });
const course = courseLd({ name: COURSE_NAME, description: COURSE_TEXT });

/** Every object the site puts on a page: 15 articles + 15 trails + the index's trail and list + home + course = 34. */
const ALL: JsonLdObject[] = [
  ...GUIDES.map(guideArticleLd),
  ...GUIDES.map(guideBreadcrumbsLd),
  guideIndexBreadcrumbsLd(),
  guideListLd(),
  home,
  course,
];

/** Every field of an object and of the objects inside it, as ["offers.price", "0"]. */
function fields(value: JsonLdValue, path = ""): [string, JsonLdValue][] {
  if (Array.isArray(value)) return value.flatMap((item, i) => fields(item, `${path}[${i}]`));
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value as JsonLdObject).flatMap(([key, inner]) => {
    const at = path === "" ? key : `${path}.${key}`;
    return [[at, inner] as [string, JsonLdValue], ...fields(inner, at)];
  });
}

/** The last name in a field's path: "offers.price" -> "price". */
const nameOf = (path: string) => path.split(".").pop() ?? "";

/** The words of a field name: "aggregateRating" -> "aggregate", "rating". */
const wordsOf = (name: string) => name.split(/(?=[A-Z])/).map((word) => word.toLowerCase());

/** Words that only a claim the site cannot make would use. */
const UNFOUNDED = new Set(["rating", "ratings", "review", "reviews", "date", "award", "awards", "interaction"]);

describe("guideArticleLd", () => {
  it("gives every guide an Article with its own title, summary and address", () => {
    expect(GUIDES).toHaveLength(15);
    for (const guide of GUIDES) {
      const url = `${SITE_URL}/guide/${guide.slug}/`;
      expect(guideArticleLd(guide)).toStrictEqual({
        "@context": "https://schema.org",
        "@type": "Article",
        headline: guide.title,
        description: guide.summary,
        url,
        mainEntityOfPage: { "@type": "WebPage", "@id": url },
        inLanguage: "en",
        isAccessibleForFree: true,
        author: TYPID,
        publisher: TYPID,
      });
    }
  });

  it("writes the home row guide out in full", () => {
    const guide = GUIDES.find((g) => g.slug === "home-row");
    expect(guide).toBeDefined();
    const article = guideArticleLd(guide!);
    expect(article.headline).toBe("The home row and the finger map");
    expect(article.description).toBe(
      "Eight keys your fingers rest on, and the simple rule that decides which finger presses every other key.",
    );
    expect(article.url).toBe(`${SITE_URL}/guide/home-row/`);
  });

  it("gives an address the sitemap lists too, so the page really exists", () => {
    const listed = new Set(sitemapEntries([]).map((entry) => entry.url));
    for (const guide of GUIDES) expect(listed.has(guideArticleLd(guide).url as string)).toBe(true);
  });

  it("names Typid, with the site's address, as the publisher", () => {
    expect(SITE_NAME).toBe("Typid");
    for (const guide of GUIDES) expect(guideArticleLd(guide).publisher).toStrictEqual(TYPID);
  });
});

describe("guideBreadcrumbsLd", () => {
  it("leads from Home through Guides to the guide", () => {
    for (const guide of GUIDES) {
      expect(guideBreadcrumbsLd(guide)).toStrictEqual({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: HOME },
          { "@type": "ListItem", position: 2, name: "Guides", item: `${SITE_URL}/guide/` },
          { "@type": "ListItem", position: 3, name: guide.title, item: `${SITE_URL}/guide/${guide.slug}/` },
        ],
      });
    }
  });
});

describe("the guides index", () => {
  it("has a trail from Home to Guides", () => {
    expect(guideIndexBreadcrumbsLd()).toStrictEqual({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: HOME },
        { "@type": "ListItem", position: 2, name: "Guides", item: `${SITE_URL}/guide/` },
      ],
    });
  });

  it("lists every guide once, in reading order, counted from 1", () => {
    const list = guideListLd();
    expect(list["@context"]).toBe("https://schema.org");
    expect(list["@type"]).toBe("ItemList");
    expect(list.name).toBe("Guides");
    expect(list.itemListElement).toStrictEqual(
      GUIDES.map((guide, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: guide.title,
        url: `${SITE_URL}/guide/${guide.slug}/`,
      })),
    );
    // The first and the last, by hand: posture opens the list and shortcuts closes it.
    const items = list.itemListElement as JsonLdObject[];
    expect(items).toHaveLength(15);
    expect(items[0]).toMatchObject({ position: 1, name: "Sitting and posture", url: `${SITE_URL}/guide/posture/` });
    expect(items[14]).toMatchObject({
      position: 15,
      name: "Keyboard shortcuts on this site",
      url: `${SITE_URL}/guide/shortcuts/`,
    });
  });
});

describe("webApplicationLd", () => {
  it("describes Typid as a free educational web application", () => {
    expect(home).toStrictEqual({
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Typid",
      url: HOME,
      description: HOME_TEXT,
      applicationCategory: "EducationalApplication",
      operatingSystem: "Any",
      offers: { "@type": "Offer", price: "0" },
      isAccessibleForFree: true,
    });
  });
});

describe("courseLd", () => {
  it("describes the course as free, in English and given by Typid", () => {
    expect(course).toStrictEqual({
      "@context": "https://schema.org",
      "@type": "Course",
      name: COURSE_NAME,
      description: COURSE_TEXT,
      url: `${SITE_URL}/learn/`,
      provider: TYPID,
      isAccessibleForFree: true,
      inLanguage: "en",
    });
  });
});

describe("what the site says about itself", () => {
  it("leaves no field empty or undefined", () => {
    expect(ALL).toHaveLength(34);
    for (const object of ALL) {
      const all = fields(object);
      expect(all.length).toBeGreaterThan(0);
      for (const [path, value] of all) {
        const where = `${String(object["@type"])} ${path}`;
        expect(value, where).not.toBeUndefined();
        expect(value, where).not.toBeNull();
        if (typeof value === "string") expect(value.trim(), where).not.toBe("");
        else if (typeof value === "number") expect(Number.isFinite(value), where).toBe(true);
        else if (Array.isArray(value)) expect(value.length, where).toBeGreaterThan(0);
        else if (typeof value === "object") expect(Object.keys(value).length, where).toBeGreaterThan(0);
        else expect(typeof value, where).toBe("boolean");
      }
      // Nothing is lost on the way to the page: JSON drops an undefined field without a word.
      expect(JSON.parse(JSON.stringify(object))).toStrictEqual(object);
    }
  });

  it("claims no rating, no review and no date anywhere", () => {
    // The check itself, on names it must catch and one it must let through.
    for (const name of ["aggregateRating", "reviewCount", "ratingValue", "datePublished", "dateModified"]) {
      expect(wordsOf(name).some((word) => UNFOUNDED.has(word)), name).toBe(true);
    }
    expect(wordsOf("operatingSystem").some((word) => UNFOUNDED.has(word))).toBe(false);
    // The site has no reviews and keeps no publishing dates, so no object may carry one.
    for (const object of ALL) {
      for (const [path] of fields(object)) {
        expect(wordsOf(nameOf(path)).filter((word) => UNFOUNDED.has(word)), path).toEqual([]);
      }
    }
  });

  it("gives the home page and the course only the fields the site can stand behind", () => {
    // In alphabetical order, as sort() leaves them.
    expect(Object.keys(home).sort().join(" ")).toBe(
      "@context @type applicationCategory description isAccessibleForFree name offers operatingSystem url",
    );
    expect(Object.keys(course).sort().join(" ")).toBe(
      "@context @type description inLanguage isAccessibleForFree name provider url",
    );
    for (const object of [home, course]) {
      for (const absent of ["aggregateRating", "review", "reviewCount", "ratingValue", "ratingCount"]) {
        expect(object).not.toHaveProperty(absent);
      }
    }
  });

  it("writes every address in full, on this site, with a slash at the end", () => {
    let addresses = 0;
    for (const object of ALL) {
      expect(object["@context"]).toBe("https://schema.org");
      for (const [path, value] of fields(object)) {
        if (!["url", "item", "@id"].includes(nameOf(path))) continue;
        addresses++;
        expect(value, path).toMatch(/^https:\/\/[^/]+\/([a-z0-9-]+\/)*$/);
        expect((value as string).startsWith(HOME), path).toBe(true);
      }
    }
    // Each article: url, page, author, publisher = 4. Each guide's trail: 3. Index trail: 2. List: 15.
    // Home: 1. Course: url and provider = 2. 15 * 4 + 15 * 3 + 2 + 15 + 1 + 2 = 125.
    expect(addresses).toBe(125);
  });

  it("refuses a blank name or description, so a page cannot ship with a hollow field", () => {
    expect(() => webApplicationLd({ description: "  " })).toThrow(/description/);
    expect(() => courseLd({ name: "", description: COURSE_TEXT })).toThrow(/name/);
    expect(() => courseLd({ name: COURSE_NAME, description: "" })).toThrow(/description/);
  });
});

describe("the site's address", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("is the one the build was given in NEXT_PUBLIC_SITE_URL", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://typid.app/");
    vi.resetModules();
    const ld = await import("./jsonLd");
    const guides = await import("@/content/guides");
    const homeRow = guides.getGuide("home-row")!;

    expect(ld.guideArticleLd(homeRow).url).toBe("https://typid.app/guide/home-row/");
    expect(ld.guideArticleLd(homeRow).publisher).toStrictEqual({
      "@type": "Organization",
      name: "Typid",
      url: "https://typid.app/",
    });
    expect((ld.guideBreadcrumbsLd(homeRow).itemListElement as JsonLdObject[]).map((crumb) => crumb.item)).toEqual([
      "https://typid.app/",
      "https://typid.app/guide/",
      "https://typid.app/guide/home-row/",
    ]);
    expect(ld.webApplicationLd({ description: HOME_TEXT }).url).toBe("https://typid.app/");
    expect(ld.courseLd({ name: COURSE_NAME, description: COURSE_TEXT }).url).toBe("https://typid.app/learn/");
  });
});

describe("serializeJsonLd", () => {
  const hostile = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: 'Why </script><script>alert("x")</script> is safe',
    description: "<!-- a comment --> & <b>bold</b> </SCRIPT >",
  };

  it("is plain JSON for an object with nothing to escape", () => {
    expect(serializeJsonLd({ "@type": "Offer", price: "0" })).toBe('{"@type":"Offer","price":"0"}');
  });

  it('escapes "</script", so a value cannot close the script tag', () => {
    const text = serializeJsonLd(hostile);
    expect(text).not.toMatch(/<\/script/i);
    expect(text).not.toContain("<!--");
    // No "<" is left at all: each one is written as the JSON escape \u003c.
    expect(text).not.toContain("<");
    expect(text).toContain("\\u003c/script>\\u003cscript>");
  });

  it("still reads back as the same object", () => {
    expect(JSON.parse(serializeJsonLd(hostile))).toStrictEqual(hostile);
    for (const object of ALL) expect(JSON.parse(serializeJsonLd(object))).toStrictEqual(object);
  });
});
