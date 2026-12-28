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

  it("npm run deploy tests first, stops when a test fails, and looks at the site at the end", () => {
    // "&&" goes on only when the step before it ended well.
    expect(scripts.check).toBe("npm run typecheck && npm run lint && npm test");
    expect(scripts.deploy.split(" && ")).toEqual([
      "npm run check",
      "npm run build",
      "wrangler d1 migrations apply typid-sync --remote",
      "wrangler deploy",
      "npm run check-live -- --published",
    ]);
    expect(scripts["check-live"]).toBe("node scripts/check-live.mjs");
    expect(existsSync(fileURLToPath(new URL("scripts/check-live.mjs", ROOT)))).toBe(true);
  });
});
