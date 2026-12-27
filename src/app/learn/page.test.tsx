// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { STAGES, UNIT_LIST } from "@/content/curriculum";
import { SITE_URL } from "@/features/guides/site";
import LearnPage, { metadata } from "./page";

// Only what the page adds around the course map is under test; the map itself leaves a mark.
vi.mock("@/features/learn/CourseMap", async () => {
  const { createElement } = await import("react");
  return { CourseMap: () => createElement("div", { "data-part": "course-map" }) };
});

const html = renderToStaticMarkup(<LearnPage />);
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

describe("the course page", () => {
  it("still shows the course map", () => {
    expect(page.querySelectorAll('[data-part="course-map"]')).toHaveLength(1);
  });

  it("tells search engines about a free course in English, given by Typid", () => {
    expect(scripts).toHaveLength(1);
    expect(JSON.parse(scripts[0].textContent ?? "")).toStrictEqual({
      "@context": "https://schema.org",
      "@type": "Course",
      name: "Learn to touch type",
      description: metadata.description,
      url: `${SITE_URL}/learn/`,
      provider: { "@type": "Organization", name: "Typid", url: `${SITE_URL}/` },
      isAccessibleForFree: true,
      inLanguage: "en",
    });
  });

  it("names the course as the page's own title does", () => {
    expect(metadata.title).toBe("Learn to touch type");
  });

  it("counts the stages and units the course really has", () => {
    // The description is now a claim to search engines too: 12 stages and 81 units, as the course lists them.
    expect([STAGES.length, UNIT_LIST.length]).toEqual([12, 81]);
    expect(metadata.description).toContain(`${STAGES.length} stages and ${UNIT_LIST.length} short units`);
  });

  it("claims no rating, no review and no date", () => {
    const words = fieldWords(JSON.parse(scripts[0].textContent ?? ""));
    expect(words).toContain("provider");
    for (const claim of ["rating", "ratings", "review", "reviews", "date"]) expect(words).not.toContain(claim);
  });
});
