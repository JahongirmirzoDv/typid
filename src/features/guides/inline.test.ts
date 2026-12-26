import { describe, expect, it } from "vitest";
import { parseInline } from "./inline";

describe("parseInline", () => {
  it("splits text into plain runs and marked keys", () => {
    expect(parseInline("Press `Tab`, then `Enter`.")).toEqual([
      { type: "text", value: "Press " },
      { type: "key", value: "Tab" },
      { type: "text", value: ", then " },
      { type: "key", value: "Enter" },
      { type: "text", value: "." },
    ]);
  });

  it("returns one run for text with no marks", () => {
    expect(parseInline("Keep your eyes on the screen.")).toEqual([
      { type: "text", value: "Keep your eyes on the screen." },
    ]);
  });

  it("keeps the space between two keys", () => {
    expect(parseInline("`A` `S`")).toEqual([
      { type: "key", value: "A" },
      { type: "text", value: " " },
      { type: "key", value: "S" },
    ]);
  });

  it("handles a key at the very start or end", () => {
    expect(parseInline("`F` has a bump")).toEqual([
      { type: "key", value: "F" },
      { type: "text", value: " has a bump" },
    ]);
    expect(parseInline("Hold `Shift`")).toEqual([
      { type: "text", value: "Hold " },
      { type: "key", value: "Shift" },
    ]);
  });

  it("keeps symbols and spaces inside a mark as they are", () => {
    expect(parseInline("Type `(4 + 6) * 2` and `\\`.")).toEqual([
      { type: "text", value: "Type " },
      { type: "key", value: "(4 + 6) * 2" },
      { type: "text", value: " and " },
      { type: "key", value: "\\" },
      { type: "text", value: "." },
    ]);
  });

  it("leaves a mark that is never closed as plain text", () => {
    expect(parseInline("a stray ` mark")).toEqual([{ type: "text", value: "a stray ` mark" }]);
  });

  it("returns nothing for an empty string", () => {
    expect(parseInline("")).toEqual([]);
  });
});
