/**
 * What the site tells search engines about its pages, as schema.org objects
 * (JSON-LD). Pure: no DOM, no clock. `StructuredData` writes one into a page.
 *
 * Every fact here is one the site can stand behind. It has no reviews, no
 * ratings and no publishing dates, so no object carries one: a made-up field
 * is worse than a missing one.
 */
import { GUIDES, type Guide } from "@/content/guides";
import { absoluteUrl, guidePath } from "./site";

/** A value inside a JSON-LD object. */
export type JsonLdValue = string | number | boolean | JsonLdObject | readonly JsonLdValue[];

/** One schema.org object: `{ "@type": "Article", headline: "…" }`. */
export interface JsonLdObject {
  readonly [field: string]: JsonLdValue;
}

/** The site's name, as search engines should show it. */
export const SITE_NAME = "Typid";

const CONTEXT = "https://schema.org";

/** The whole site is in English. */
const LANGUAGE = "en";

const HOME_PATH = "/";
const GUIDES_PATH = "/guide/";
const COURSE_PATH = "/learn/";

/** The title of the guides index, as its page heading has it. */
const GUIDES_NAME = "Guides";

/**
 * A piece of text for a field, or an error when it is blank. A blank field
 * stops the build, the same as a broken site address does.
 */
function filled(text: string, field: string): string {
  if (text.trim() === "") throw new Error(`Structured data needs a ${field}, and this one is empty.`);
  return text;
}

/** Typid itself: who publishes the guides and gives the course. */
function typid(): JsonLdObject {
  return { "@type": "Organization", name: SITE_NAME, url: absoluteUrl(HOME_PATH) };
}

interface Crumb {
  name: string;
  path: string;
}

/** The way to a page from the home page, one step for each crumb. */
function breadcrumbs(crumbs: readonly Crumb[]): JsonLdObject {
  return {
    "@context": CONTEXT,
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: filled(crumb.name, "name"),
      item: absoluteUrl(crumb.path),
    })),
  };
}

const HOME_CRUMB: Crumb = { name: "Home", path: HOME_PATH };
const GUIDES_CRUMB: Crumb = { name: GUIDES_NAME, path: GUIDES_PATH };

/** One guide as an article: its own title, summary and address. Typid wrote it and publishes it. */
export function guideArticleLd(guide: Guide): JsonLdObject {
  const url = absoluteUrl(guidePath(guide.slug));
  return {
    "@context": CONTEXT,
    "@type": "Article",
    headline: filled(guide.title, "headline"),
    description: filled(guide.summary, "description"),
    url,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    inLanguage: LANGUAGE,
    isAccessibleForFree: true,
    author: typid(),
    publisher: typid(),
  };
}

/** Home, Guides, then the guide. */
export function guideBreadcrumbsLd(guide: Guide): JsonLdObject {
  return breadcrumbs([HOME_CRUMB, GUIDES_CRUMB, { name: guide.title, path: guidePath(guide.slug) }]);
}

/** Home, then Guides. */
export function guideIndexBreadcrumbsLd(): JsonLdObject {
  return breadcrumbs([HOME_CRUMB, GUIDES_CRUMB]);
}

/** Every guide, in reading order: what the guides index lists. */
export function guideListLd(): JsonLdObject {
  return {
    "@context": CONTEXT,
    "@type": "ItemList",
    name: GUIDES_NAME,
    itemListElement: GUIDES.map((guide, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: filled(guide.title, "name"),
      url: absoluteUrl(guidePath(guide.slug)),
    })),
  };
}

/**
 * Typid as a web application, for the home page: free, and it runs in any
 * browser. `description` is the home page's own.
 */
export function webApplicationLd({ description }: { description: string }): JsonLdObject {
  return {
    "@context": CONTEXT,
    "@type": "WebApplication",
    name: SITE_NAME,
    url: absoluteUrl(HOME_PATH),
    description: filled(description, "description"),
    applicationCategory: "EducationalApplication",
    operatingSystem: "Any",
    // Free. A price of nothing needs no currency.
    offers: { "@type": "Offer", price: "0" },
    isAccessibleForFree: true,
  };
}

/** The course, for /learn/: free, in English, given by Typid. `name` and `description` are the page's own. */
export function courseLd({ name, description }: { name: string; description: string }): JsonLdObject {
  return {
    "@context": CONTEXT,
    "@type": "Course",
    name: filled(name, "name"),
    description: filled(description, "description"),
    url: absoluteUrl(COURSE_PATH),
    provider: typid(),
    isAccessibleForFree: true,
    inLanguage: LANGUAGE,
  };
}

/**
 * An object as text that is safe inside a <script> element. Every "<" is
 * written as the JSON escape \u003c, so no value can spell "</script" and end
 * the script early, or open an HTML comment. A JSON reader gets the same text back.
 */
export function serializeJsonLd(data: JsonLdObject): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
