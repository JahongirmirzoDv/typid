import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as engine from "./engine";
import { useSyncStatus } from "./status";

describe("the state of syncing", () => {
  it("is a file of its own that pages can use without loading the code for syncing", () => {
    const source = readFileSync(new URL("./status.ts", import.meta.url), "utf8");
    // Types leave nothing behind in the browser.
    const loaded = [...source.matchAll(/^import (?!type\b).*?from "([^"]+)"/gm)].map((m) => m[1]);
    expect(loaded).toEqual(["zustand"]);
    expect(engine.useSyncStatus).toBe(useSyncStatus);
    for (const page of ["../stats/useStatsData.ts", "../stats/MasterySection.tsx"]) {
      expect(readFileSync(new URL(page, import.meta.url), "utf8")).toContain('from "@/features/sync/status"');
    }
  });
});
