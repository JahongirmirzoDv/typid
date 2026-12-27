// @vitest-environment jsdom
/**
 * The structured data as a search engine meets it: inside the HTML the server
 * writes. Each page is parsed the way a browser parses it, and the scripts are
 * read back out.
 */
import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { GUIDES } from "@/content/guides";
import { GuideArticle } from "./GuideArticle";
import { GuideIndex } from "./GuideIndex";
import { StructuredData } from "./StructuredData";
import { guideArticleLd, guideBreadcrumbsLd, guideIndexBreadcrumbsLd, guideListLd } from "./jsonLd";
import { SITE_URL } from "./site";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

/** The page as a browser reads the server's HTML. No script runs. */
function parse(page: ReactElement): Document {
  return new DOMParser().parseFromString(`<!doctype html><body>${renderToStaticMarkup(page)}</body>`, "text/html");
}

/** Every JSON-LD object on a page, in page order. */
function structuredData(doc: Document): unknown[] {
  return [...doc.querySelectorAll('script[type="application/ld+json"]')].map((script) =>
    JSON.parse(script.textContent ?? ""),
  );
}

describe("StructuredData", () => {
  it("writes one script of type application/ld+json that holds the object", () => {
    const data = { "@context": "https://schema.org", "@type": "Offer", price: "0" };
    expect(renderToStaticMarkup(<StructuredData data={data} />)).toBe(
      '<script type="application/ld+json">{"@context":"https://schema.org","@type":"Offer","price":"0"}</script>',
    );
  });

  it("keeps a value that holds </script> inside the script", () => {
    const data = {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: '</script><script>document.title = "broken"</script><p id="escaped">out</p><!-- <script>',
    };
    const html = renderToStaticMarkup(
      <div>
        <StructuredData data={data} />
        <p id="after">after</p>
      </div>,
    );
    // One opening and one closing tag, both the component's own.
    expect(html.match(/<script/gi)).toHaveLength(1);
    expect(html.match(/<\/script/gi)).toHaveLength(1);

    const doc = parse(
      <div>
        <StructuredData data={data} />
        <p id="after">after</p>
      </div>,
    );
    expect(doc.querySelectorAll("script")).toHaveLength(1);
    expect(doc.getElementById("escaped")).toBeNull();
    // The paragraph after the script is still a paragraph: the script ended where it should.
    expect(doc.getElementById("after")?.textContent).toBe("after");
    expect(structuredData(doc)).toStrictEqual([data]);
  });
});

describe("GuideArticle", () => {
  const cases = GUIDES.map((guide) => [guide.slug, guide] as const);

  it.each(cases)("%s carries its Article and its trail", (_slug, guide) => {
    const doc = parse(<GuideArticle guide={guide} />);
    const data = structuredData(doc);
    expect(data).toStrictEqual([guideArticleLd(guide), guideBreadcrumbsLd(guide)]);

    // What the script says is what the page shows.
    const [article] = data as { headline: string; description: string; url: string }[];
    expect(article.headline).toBe(doc.querySelector("h1")?.textContent);
    expect(doc.querySelector("header")?.textContent).toContain(article.description);
    expect(article.url).toBe(`${SITE_URL}/guide/${guide.slug}/`);
  });
});

describe("GuideIndex", () => {
  it("carries its trail and the list of guides, in the order the page shows them", () => {
    const doc = parse(<GuideIndex />);
    const data = structuredData(doc);
    expect(data).toStrictEqual([guideIndexBreadcrumbsLd(), guideListLd()]);

    const [, list] = data as { name: string; itemListElement: { name: string; url: string }[] }[];
    expect(list.name).toBe(doc.querySelector("h1")?.textContent);
    const links = [...doc.querySelectorAll("ol a")];
    expect(links).toHaveLength(14);
    // Each entry of the list is a link on the page, with the same title and the same path.
    expect(list.itemListElement.map((item) => item.url)).toEqual(
      links.map((link) => `${SITE_URL}${link.getAttribute("href")}`),
    );
    for (const [i, link] of links.entries()) expect(link.textContent).toContain(list.itemListElement[i].name);
  });
});
