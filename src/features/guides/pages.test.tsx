/**
 * What the about, privacy and credits pages say, checked against what the site
 * really does. These pages make promises, so a promise the code does not keep
 * is a defect, the same as a wrong number.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CREDITS } from "@/content/credits";
import { AboutPage } from "./AboutPage";
import { CreditsPage } from "./CreditsPage";
import { PrivacyPage } from "./PrivacyPage";
import { SOFTWARE_CREDITS } from "./software";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const ENTITIES: Record<string, string> = { "&amp;": "&", "&quot;": '"', "&#x27;": "'", "&lt;": "<", "&gt;": ">" };

/** The words of a piece of HTML, as a reader sees them: no tags, single spaces. */
function wordsOf(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&(?:amp|quot|#x27|lt|gt);/g, (entity) => ENTITIES[entity])
    .replace(/\s+/g, " ")
    .trim();
}

/** The words of a page. */
function textOf(page: ReactElement): string {
  return wordsOf(renderToStaticMarkup(page));
}

/** The words of each list item of a page. */
function itemsOf(page: ReactElement): string[] {
  return [...renderToStaticMarkup(page).matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => wordsOf(m[1]));
}

describe("AboutPage", () => {
  const text = textOf(<AboutPage />);

  it("names the two checks on finger use that Typid makes", () => {
    expect(text).toContain("which Shift key you pressed");
    expect(text).toContain("pick the right finger in a quiz");
  });

  it("does not say Typid notices a hand that has drifted", () => {
    // No lesson step looks at which wrong key was pressed to tell that a hand has slid sideways: a wrong key
    // only gets "That was K. Look for F." Put the claim back only together with a check that does it.
    expect(text).not.toMatch(/drift/i);
    expect(text).toContain("and whether you can pick the right finger in a quiz. The rest is up to you.");
  });

  it("counts the icons and the software among the things that were not made for Typid", () => {
    expect(text).toMatch(/the icons and the software[^.]*come from openly licensed sources/);
  });
});

describe("PrivacyPage", () => {
  const text = textOf(<PrivacyPage />);
  const items = itemsOf(<PrivacyPage />);

  it("does not say a name is never asked for: the certificate page has a box for one", () => {
    expect(text).not.toMatch(/never asked for a name/);
    expect(text).not.toMatch(/asks nobody for personal information/);
    expect(text).toContain("No accounts. You never have to give a name, an email address or a password.");
  });

  it("counts the name on a certificate among the things local storage holds", () => {
    // `certificateName` is part of the progress store, which is kept in local storage.
    const localStorage = items.find((item) => item.startsWith("Local storage"));
    expect(localStorage).toMatch(/the name on your certificate, if you add one/);
  });

  it("tells a child that the name box can stay empty", () => {
    expect(text).toContain("A child can use every part of the site without giving a name.");
    expect(text).toMatch(/certificate has a box for a name\. It can stay empty/);
  });

  it("names every kind of source the credits page links to", () => {
    expect(text).toMatch(/the sources of the word lists, the books, the typefaces, the icons and the software/);
  });
});

describe("SOFTWARE_CREDITS", () => {
  const root = path.resolve(import.meta.dirname, "../../..");
  const readJson = (file: string) => JSON.parse(readFileSync(path.join(root, file), "utf8"));

  /** How the licence of a package is written out in the table, by the short name its package.json gives. */
  const LICENCE_NAMES: Record<string, string> = {
    MIT: "MIT License",
    ISC: "ISC License",
    "Apache-2.0": "Apache License 2.0",
  };

  /**
   * Every package whose code reaches the visitor: all of `dependencies`, and Tailwind CSS, a build tool whose
   * base styles are copied into the site's stylesheet.
   */
  const shipped = [...Object.keys(readJson("package.json").dependencies as Record<string, string>), "tailwindcss"];

  it("credits every package the site ships, under the licence the package itself names", () => {
    // dexie, lucide-react, next, react, react-dom, zustand, and tailwindcss: seven packages.
    expect(shipped).toHaveLength(7);
    for (const name of shipped) {
      const credit = SOFTWARE_CREDITS.find((c) => c.packages.includes(name));
      expect(credit, `no credit for ${name}`).toBeDefined();
      const licence = LICENCE_NAMES[readJson(`node_modules/${name}/package.json`).license as string];
      expect(licence, `a licence this test does not know, for ${name}`).toBeDefined();
      expect(credit?.licence.startsWith(licence), `${name} is under the ${licence}`).toBe(true);
    }
  });

  it("credits nothing the site does not ship", () => {
    for (const credit of SOFTWARE_CREDITS) {
      for (const name of credit.packages) expect(shipped).toContain(name);
    }
  });

  it("gives each one an author and a link, and no title twice", () => {
    for (const credit of SOFTWARE_CREDITS) {
      expect(credit.by).not.toBe("");
      expect(credit.url).toMatch(/^https:\/\//);
    }
    const titles = [...CREDITS, ...SOFTWARE_CREDITS].map((c) => `${c.what}:${c.title}`);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it("says that some Lucide icons come from Feather, which has a licence of its own", () => {
    // node_modules/lucide-react/LICENSE: ISC, then "The MIT License (MIT) (for the icons listed above)".
    const lucide = SOFTWARE_CREDITS.find((c) => c.packages.includes("lucide-react"));
    expect(lucide?.by).toContain("Cole Bemis");
    expect(lucide?.licence).toContain("MIT License");
  });
});

describe("CreditsPage", () => {
  const html = renderToStaticMarkup(<CreditsPage />);
  const text = wordsOf(html);

  it("has a row for every content source and every piece of software", () => {
    // 20 content sources (1 word list, 12 books, 7 typefaces) and 6 pieces of software.
    expect(CREDITS).toHaveLength(20);
    expect(SOFTWARE_CREDITS).toHaveLength(6);
    expect(html.match(/<tr /g)).toHaveLength(1 + 20 + 6);
    for (const credit of [...CREDITS, ...SOFTWARE_CREDITS]) {
      expect(text).toContain(credit.title);
      expect(text).toContain(credit.licence);
      expect(html).toContain(`href="${credit.url}"`);
    }
  });

  it("does not promise more than the table holds", () => {
    expect(text).not.toMatch(/every one of them/);
    expect(text).toContain("This page lists them, with each licence and what was changed.");
  });

  it("says the icons and the software are other people's work", () => {
    expect(text).toMatch(/the icons and the software[^.]*come from other people's work/);
  });
});
