import type { MetadataRoute } from "next";
import * as curriculum from "@/content/curriculum";
import { sitemapEntries } from "@/features/guides/site";

// A static export has no server: the file is written once, at build time.
export const dynamic = "force-static";

/**
 * /sitemap.xml: every static route, every guide, every unit of the course,
 * every practice mode, every recall exercise and every game. Only the units
 * are handed over here; `sitemapEntries` takes the other lists from their
 * own catalogs. Pages under /dev/ stay out.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  // Read through the module object so that this file still builds, with no units, if the course list is missing.
  const units = (curriculum as unknown as { UNIT_LIST?: readonly { id: string }[] }).UNIT_LIST ?? [];
  return sitemapEntries(units.map((unit) => unit.id));
}
