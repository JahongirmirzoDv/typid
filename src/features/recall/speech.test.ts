import { describe, expect, it } from "vitest";
import { PRINTABLE } from "@/content/types";
import { canSpeak, spokenName } from "./speech";

describe("spokenName", () => {
  it("says a letter as a capital, so a voice reads its name and not a word", () => {
    expect(spokenName("a")).toBe("A");
    expect(spokenName("i")).toBe("I");
  });

  it("names punctuation in words", () => {
    expect(spokenName(";")).toBe("semicolon");
    expect(spokenName(",")).toBe("comma");
    expect(spokenName(".")).toBe("dot");
    expect(spokenName("/")).toBe("slash");
    expect(spokenName("'")).toBe("apostrophe");
  });

  it("leaves digits as they are", () => {
    expect(spokenName("4")).toBe("4");
  });

  it("has something to say for every printable character", () => {
    for (const ch of PRINTABLE) {
      expect(spokenName(ch), ch).toMatch(/^[A-Za-z0-9 ]+$/);
    }
  });
});

describe("canSpeak", () => {
  it("is false where there is no speech, as in a test run", () => {
    expect(canSpeak()).toBe(false);
  });
});
