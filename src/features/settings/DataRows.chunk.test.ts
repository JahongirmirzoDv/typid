import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC = path.join(process.cwd(), "src");
const inSrc = (file: string) => path.relative(SRC, file);

/** What a file loads together with itself. Types leave nothing behind, and `import("…")` waits until it is asked for. */
function loads(file: string): string[] {
  const source = readFileSync(file, "utf8");
  const found = [...source.matchAll(/^(?:import|export)\s+(?!type\b)(?:[^"';]*?\sfrom\s+)?"([^"]+)"/gm)].map((m) => m[1]);
  return found.flatMap((name) => {
    if (!name.startsWith("@/") && !name.startsWith(".")) return [];
    const base = name.startsWith("@/") ? path.join(SRC, name.slice(2)) : path.resolve(path.dirname(file), name);
    return [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")]
      .filter((full) => /\.tsx?$/.test(full) && existsSync(full))
      .slice(0, 1);
  });
}

/** Every file that comes along with one of these, and the file that asked for it first. */
function reached(from: string[]): Map<string, string | null> {
  const seen = new Map<string, string | null>(from.map((file) => [file, null]));
  for (const file of seen.keys()) for (const next of loads(file)) if (!seen.has(next)) seen.set(next, file);
  return seen;
}

describe("the code for syncing", () => {
  it("comes along with no page: every page links to the settings, whose code the browser fetches ahead", () => {
    const pages = readdirSync(path.join(SRC, "app"), { recursive: true, encoding: "utf8" })
      .filter((name) => /(^|\/)(page|layout)\.tsx$/.test(name))
      .map((name) => path.join(SRC, "app", name));
    expect(pages.length).toBeGreaterThan(10);

    const files = reached(pages);
    const names = [...files.keys()].map(inSrc);
    // The walk gets there, and the light part is there.
    expect(names).toEqual(expect.arrayContaining(["features/settings/DataRows.tsx", "features/sync/status.ts", "features/sync/SyncMount.tsx"]));

    const askedFor = (name: string) => {
      const by = files.get(path.join(SRC, name));
      return by === undefined ? "nobody" : by && inSrc(by);
    };
    for (const heavy of ["engine.ts", "round.ts", "merge.ts", "remote.ts", "box.ts", "code.ts", "SyncRow.tsx"]) {
      expect(askedFor(`features/sync/${heavy}`), heavy).toBe("nobody");
    }
  });
});
