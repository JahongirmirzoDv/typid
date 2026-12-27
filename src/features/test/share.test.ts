import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SITE_URL } from "@/features/guides/site";
import { SHARE_TITLE, resultFigures, shareCardText, shareFileName, shareText } from "./share";

describe("resultFigures: the whole numbers a result is shown with", () => {
  it("rounds the speed to the nearest whole number", () => {
    expect(resultFigures({ wpm: 61.5, accuracy: 100 }, false).wpm).toBe(62);
    expect(resultFigures({ wpm: 61.49, accuracy: 100 }, false).wpm).toBe(61);
  });

  it("rounds accuracy down, so 99.99% is never called 100%", () => {
    expect(resultFigures({ wpm: 40, accuracy: 99.99 }, false).accuracy).toBe(99);
    expect(resultFigures({ wpm: 40, accuracy: 97 }, false).accuracy).toBe(97);
    expect(resultFigures({ wpm: 40, accuracy: 100 }, false).accuracy).toBe(100);
  });

  it("has no accuracy for zen, which has no text to check against", () => {
    expect(resultFigures({ wpm: 55.2, accuracy: 100 }, true)).toEqual({ wpm: 55, accuracy: null });
  });
});

describe("shareText: the words that go with a shared result", () => {
  it("says the speed and the accuracy, then the site's address", () => {
    expect(shareText({ wpm: 62, accuracy: 97 }, "https://typid.app")).toBe(
      "I typed 62 WPM with 97% accuracy on Typid. https://typid.app",
    );
  });

  it("uses the site's own address when given none", () => {
    expect(shareText({ wpm: 62, accuracy: 97 })).toBe(`I typed 62 WPM with 97% accuracy on Typid. ${SITE_URL}`);
  });

  it("leaves accuracy out for zen", () => {
    expect(shareText({ wpm: 48, accuracy: null }, "https://typid.app")).toBe("I typed 48 WPM on Typid. https://typid.app");
  });

  it("carries the numbers the result shows, from the same stats", () => {
    // 61.5 rounds to 62; 97.8 rounds down to 97.
    const figures = resultFigures({ wpm: 61.5, accuracy: 97.8 }, false);
    expect(shareText(figures, "https://typid.app")).toBe("I typed 62 WPM with 97% accuracy on Typid. https://typid.app");
  });
});

describe("shareCardText: what the picture says", () => {
  it("has the speed, the accuracy, the test and the site's host name", () => {
    expect(shareCardText({ wpm: 62, accuracy: 97 }, "time 30 · top 200", "https://typid.app")).toEqual({
      wpm: "62",
      accuracy: "97%",
      typeLabel: "time 30 · top 200",
      host: "typid.app",
    });
  });

  it("has no accuracy for zen", () => {
    expect(shareCardText({ wpm: 48, accuracy: null }, "zen", "https://typid.app").accuracy).toBeNull();
  });

  it("names the host without www or a path", () => {
    expect(shareCardText({ wpm: 1, accuracy: 1 }, "words 10", "https://www.example.org/typing").host).toBe("example.org");
  });
});

describe("the title and the file name", () => {
  it("say nothing personal: no name and no date", () => {
    expect(SHARE_TITLE).toBe("My typing speed on Typid");
    expect(shareFileName({ wpm: 62, accuracy: 97 })).toBe("typid-62-wpm.png");
    expect(shareFileName({ wpm: 0, accuracy: null })).toBe("typid-0-wpm.png");
  });
});

describe("what the share code loads", () => {
  const SRC = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

  function fileFor(from: string, specifier: string): string | null {
    const base = specifier.startsWith("@/") ? resolve(SRC, specifier.slice(2)) : resolve(dirname(from), specifier);
    return [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts")].find((path) => /\.tsx?$/.test(path) && existsSync(path)) ?? null;
  }

  it("takes the site's address without the text of the guides, which every result screen would download", () => {
    const seen = new Set([resolve(SRC, "features/test/share.ts")]);
    for (const file of seen) {
      // Types leave nothing behind in the browser's script.
      for (const [, specifier] of readFileSync(file, "utf8").matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from\s+"((?:@|\.{1,2})\/[^"]+)"/gm)) {
        const next = fileFor(file, specifier);
        if (next) seen.add(next);
      }
    }
    const loaded = [...seen].map((file) => relative(SRC, file));
    expect(loaded).toContain("features/guides/siteUrl.ts");
    expect(loaded.filter((file) => file.startsWith("content/") || /catalog|exercises/.test(file))).toEqual([]);
  });
});
