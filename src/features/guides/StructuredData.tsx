import { serializeJsonLd, type JsonLdObject } from "./jsonLd";

/**
 * Facts about a page for search engines: one script of JSON-LD. It shows
 * nothing and runs nothing. Put it in a page or a server component, so that it
 * is part of the prerendered HTML. Build `data` with the helpers in `jsonLd.ts`.
 */
export function StructuredData({ data }: { data: JsonLdObject }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />;
}
