// @vitest-environment jsdom
import { act, type ReactElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { contactEmail, reportText } from "./report";

let path = "/learn/home-fj/";
vi.mock("next/navigation", () => ({ usePathname: () => path }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** An address that belongs to nobody: `.example` is kept free for tests. */
const EMAIL = "mistakes@typid.example";

/** The site as it is built with this address in `.env.production`. */
async function built(email: string | undefined) {
  vi.stubEnv("NEXT_PUBLIC_CONTACT_EMAIL", email);
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://typid.example");
  vi.resetModules();
  const { ReportMistake } = await import("./ReportMistake");
  const { Footer } = await import("@/features/shell/Footer");
  const { AboutPage } = await import("./AboutPage");
  const { PrivacyPage } = await import("./PrivacyPage");
  return { ReportMistake, Footer, AboutPage, PrivacyPage };
}

const wordsOf = (page: ReactElement) =>
  new DOMParser().parseFromString(renderToStaticMarkup(page).replace(/<\/(li|p|h2|h3|dt|dd|a|button)>/g, " $&"), "text/html").body.textContent!.replace(/\s+/g, " ");

afterEach(() => vi.unstubAllEnvs());

describe("contactEmail", () => {
  it("is nobody's until the owner gives one", () => {
    for (const none of [undefined, "", "  "]) expect(contactEmail(none)).toBeNull();
    expect(contactEmail(` ${EMAIL} `)).toBe(EMAIL);
  });

  it("stops the build when it is not an address, or would put more into the e-mail than a name", () => {
    for (const bad of ["typid", "a@b", "a@b c.example", "a@b.example?cc=c@d.example", "a@b.example,c@d.example", "Typid <a@b.example>", "a%0A@b.example"]) {
      expect(() => contactEmail(bad), bad).toThrow("NEXT_PUBLIC_CONTACT_EMAIL");
    }
  });
});

describe("reportText", () => {
  it("leaves room for what is wrong, then names the page and the day of the version", () => {
    expect(reportText("/learn/home-fj/", "29 December 2026", "https://typid.example")).toBe(
      "What is wrong?\n\n\n\nPage: https://typid.example/learn/home-fj/\nVersion of Typid: 29 December 2026\n",
    );
    expect(reportText(null, "29 December 2026")).toBe("What is wrong?\n\n\n\nVersion of Typid: 29 December 2026\n");
  });
});

describe("Report a mistake", () => {
  let host: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    path = "/learn/home-fj/";
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    delete (navigator as { clipboard?: unknown }).clipboard;
  });

  it("opens an e-mail with the address of the page and the day of the version, and nothing after # or ?", async () => {
    window.history.replaceState(null, "", "/learn/home-fj/?from=assignment#1.secret");
    const { ReportMistake } = await built(EMAIL);
    act(() => root.render(<ReportMistake builtOn="29 December 2026" />));
    const link = host.querySelector("a")!;
    expect(link.textContent).toBe("Report a mistake");
    const mail = new URL(link.href);
    expect([mail.protocol, mail.pathname]).toEqual(["mailto:", EMAIL]);
    expect(mail.searchParams.get("subject")).toBe("A mistake on Typid");
    expect(mail.searchParams.get("body")?.replaceAll("\r\n", "\n")).toBe(reportText("/learn/home-fj/", "29 December 2026", "https://typid.example"));
    // A mail program shows a plus sign as it is: spaces have to be %20.
    expect(link.href).not.toContain("+");
    expect(link.href).not.toMatch(/secret|from=/);
    window.history.replaceState(null, "", "/");
  });

  it("copies the same details, and where to send them, for people with no mail program", async () => {
    const writeText = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    const { ReportMistake } = await built(EMAIL);
    act(() => root.render(<ReportMistake builtOn="29 December 2026" />));
    const button = host.querySelector("button")!;
    expect(button.textContent).toBe("Copy the details for a report");
    await act(async () => button.click());
    expect(writeText).toHaveBeenCalledWith(`To: ${EMAIL}\n\n${reportText("/learn/home-fj/", "29 December 2026", "https://typid.example")}`);
  });

  it("says so when the browser does not allow copying", async () => {
    const { ReportMistake } = await built(EMAIL);
    const { Toaster } = await import("@/ui/toast");
    act(() => root.render([<ReportMistake key="r" builtOn="29 December 2026" />, <Toaster key="t" />]));
    await act(async () => host.querySelector("button")!.click());
    expect(host.textContent).toContain(`Copying did not work here. Write to ${EMAIL}.`);
  });

  it("shows the details on the page about Typid, so that they can be read first, and copied by hand", async () => {
    path = "/about/";
    const { AboutPage } = await built(EMAIL);
    act(() => root.render(<AboutPage />));
    const details = [...host.querySelectorAll("dl > div")].map((row) => [...row.children].map((c) => c.textContent));
    expect(details).toEqual([
      ["To", EMAIL],
      ["Page", "https://typid.example/about/"],
      ["Version of Typid", expect.stringMatching(/^\d{1,2} [A-Z][a-z]+ 20\d\d$/)],
    ]);
    const text = wordsOf(<AboutPage />);
    expect(text).toMatch(/Did you find a mistake\?/);
    expect(text).toContain("You can read and change everything in the email before you send it.");
    expect(text).toContain("If the mistake is on another page, use the link at the foot of that page.");
  });

  it("stands at the foot of every page, and on the pages about Typid and about privacy", async () => {
    const { Footer, AboutPage, PrivacyPage } = await built(EMAIL);
    for (const page of [<Footer key="f" />, <AboutPage key="a" />, <PrivacyPage key="p" />]) expect(wordsOf(page)).toContain("Report a mistake");
  });

  it("is explained on the privacy page: what such an e-mail holds", async () => {
    const { PrivacyPage } = await built(EMAIL);
    expect(wordsOf(<PrivacyPage />)).toContain(
      "It holds the address of the page you were on, the day this version of Typid was made, and what you write. " +
        "Whoever gets it also sees your email address, and your name if your mail program adds it, as with every email. " +
        "You see all of it before you send it. Typid sends nothing by itself.",
    );
  });

  it("names no page before the page is running: one file is sent for every unknown address", async () => {
    path = "/_not-found";
    const { Footer } = await built(EMAIL);
    expect(renderToStaticMarkup(<Footer />)).toContain(`mailto:${EMAIL}`);
    expect(renderToStaticMarkup(<Footer />)).not.toContain("not-found");
  });

  it("is nowhere without an address, and no sentence speaks of it", async () => {
    const { ReportMistake, Footer, AboutPage, PrivacyPage } = await built("");
    expect(renderToStaticMarkup(<ReportMistake builtOn="29 December 2026" />)).toBe("");
    for (const page of [<Footer key="f" />, <AboutPage key="a" />, <PrivacyPage key="p" />]) {
      expect(renderToStaticMarkup(page)).not.toMatch(/mailto|mistake|mail program|copy the details/i);
    }
  });
});
