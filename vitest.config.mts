import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  test: {
    // Engine and content tests are pure logic and run in Node.
    // A test that needs the DOM opts in with `// @vitest-environment jsdom`.
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "scripts/**/*.test.ts", "worker/**/*.test.ts"],
    exclude: ["node_modules", ".next", "out", "e2e"],
  },
});
