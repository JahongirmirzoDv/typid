import { describe, expect, it } from "vitest";
import { ADDRESS_FORM, deriveKeys, formatCode, newCode, parseCode } from "./code";
import { OPEN_LIMIT, openBox, sealBox } from "./box";

describe("the sync code", () => {
  it("is 24 letters and digits that are hard to mix up, in groups of four", async () => {
    const code = await newCode();
    expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{24}$/);
    expect(formatCode(code)).toMatch(/^(?:[0-9A-Z]{4}-){5}[0-9A-Z]{4}$/);
    expect(await parseCode(formatCode(code))).toEqual({ ok: true, code });
  });

  it("is a new one every time", async () => {
    const codes = await Promise.all(Array.from({ length: 50 }, newCode));
    expect(new Set(codes).size).toBe(50);
  });

  it("can be typed the way people type: small letters, spaces, no dashes, O for 0 and l for 1", async () => {
    const code = await newCode();
    const sloppy = ` ${formatCode(code).toLowerCase().replace(/-/g, "  ").replace(/0/g, "o").replace(/1/g, "l")}\n`;
    expect(await parseCode(sloppy)).toEqual({ ok: true, code });
  });

  it("notices a wrong letter, two letters swapped, and a piece missing", async () => {
    const code = await newCode();
    for (let i = 0; i < 24; i++) {
      const wrong = code.slice(0, i) + (code[i] === "7" ? "8" : "7") + code.slice(i + 1);
      expect(await parseCode(wrong), `letter ${i + 1}`).toEqual({ ok: false, reason: "typo" });
    }
    const at = [...code].findIndex((ch, i) => i < 23 && ch !== code[i + 1]);
    const swapped = code.slice(0, at) + code[at + 1] + code[at] + code.slice(at + 2);
    expect(await parseCode(swapped)).toEqual({ ok: false, reason: "typo" });
    for (const short of ["", "ABCD", code.slice(1), `${code}0`]) expect(await parseCode(short)).toEqual({ ok: false, reason: "length" });
  });
});

describe("what the code turns into", () => {
  const CODE = "0123456789ABCDEFGHJK0000";

  it("is the same address and key every time, and another one for another code", async () => {
    const [a, again, b] = await Promise.all([deriveKeys(CODE), deriveKeys(CODE), deriveKeys(`1${CODE.slice(1)}`)]);
    expect(a.address).toMatch(ADDRESS_FORM);
    expect(again.address).toBe(a.address);
    expect(b.address).not.toBe(a.address);
    // Pinned: a change here would cut every learner off from their copy.
    expect(a.address).toMatchInlineSnapshot(`"25CH_W_FEVfyS_WmsC6Tl6goQfNF0qShDVqZGd2fecQ"`);
  });

  it("gives an address that does not give the code away", async () => {
    const { address, key } = await deriveKeys(CODE);
    expect(address).not.toContain(CODE.slice(0, 6));
    // The key cannot be read back out, not even by a script on the page.
    expect(key.extractable).toBe(false);
  });
});

describe("the sealed copy", () => {
  const value = { app: "typid-sync", text: "ёжик 🎹", list: Array.from({ length: 500 }, (_, i) => ({ id: `r${i}`, wpm: 50 + (i % 9) })) };

  it("opens with the same code, on another device", async () => {
    const code = await newCode();
    const sealed = await sealBox((await deriveKeys(code)).key, value);
    expect(sealed).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(await openBox((await deriveKeys(code)).key, sealed)).toEqual(value);
  });

  it("is smaller than what is in it, shows none of it, and is never the same twice", async () => {
    const { key } = await deriveKeys(await newCode());
    const [one, two] = [await sealBox(key, value), await sealBox(key, value)];
    expect(one.length).toBeLessThan(JSON.stringify(value).length / 3);
    expect(atob(one.replace(/-/g, "+").replace(/_/g, "/"))).not.toContain("typid-sync");
    expect(one).not.toBe(two);
  });

  it("stops opening a box that turns out to be enormous", async () => {
    const { key } = await deriveKeys(await newCode());
    // A few kilobytes that open to more than any learner's progress.
    const bomb = await sealBox(key, "x".repeat(OPEN_LIMIT + 1));
    expect(bomb.length).toBeLessThan(200_000);
    await expect(openBox(key, bomb)).rejects.toThrow(/too large/);
  });

  it("does not open with another code, or when one letter of it was changed", async () => {
    const { key } = await deriveKeys(await newCode());
    const sealed = await sealBox(key, value);
    await expect(openBox((await deriveKeys(await newCode())).key, sealed)).rejects.toThrow();
    for (const at of [0, 2, 10, 40, sealed.length - 3]) {
      const changed = sealed.slice(0, at) + (sealed[at] === "A" ? "B" : "A") + sealed.slice(at + 1);
      await expect(openBox(key, changed), `letter ${at}`).rejects.toThrow();
    }
    for (const nothing of ["", "AAAA", "not a box!"]) await expect(openBox(key, nothing)).rejects.toThrow();
  });
});
