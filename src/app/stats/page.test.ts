import { describe, expect, it } from "vitest";
import { metadata } from "./page";

describe("what search results say about the stats page", () => {
  it("is true for a learner who syncs: the numbers are not kept in this browser only", () => {
    expect(metadata.description).toContain("Your typing progress in one place");
    expect(metadata.description).not.toMatch(/\bonly in your browser|stored only/i);
    expect(metadata.description).toMatch(/Worked out in your browser\.$/);
  });
});
