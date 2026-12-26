import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = new URL("../", import.meta.url);
const scripts: Record<string, string> = JSON.parse(readFileSync(new URL("package.json", ROOT), "utf8")).scripts;

describe("package.json scripts", () => {
  it("npm start previews the built site with the project's own static server", () => {
    // `next start` refuses to run with `output: "export"`, so it cannot be the preview.
    expect(scripts.start).not.toMatch(/\bnext start\b/);
    const file = /^node (scripts\/[\w-]+\.mjs)$/.exec(scripts.start)?.[1];
    expect(file).toBe("scripts/serve-out.mjs");
    expect(existsSync(fileURLToPath(new URL(file!, ROOT)))).toBe(true);
  });

  it("npm run build stamps the service worker after every build", () => {
    expect(scripts.build).toBe("next build && node scripts/stamp-sw.mjs");
  });
});
