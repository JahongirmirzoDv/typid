import type { MetadataRoute } from "next";
import * as curriculum from "@/content/curriculum";
import { sitemapEntries } from "@/features/guides/site";

// A static export has no server: the file is written once, at build time.
export const dynamic = "force-static";

/** /sitemap.xml: every static route, every guide and every unit of the course. */
export default function sitemap(): MetadataRoute.Sitemap {
  // Read through the module object so that this file still builds, with no units, if the course list is missing.
  const units = (curriculum as unknown as { UNIT_LIST?: readonly { id: string }[] }).UNIT_LIST ?? [];
  return sitemapEntries(units.map((unit) => unit.id));
}
