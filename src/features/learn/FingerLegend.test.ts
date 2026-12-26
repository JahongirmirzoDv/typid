import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (path: string) => readFileSync(resolve(HERE, path), "utf8");

/** The file a relative import names, or null when there is none by that name. */
function fileFor(from: string, specifier: string): string | null {
  const base = resolve(dirname(from), specifier);
  return [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts")].find((path) => /\.tsx?$/.test(path) && existsSync(path)) ?? null;
}

/** Every file of this folder that `entry` pulls in, itself included: what a bundler puts in the same script, used or not. */
function pulledIn(entry: string): string[] {
  const seen = new Set<string>([resolve(HERE, entry)]);
  for (const file of seen) {
    for (const [, specifier] of readFileSync(file, "utf8").matchAll(/(?:from|import)\s+"(\.{1,2}\/[^"]+)"/g)) {
      const next = fileFor(file, specifier);
      if (next) seen.add(next);
    }
  }
  return [...seen].map((file) => relative(HERE, file)).sort();
}

/** Words only the review page at /dev/visuals/ shows. They are not for learners. */
const REVIEW_TEXT = /Every state of the pictures|not learned yet/;

describe("the finger legend and the review gallery", () => {
  it("keeps the gallery out of the legend's file, which lessons and recall load", () => {
    const legend = read("FingerLegend.tsx");
    expect(legend).toContain("export function FingerLegend");
    expect(legend).not.toMatch(/VisualsGallery/);
    expect(legend).not.toMatch(REVIEW_TEXT);
  });

  it("has the gallery in a file of its own, which the review page imports", () => {
    expect(read("VisualsGallery.tsx")).toContain("export function VisualsGallery");
    expect(read("../../app/dev/visuals/page.tsx")).toContain('from "@/features/learn/VisualsGallery"');
  });

  it("is not pulled in by anything the pictures' barrel exports", () => {
    expect(pulledIn("visuals.ts")).not.toContain("VisualsGallery.tsx");
    expect(pulledIn("visuals.ts")).toContain("FingerLegend.tsx");
  });
});
