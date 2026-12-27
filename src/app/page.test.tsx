// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SITE_URL } from "@/features/guides/site";
import Home, { metadata } from "./page";

// Only what the page adds around the typing test is under test; the test itself leaves a mark.
vi.mock("@/features/test", async () => {
  const { createElement } = await import("react");
  return { TestPage: () => createElement("div", { "data-part": "typing-test" }) };
});

const html = renderToStaticMarkup(<Home />);
const page = new DOMParser().parseFromString(`<!doctype html><body>${html}</body>`, "text/html");
const scripts = [...page.querySelectorAll('script[type="application/ld+json"]')];

/** The words of every field name in an object and in the objects inside it: "reviewCount" -> "review", "count". */
function fieldWords(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(fieldWords);
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([name, inner]) => [
    ...name.split(/(?=[A-Z])/).map((word) => word.toLowerCase()),
    ...fieldWords(inner),
  ]);
}

describe("the home page", () => {
  it("still shows the typing test", () => {
    expect(page.querySelectorAll('[data-part="typing-test"]')).toHaveLength(1);
  });

  it("tells search engines that Typid is a free educational web application", () => {
    expect(scripts).toHaveLength(1);
    expect(JSON.parse(scripts[0].textContent ?? "")).toStrictEqual({
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Typid",
      url: `${SITE_URL}/`,
      description: metadata.description,
      applicationCategory: "EducationalApplication",
      operatingSystem: "Any",
      offers: { "@type": "Offer", price: "0" },
      isAccessibleForFree: true,
    });
  });

  it("describes itself there in the words of its own description", () => {
    expect(metadata.description).toMatch(/^Take a free typing test/);
    expect(html).toContain('"description":"Take a free typing test');
  });

  it("claims no rating, no review and no date", () => {
    const words = fieldWords(JSON.parse(scripts[0].textContent ?? ""));
    // "operatingSystem" is there, and it is no rating.
    expect(words).toContain("operating");
    for (const claim of ["rating", "ratings", "review", "reviews", "date"]) expect(words).not.toContain(claim);
  });
});
