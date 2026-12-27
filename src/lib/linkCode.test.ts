import { describe, expect, it } from "vitest";
import { MAX_LINK_CODE, cleanLabel, decodeLink, encodeLink } from "./linkCode";

describe("encodeLink and decodeLink", () => {
  it("give back what went in, whatever letters it holds", () => {
    const value = { t: "Class 4B: “home row” – ёжик 🎹", u: ["home-fj", "home-dk"], n: 3 };
    expect(decodeLink(encodeLink(value))).toEqual({ ok: true, value });
  });

  it("read the part of an address after #, with or without the #", () => {
    const code = encodeLink([1, 2]);
    expect(decodeLink(`#${code}`)).toEqual({ ok: true, value: [1, 2] });
    expect(decodeLink(`  #${code}\n`)).toEqual({ ok: true, value: [1, 2] });
  });

  it("use only letters that survive in a link: no +, /, = or %", () => {
    // Bytes 0xfb 0xff give + and / in ordinary base64.
    for (const text of ["ûÿþ>>>???", "~~~~~", "ÿÿÿÿ"]) expect(encodeLink(text)).toMatch(/^1\.[A-Za-z0-9_-]+$/);
  });

  it("say that there is no code when the address has none", () => {
    for (const nothing of ["", "#", "   "]) expect(decodeLink(nothing)).toEqual({ ok: false, reason: "empty" });
  });

  it("say that a link is damaged when it was cut short, changed or made up", () => {
    const code = encodeLink({ title: "A long enough title to cut" });
    for (const bad of [code.slice(0, -5), code.replace(/^1\./, ""), "1.", "1.%%%", "1.!!!!", "hello", "#section-2", "1.aGVsbG8"]) {
      expect(decodeLink(bad), bad).toEqual({ ok: false, reason: "damaged" });
    }
  });

  it("say when a link comes from a newer version of the site", () => {
    expect(decodeLink(encodeLink({}).replace(/^1\./, "2."))).toEqual({ ok: false, reason: "newer" });
  });

  it("do not work through a link that is far too long", () => {
    expect(decodeLink(`1.${"A".repeat(MAX_LINK_CODE)}`)).toEqual({ ok: false, reason: "damaged" });
    expect(() => encodeLink("x".repeat(MAX_LINK_CODE))).toThrow(/too long/);
  });

  it("refuse bytes that are not text", () => {
    // 0xff 0xfe is not UTF-8.
    expect(decodeLink("1.__4")).toEqual({ ok: false, reason: "damaged" });
  });
});

describe("cleanLabel", () => {
  it("keeps an ordinary name as it is", () => {
    expect(cleanLabel("Zoë O’Brien-Šmíd", 40)).toBe("Zoë O’Brien-Šmíd");
  });

  it("makes one line of it, with single spaces and none at the ends", () => {
    expect(cleanLabel("  Class\t4B \n\n home   row ", 40)).toBe("Class 4B home row");
  });

  it("takes out characters that cannot be seen or that turn text around", () => {
    // Right-to-left override, zero-width space, a control character, a byte-order mark.
    expect(cleanLabel("Sam\u202egnp.exe\u200b\u0007\ufeff", 40)).toBe("Samgnp.exe");
  });

  it("cuts to a number of characters, never through the middle of one", () => {
    expect(cleanLabel("🎹🎹🎹🎹", 3)).toBe("🎹🎹🎹");
    expect(cleanLabel("abc def", 4)).toBe("abc");
  });

  it("is empty for a name in which nothing can be seen", () => {
    // Hangul fillers, joiners, a blank braille cell, a variation selector: they take up room or none, and show nothing.
    for (const blank of ["\u3164\u3164", "\u115f\u1160", "\uffa0", "\u200d", "\u200c \u200d", "\u2800", "\ufe0f"]) expect(cleanLabel(blank, 20), JSON.stringify(blank)).toBe("");
    // Joiners inside a name that can be seen belong to it.
    expect(cleanLabel("👩\u200d🏫", 20)).toBe("👩\u200d🏫");
  });

  it("is empty for anything that is not text", () => {
    for (const value of [undefined, null, 5, {}, ["a"]]) expect(cleanLabel(value, 10)).toBe("");
  });
});
