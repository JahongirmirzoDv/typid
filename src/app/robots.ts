import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/features/guides/site";

// A static export has no server: the file is written once, at build time.
export const dynamic = "force-static";

/** /robots.txt: everything may be read except the pages made for development. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/dev/" },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
