import { describe, expect, it } from "vitest";
import { WORD_CREDITS } from "./words";

/** The licence named in `data-src/words/SOURCE.md` and the address it gives for it. */
const CC_BY_3 = "CC BY 3.0";
const CC_BY_3_URI = "https://creativecommons.org/licenses/by/3.0/";

describe("WORD_CREDITS", () => {
  it("credits the one word-list source", () => {
    expect(WORD_CREDITS).toHaveLength(1);
    expect(WORD_CREDITS[0].url).toBe("https://github.com/orgtre/google-books-ngram-frequency");
  });

  it("gives the address of the CC BY 3.0 licence beside its name", () => {
    // CC BY 3.0, section 4(a): "You must include a copy of, or the Uniform Resource Identifier (URI) for,
    // this License with every copy of the Work You Distribute". The site ships the adapted lists, and the
    // credits page prints `licence` as plain text, so the full address has to be in that text.
    const { licence } = WORD_CREDITS[0];
    expect(licence.startsWith(CC_BY_3)).toBe(true);
    expect(licence).toContain(CC_BY_3_URI);
  });

  it("says what was changed, as the licence asks for adapted work", () => {
    expect(WORD_CREDITS[0].changes).toBeTruthy();
  });
});
