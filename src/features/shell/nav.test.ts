import { describe, expect, it } from "vitest";
import { NAV } from "./nav";

describe("NAV", () => {
  it("has the daily session, straight after the course it belongs to", () => {
    const hrefs = NAV.map((n) => n.href);
    expect(hrefs).toContain("/today/");
    expect(hrefs.indexOf("/today/")).toBe(hrefs.indexOf("/learn/") + 1);
    expect(NAV.find((n) => n.href === "/today/")?.label).toBe("Today");
  });

  it("lists each page once, by a path that ends in a slash", () => {
    const hrefs = NAV.map((n) => n.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const href of hrefs) expect(href).toMatch(/^\/([a-z-]+\/)?$/);
    expect(new Set(NAV.map((n) => n.label)).size).toBe(NAV.length);
  });

  it("says in one short line what each page is for", () => {
    for (const item of NAV) {
      expect(item.about.length, item.label).toBeGreaterThan(8);
      expect(item.about.length, item.label).toBeLessThanOrEqual(48);
    }
  });
});
