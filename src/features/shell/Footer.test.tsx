// @vitest-environment jsdom
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Footer } from "./Footer";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

describe("Footer", () => {
  it("leads teachers to their page, on every page of the site", () => {
    const page = new DOMParser().parseFromString(renderToStaticMarkup(<Footer />), "text/html");
    const links = [...page.querySelectorAll('nav[aria-label="Footer"] a')].map((a) => [a.textContent, a.getAttribute("href")]);
    expect(links).toContainEqual(["For teachers", "/teacher/"]);
  });
});
