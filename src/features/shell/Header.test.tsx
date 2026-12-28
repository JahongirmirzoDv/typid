// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Header } from "./Header";

let pathname = "/";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
// The streak and level readout reads saved progress; the menu is what is under test here.
vi.mock("@/features/motivation/HeaderStatus", () => ({ HeaderStatus: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

function show(path: string) {
  pathname = path;
  act(() => root.render(<Header />));
}
const links = () => [...host.querySelectorAll<HTMLAnchorElement>('nav[aria-label="Main"] a')];
const link = (href: string) => links().find((a) => a.getAttribute("href") === href);

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("Header", () => {
  it("has a link to today's session", () => {
    show("/");
    expect(link("/today/")?.textContent).toContain("Today");
  });

  it("marks Today as the page you are on, and nothing else", () => {
    show("/today/");
    expect(link("/today/")?.getAttribute("aria-current")).toBe("page");
    expect(links().filter((a) => a.hasAttribute("aria-current"))).toHaveLength(1);
  });

  it("keeps Learn marked inside a unit, and Test only on the home page", () => {
    show("/learn/home-fj/");
    expect(link("/learn/")?.getAttribute("aria-current")).toBe("page");
    expect(link("/")?.hasAttribute("aria-current")).toBe(false);
    expect(link("/today/")?.hasAttribute("aria-current")).toBe(false);
  });

  it("has the Vim course, marked on all of its pages and nowhere else", () => {
    show("/vim/commands/");
    expect(link("/vim/")?.textContent).toContain("Vim");
    expect(link("/vim/")?.getAttribute("aria-current")).toBe("page");
    expect(links().filter((a) => a.hasAttribute("aria-current"))).toHaveLength(1);
  });

  it("says the name of every page once for a screen reader, whichever width it has", () => {
    show("/");
    for (const a of links()) {
      const [shown, spoken] = [...a.querySelectorAll("span")].map((s) => s.className);
      // Where the word can be seen from, the spoken one is gone.
      expect(shown.match(/(\w+):inline/)?.[1]).toBe(spoken.match(/(\w+):hidden/)?.[1]);
    }
  });
});
