import { readdirSync } from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { GUIDES, blockTexts } from "@/content/guides";
import { parseInline } from "./inline";

/** What a page file of this site exports, as far as its title goes. */
interface PageFile {
  metadata?: Metadata;
  generateMetadata?(props: { params: Promise<Record<string, string>> }): Promise<Metadata>;
  generateStaticParams?(): Record<string, string>[] | Promise<Record<string, string>[]>;
}

// The pages' own code is not under test, only what they say about themselves.
vi.mock("@/app/globals.css", () => ({}));

const APP = path.resolve(import.meta.dirname, "../../app");

/** The title as the browser shows it: with the site's name after it, unless the page sets the whole of it. */
function shown(title: Metadata["title"]): string | null {
  if (typeof title === "string") return `${title} · Typid`;
  return title && "absolute" in title ? title.absolute : null;
}

/** Every page of the site, with the title it gives itself. A page without one gets the title of the layout. */
async function pages(): Promise<{ path: string; title: string | null }[]> {
  const files = readdirSync(APP, { recursive: true })
    .map((file) => String(file).split(path.sep).join("/"))
    // The pages under /dev/ are taken out of the site before it is published.
    .filter((file) => /(^|\/)page\.tsx$/.test(file) && !file.startsWith("dev/"));
  const found = await Promise.all(
    files.map(async (file) => {
      const page = (await import(/* @vite-ignore */ path.join(APP, file))) as PageFile;
      const route = `/${file.replace(/page\.tsx$/, "")}`;
      const all = page.generateStaticParams ? await page.generateStaticParams() : [{}];
      return Promise.all(
        all.map(async (params) => {
          const { title } = (await page.generateMetadata?.({ params: Promise.resolve(params) })) ?? page.metadata ?? {};
          return { path: route.replace(/\[(\w+)\]/g, (_, name) => (params as Record<string, string>)[name]), title: shown(title) };
        }),
      );
    }),
  );
  return found.flat();
}

let all: Awaited<ReturnType<typeof pages>>;
beforeAll(async () => {
  all = await pages();
}, 60_000);

describe("the titles of the pages", () => {
  it("are read from every page of the site", () => {
    // 91 Vim units, 81 course units, and more than 90 others.
    expect(all.length).toBeGreaterThan(260);
    expect(new Set(all.map((page) => page.path)).size).toBe(all.length);
    expect(all).toContainEqual({ path: "/about/", title: "About · Typid" });
    expect(all).toContainEqual({ path: "/", title: "Typid — free typing test and touch-typing lessons" });
    expect(all.filter((page) => page.title === null)).toEqual([]);
  });

  it("are all different, so that a list of search results tells the pages apart", () => {
    const paths = new Map<string, string[]>();
    for (const page of all) {
      const title = page.title?.toLowerCase() ?? "";
      paths.set(title, [...(paths.get(title) ?? []), page.path]);
    }
    expect([...paths].filter(([, same]) => same.length > 1)).toEqual([]);
  });

  it("count the guides that there are", async () => {
    const { metadata } = (await import("@/app/guide/page")) as PageFile;
    expect(metadata?.description).toMatch(new RegExp(`^${GUIDES.length} short, practical guides`));
  });
});

describe("the links in the guides", () => {
  const links = GUIDES.flatMap((guide) =>
    guide.sections.flatMap((section) =>
      section.blocks.flatMap((block) =>
        blockTexts(block)
          .flatMap(parseInline)
          .flatMap((part) => (part.type === "link" ? [{ guide: guide.slug, section: section.heading, words: part.value, href: part.href }] : [])),
      ),
    ),
  );
  const from = (slug: string) => links.filter((link) => link.guide === slug).map((link) => link.href);

  it("lead to pages of the site", () => {
    const paths = all.map((page) => page.path);
    for (const { guide, href } of links) expect(paths, guide).toContain(href);
  });

  it("lead from the advice for each speed to a drill for it", () => {
    for (const speed of ["40", "60", "80", "100"]) {
      const drills = links.filter((link) => link.guide === "plateaus" && link.section.startsWith(`Around ${speed} WPM`));
      expect(drills.length, speed).toBeGreaterThanOrEqual(3);
      for (const { href } of drills) expect(href).toMatch(/^\/(practice\/.+|recall)\//);
    }
  });

  it("lead from the guide about code to code practice, and from relearning to writing without copying", () => {
    expect(from("typing-code")).toContain("/practice/code/");
    expect(from("relearning")).toContain("/practice/your-words/");
  });
});
