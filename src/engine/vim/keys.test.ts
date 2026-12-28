import { describe, expect, it } from "vitest";
import { formatKeys, isTextKey, parseKeys } from "./keys";

describe("keys written as text", () => {
  it("reads plain characters one by one, spaces and letters from other languages too", () => {
    expect(parseKeys("ci\"a é😀")).toEqual(["c", "i", "\"", "a", " ", "é", "😀"]);
  });

  it("reads named keys", () => {
    expect(parseKeys("ix<Esc>")).toEqual(["i", "x", "<Esc>"]);
    expect(parseKeys("/the<CR>n")).toEqual(["/", "t", "h", "e", "<CR>", "n"]);
    expect(parseKeys("<C-v>jI")).toEqual(["<C-v>", "j", "I"]);
  });

  it("gives every key one name: Ctrl with a small letter, Ctrl-[ is Esc, Ctrl-m is Enter, Ctrl-h is Backspace", () => {
    expect(parseKeys("<C-R><c-r><C-[><C-m><esc><cr><Enter><Return><space><bs><C-h>")).toEqual([
      "<C-r>", "<C-r>", "<Esc>", "<CR>", "<Esc>", "<CR>", "<CR>", "<CR>", " ", "<BS>", "<BS>",
    ]);
  });

  it("reads <lt> as the character <, and a < that starts no name as itself", () => {
    expect(parseKeys("f<lt>x")).toEqual(["f", "<", "x"]);
    expect(parseKeys("<<")).toEqual(["<", "<"]);
    expect(parseKeys("i<b><Esc>")).toEqual(["i", "<", "b", ">", "<Esc>"]);
  });

  it("writes keys so that reading them gives the same keys", () => {
    for (const keys of [["<", "<"], ["c", "i", "<"], ["i", "<", "E", "s", "c", ">", "<Esc>"], ["f", "<", "C", "-", "v", ">"], [" ", "<C-a>", "<CR>"]]) {
      expect(parseKeys(formatKeys(keys))).toEqual(keys);
    }
    expect(formatKeys(["<", "<"])).toBe("<<");
    expect(formatKeys(["i", "<", "E", "s", "c", ">"])).toBe("i<lt>Esc>");
  });

  it("tells typed characters from named keys", () => {
    expect(["a", "<", " ", "é", "😀"].every(isTextKey)).toBe(true);
    expect(["<Esc>", "<C-r>", "<CR>", "<Tab>"].some(isTextKey)).toBe(false);
  });
});
