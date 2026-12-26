import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { EditorDevPage } from "@/features/editor-sim/EditorDevPage";
import Page from "./page";

describe("the review page for the practice editor", () => {
  it("shows the review page", () => {
    expect(Page().type).toBe(EditorDevPage);
  });

  it("imports it from its own file, so the lessons' script never holds it", () => {
    const source = readFileSync(fileURLToPath(new URL("./page.tsx", import.meta.url)), "utf8");
    expect(source).toContain('from "@/features/editor-sim/EditorDevPage"');
    expect(source).not.toMatch(/from "@\/features\/editor-sim"/);
  });
});
