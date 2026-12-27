/**
 * The written guides and the site's plain pages (about, privacy, credits,
 * the printable chart, the 404), plus the site's address for the sitemap and
 * what the pages tell search engines about themselves.
 */
export { AboutPage } from "./AboutPage";
export { ChartPage } from "./ChartPage";
export { CreditsPage } from "./CreditsPage";
export { GuideArticle } from "./GuideArticle";
export { GuideIndex } from "./GuideIndex";
export { NotFoundPage } from "./NotFoundPage";
export { PrivacyPage } from "./PrivacyPage";
export { ProseHeading, ProseList, ProsePage, ProseSection, TextLink } from "./Prose";
export { Rich } from "./Rich";
export { StructuredData } from "./StructuredData";
export { parseInline, type InlinePart } from "./inline";
export {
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
export {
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
  type SitemapEntry,
} from "./site";
export { SOFTWARE_CREDITS, type SoftwareCredit } from "./software";
