import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as barrel from "./index";

const HERE = dirname(fileURLToPath(import.meta.url));

/** The files only the review page at /dev/editor/ is made of. Their text is not for learners. */
const REVIEW_ONLY = ["EditorDevPage.tsx", "samples.ts"];

/** The file a relative import names, or null when there is none by that name. */
function fileFor(from: string, specifier: string): string | null {
  const base = resolve(dirname(from), specifier);
  return [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts")].find((path) => /\.tsx?$/.test(path) && existsSync(path)) ?? null;
}

/**
 * Every file of this folder that `entry` pulls in, itself included: what a
 * bundler puts in the same script as `entry`, used or not.
 */
function pulledIn(entry: string): string[] {
  const seen = new Set<string>([entry]);
  for (const file of seen) {
    const source = readFileSync(file, "utf8");
    for (const [, specifier] of source.matchAll(/(?:from|import)\s+"(\.{1,2}\/[^"]+)"/g)) {
      const next = fileFor(file, specifier);
      if (next) seen.add(next);
    }
  }
  return [...seen].map((file) => relative(HERE, file)).sort();
}

describe("what the lessons import from the practice editor", () => {
  it("has the editor and the helpers the lessons use", () => {
    expect(typeof barrel.EditorExercise).toBe("function");
    expect(typeof barrel.matchesGoal).toBe("function");
    expect(typeof barrel.formatKeys).toBe("function");
  });

  it("leaves out the review page and its sample tasks", () => {
    expect(Object.keys(barrel)).not.toContain("EditorDevPage");
    expect(Object.keys(barrel)).not.toContain("SAMPLE_EDITOR_TASKS");
  });

  it("pulls in no file that only the review page is made of", () => {
    const files = pulledIn(join(HERE, "index.ts"));
    // The walk does find its way around the folder.
    expect(files).toContain("EditorExercise.tsx");
    expect(files).toContain("keys.ts");
    expect(files.filter((file) => REVIEW_ONLY.includes(file))).toEqual([]);
  });

  it("is where the review page gets the editor, not the other way round", () => {
    const files = pulledIn(join(HERE, "EditorDevPage.tsx"));
    for (const file of [...REVIEW_ONLY, "EditorExercise.tsx"]) expect(files).toContain(file);
  });
});
