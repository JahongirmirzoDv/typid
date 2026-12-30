import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { licenceTexts } from "./third-party-licences.mjs";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const flat = (text: string) => text.replace(/\s+/g, " ");

describe("public/third-party-licences.txt", () => {
  const text = read("public/third-party-licences.txt");

  it("is what the script writes today: after an update of a package, run `node scripts/third-party-licences.mjs`", () => {
    expect(text).toBe(licenceTexts());
  });

  it("holds the licence of every package the site ships", () => {
    const { dependencies } = JSON.parse(read("package.json")) as { dependencies: Record<string, string> };
    // Tailwind CSS is a build tool, but its base styles are copied into the site's stylesheet.
    for (const name of [...Object.keys(dependencies), "tailwindcss"]) {
      expect(text, name).toMatch(new RegExp(`(^|[\\s,])${name}($|[\\s,])`, "m"));
    }
    // Apache 2.0 asks for the NOTICE file as well.
    expect(flat(text)).toContain(flat(read("node_modules/dexie/NOTICE")).trim());
  });

  it("holds what Next.js brings along inside its script for old browsers", () => {
    const polyfills = read("node_modules/next/dist/build/polyfills/polyfill-nomodule.js");
    const years = /copyright:"© (\d{4}-\d{4}) Denis Pushkarev/.exec(polyfills)?.[1];
    expect(text).toContain(`Copyright (c) ${years} Denis Pushkarev`);
    // Two smaller ones, known by their error messages.
    expect(polyfills).toContain("Object.assign cannot be called with null or undefined");
    expect(text).toContain("Copyright (c) Sindre Sorhus");
    expect(polyfills).toContain("Network request failed");
    expect(text).toContain("Copyright (c) 2014-2016 GitHub, Inc.");
  });

  it("names every typeface with its own copyright line", () => {
    const fonts = [...read("src/app/fonts.ts").matchAll(/^import \{([^}]*)\} from "next\/font\/google"/gm)].flatMap(([, names]) => names.split(",").map((name) => name.trim().replaceAll("_", " ")).filter(Boolean));
    expect(fonts).toHaveLength(7);
    for (const font of fonts) expect(text).toMatch(new RegExp(`^${font}: Copyright .*https://`, "m"));
    expect(text).toContain("SIL OPEN FONT LICENSE Version 1.1");
  });

  it("is plain ASCII: the host sends .txt files without saying which characters they use", () => {
    expect([...text].filter((c) => c > "~")).toEqual([]);
  });
});
