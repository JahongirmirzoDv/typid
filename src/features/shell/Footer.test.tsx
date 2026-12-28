// @vitest-environment jsdom
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Footer } from "./Footer";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

let path = "/";
vi.mock("next/navigation", () => ({ usePathname: () => path }));

describe("Footer", () => {
  beforeEach(() => {
    path = "/";
  });

  it("leads teachers to their page, on every page of the site", () => {
    const page = new DOMParser().parseFromString(renderToStaticMarkup(<Footer />), "text/html");
    const links = [...page.querySelectorAll('nav[aria-label="Footer"] a')].map((a) => [a.textContent, a.getAttribute("href")]);
    expect(links).toContainEqual(["For teachers", "/teacher/"]);
  });

  it("names the keys that work on the page it stands on", () => {
    const words = () => new DOMParser().parseFromString(renderToStaticMarkup(<Footer />), "text/html").querySelector("footer p")?.textContent;
    expect(words()).toBe("tab then enter restarts · esc opens the command palette");
    // In the Vim box Esc is a command of Vim.
    path = "/vim/vim-first-win/";
    expect(words()).toBe("ctrl shift p opens the command palette");
  });
});
