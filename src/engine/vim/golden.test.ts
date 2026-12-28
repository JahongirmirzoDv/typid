import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { differences, type Golden } from "./golden.compare";

const FOLDER = new URL("./golden/", import.meta.url);

/** What real Vim did (scripts/build-vim-golden.mjs) is what the practice engine has to do. */
for (const file of readdirSync(FOLDER).filter((name) => name.endsWith(".json"))) {
  const { cases } = JSON.parse(readFileSync(new URL(file, FOLDER), "utf8")) as { cases: Golden[] };
  describe(`as Vim does: ${file.replace(".json", "")}`, () => {
    it(`${cases.length} cases`, () => {
      const failed: string[] = [];
      for (const asked of cases) {
        const wrong = differences(asked);
        if (wrong.length > 0) failed.push([`${JSON.stringify(asked.text)}  ${asked.keys}`, ...wrong.map((line) => `    ${line}`)].join("\n"));
      }
      expect(failed.length, `${failed.length} of ${cases.length} differ:\n${failed.slice(0, 20).join("\n")}`).toBe(0);
    });
  });
}
