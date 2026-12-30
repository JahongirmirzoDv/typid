// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sourceUrl, tipPlaces } from "./support";

vi.mock("next/navigation", () => ({ usePathname: () => "/support/" }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const SPONSORS = "https://github.com/sponsors/somebody";
const TAPS = "https://taps.so/somebody";
const KOFI = "https://ko-fi.com/somebody";
const SOURCE = "https://github.com/somebody/typid";

/** The pages as they are built with these lines in `.env.production`. */
async function built({ tips = "", source = "", email = "" }: { tips?: string; source?: string; email?: string }) {
  vi.stubEnv("NEXT_PUBLIC_TIP_PAGES", tips);
  vi.stubEnv("NEXT_PUBLIC_SOURCE_URL", source);
  vi.stubEnv("NEXT_PUBLIC_CONTACT_EMAIL", email);
  vi.resetModules();
  const { SupportPage } = await import("./SupportPage");
  const { AboutPage } = await import("./AboutPage");
  const { PrivacyPage } = await import("./PrivacyPage");
  const { Footer } = await import("@/features/shell/Footer");
  const { TipLink } = await import("./TipLink");
  return { SupportPage, AboutPage, PrivacyPage, Footer, TipLink };
}
const read = (page: ReactElement) => {
  const body = new DOMParser().parseFromString(renderToStaticMarkup(page).replace(/<\/(li|p|h2|h3|a)>/g, " $&"), "text/html").body;
  return { text: body.textContent!.replace(/\s+/g, " "), links: [...body.querySelectorAll("a")] };
};
const outside = (links: HTMLAnchorElement[]) => links.filter((a) => /^https?:/.test(a.getAttribute("href")!));

afterEach(() => vi.unstubAllEnvs());

describe("tipPlaces", () => {
  it("is empty until the owner gives a page", () => {
    for (const none of [undefined, "", "  "]) expect(tipPlaces(none)).toEqual([]);
  });

  it("knows what to say about the services it knows, and names any other by its address", () => {
    const places = tipPlaces(` ${SPONSORS}  ${TAPS} ${KOFI}/ https://www.tips.example/me `);
    expect(places.map((p) => [p.name, p.href])).toEqual([
      ["GitHub Sponsors", SPONSORS],
      ["taps.so", TAPS],
      ["Ko-fi", KOFI],
      ["tips.example", "https://www.tips.example/me"],
    ]);
    expect(places[0].about).toContain("GitHub account");
    expect(places[1].about).toContain("Uzcard");
    expect(places[2].about).toContain("how much");
    expect(places[3].about).toBeNull();
    // A project on GitHub is not a page for tips.
    expect(tipPlaces(SOURCE)[0].name).toBe("github.com");
  });

  it("stops the build when a link could lead to nobody's page: money would go astray", () => {
    for (const bad of ["taps.so/me", "http://taps.so/me", "https://taps.so", "https://taps.so/", "https://ko-fi.com/", "https://github.com/sponsors/", "https://me:pw@taps.so/me", "javascript:alert(1)", `${TAPS}, ${SPONSORS}`, `${TAPS} ${TAPS}`]) {
      expect(() => tipPlaces(bad), bad).toThrow("NEXT_PUBLIC_TIP_PAGES");
    }
  });
});

describe("sourceUrl", () => {
  it("is the address of the code without a slash at the end, or nothing", () => {
    expect([sourceUrl(undefined), sourceUrl(" "), sourceUrl(`${SOURCE}/ `)]).toEqual([null, null, SOURCE]);
    for (const bad of ["github.com/a/b", "http://github.com/a/b", "https://github.com/", "https://github.com/a", "https://github.com/a/b/issues", "https://codeberg.org/a/b", `${SOURCE}?tab=readme`]) {
      expect(() => sourceUrl(bad), bad).toThrow("NEXT_PUBLIC_SOURCE_URL");
    }
  });
});

describe("the page about helping Typid", () => {
  it("leads to every tip page, says that a tip changes nothing, and that young people should ask first", async () => {
    const { SupportPage } = await built({ tips: `${SPONSORS} ${TAPS}` });
    const { text, links } = read(<SupportPage />);
    expect(outside(links).map((a) => [a.getAttribute("href"), a.target, a.rel])).toEqual([
      [SPONSORS, "_blank", "noreferrer noopener"],
      [TAPS, "_blank", "noreferrer noopener"],
    ]);
    expect(text).toContain("no lesson, game or badge is kept back");
    expect(text).toContain("under 18");
    expect(text).toContain("not here");
  });

  it("speaks of no money without a tip page, and still says how to help", async () => {
    const { SupportPage, AboutPage, PrivacyPage, Footer, TipLink } = await built({ source: SOURCE });
    expect(renderToStaticMarkup(<TipLink />)).toBe("");
    for (const page of [<SupportPage key="s" />, <AboutPage key="a" />, <PrivacyPage key="p" />, <Footer key="f" />]) {
      expect(read(page).text).not.toMatch(/\btips?\b|donat|money|under 18/i);
    }
    expect(read(<SupportPage />).links.map((a) => a.getAttribute("href"))).toEqual(
      expect.arrayContaining(["/teacher/", SOURCE, `${SOURCE}/issues/new/choose`]),
    );
  });

  it("warns that a report on GitHub can be read by everybody, and speaks of the e-mail only when there is one", async () => {
    expect(read(<>{(await built({ source: SOURCE })).SupportPage()}</>).text).toContain("everybody can read what you write there");
    expect(read(<>{(await built({ email: "mistakes@typid.example" })).SupportPage()}</>).text).toContain("Report a mistake");
    const bare = read(<>{(await built({})).SupportPage()}</>);
    expect(bare.text).not.toMatch(/mistake|github|code/i);
    expect(outside(bare.links)).toEqual([]);
  });

  it("is where the button on the main page leads, not straight to a page for money: here a child reads to ask first", async () => {
    const { TipLink } = await built({ tips: `${KOFI} ${TAPS}` });
    const { text, links } = read(<TipLink />);
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/support/"]);
    expect(text).toContain("tip");
  });

  it("is linked from the foot of every page and from the page about Typid", async () => {
    const { AboutPage, Footer } = await built({});
    for (const page of [<Footer key="f" />, <AboutPage key="a" />]) {
      expect(read(page).links.map((a) => a.getAttribute("href"))).toContain("/support/");
    }
  });

  it("is explained on the privacy page: who learns what when somebody gives a tip", async () => {
    const { PrivacyPage } = await built({ tips: SPONSORS, source: SOURCE });
    const { text } = read(<PrivacyPage />);
    expect(text).toContain("You give a tip on another site, not on Typid.");
    expect(text).toContain("Typid never sees your card, and keeps no note in your browser that you gave.");
    expect(text).toContain("the code of Typid on GitHub");
    // "They are not told which page you came from."
    expect(text).toContain("not told which page you came from");
    expect(readFileSync("public/_headers", "utf8")).toContain("Referrer-Policy: no-referrer");
  });
});
