// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { Look } from "./picture";
import { TextSurface } from "./surface";

const LINES = ["one two", "three", "four"];
const at = (line: number, col: number, more: Partial<Look> = {}): Look => ({ lines: LINES, top: 0, height: 20, cursor: { line, col, shape: "block" }, ...more });

function make() {
  const host = document.createElement("div");
  return { host, surface: new TextSurface(host) };
}
const texts = (host: HTMLElement) => [...host.querySelectorAll(".vb-code")].map((el) => el.textContent);
const cursor = (host: HTMLElement) => host.querySelector(".vb-block")?.textContent;

describe("TextSurface", () => {
  it("draws the text with its numbers and the cursor", () => {
    const { host, surface } = make();
    surface.draw(at(0, 4));
    expect(texts(host)).toEqual(LINES);
    expect([...host.querySelectorAll(".vb-num")].map((el) => el.textContent)).toEqual(["1", "2", "3"]);
    expect(cursor(host)).toBe("t");
  });

  it("numbers only texts of two lines or more", () => {
    const { host, surface } = make();
    surface.draw(at(0, 0, { lines: ["one"] }));
    expect(host.querySelector(".vb-num")?.textContent).toBe("");
    surface.draw(at(0, 0, { lines: ["one", "two"] }));
    expect(host.querySelector(".vb-num")?.textContent).toBe("1");
  });

  it("touches only the lines that changed", () => {
    const { host, surface } = make();
    expect(surface.draw(at(0, 0))).toBe(3);
    expect(surface.draw(at(0, 0))).toBe(0);
    const third = host.querySelectorAll(".vb-code")[2].firstChild;
    expect(surface.draw(at(0, 1))).toBe(1);
    expect(surface.draw(at(1, 0))).toBe(2);
    expect(host.querySelectorAll(".vb-code")[2].firstChild).toBe(third);
    expect(cursor(host)).toBe("t");
  });

  it("draws the dot for a space too many, and takes it away again", () => {
    const { host, surface } = make();
    surface.draw(at(0, 0, { lines: ["one", "two "] }));
    expect(surface.draw(at(0, 0, { lines: ["one", "two "], spaces: [{ line: 1, col: 3, n: 1, at: "end" }] }))).toBe(1);
    expect(texts(host)).toEqual(["one", "two·"]);
    surface.draw(at(0, 0, { lines: ["one", "two "] }));
    expect(texts(host)).toEqual(["one", "two "]);
  });

  it("drops lines that are gone and adds new ones", () => {
    const { host, surface } = make();
    surface.draw(at(0, 0));
    surface.draw(at(0, 0, { lines: ["one two"] }));
    expect(texts(host)).toEqual(["one two"]);
    surface.draw(at(0, 0, { lines: ["a", "b", "c", "d"] }));
    expect(texts(host)).toEqual(["a", "b", "c", "d"]);
  });

  it("shows the window of a longer text", () => {
    const { host, surface } = make();
    const lines = Array.from({ length: 100 }, (_, i) => `line ${i + 1}`);
    surface.draw(at(30, 0, { lines, top: 25, height: 20 }));
    expect(texts(host)).toHaveLength(20);
    expect(texts(host)[0]).toBe("line 26");
    expect(host.querySelector(".vb-num")?.textContent).toBe("26");
  });

  it("says when a text starts or ends outside the window", () => {
    const { host, surface } = make();
    const lines = Array.from({ length: 50 }, (_, i) => `line ${i + 1}`);
    surface.draw(at(0, 0, { lines, top: 0 }));
    expect([host.dataset.above, host.dataset.below]).toEqual(["false", "true"]);
    surface.draw(at(49, 0, { lines, top: 30 }));
    expect([host.dataset.above, host.dataset.below]).toEqual(["true", "false"]);
  });

  it("asks for the matches of a line once", () => {
    const { surface } = make();
    let asked = 0;
    const matches = (line: string): [number, number][] => {
      asked++;
      return line === "three" ? [[0, 2]] : [];
    };
    surface.draw(at(0, 0, { matches }));
    surface.draw(at(0, 1, { matches }));
    expect(asked).toBe(3);
  });
});
