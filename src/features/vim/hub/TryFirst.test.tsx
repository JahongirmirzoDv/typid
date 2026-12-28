// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TestPage } from "../practice/testPage";
import { TryFirst } from "./TryFirst";

let page: TestPage;
beforeEach(async () => {
  page = await TestPage.fresh();
});
afterEach(() => page.close());

/** Its text from `top` to `bottom`, over a status line of 80 px, in a window that is 768 px high. */
function open(top: number, bottom: number) {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return (this.classList.contains("vb-status") ? { height: 80 } : this.matches(".vb, .vb-code") ? { top, bottom } : { top, bottom: top + 24 }) as unknown as DOMRect;
  });
  page.show(<TryFirst live={false} />);
  expect(document.activeElement).toBe(document.body);
  page.show(<TryFirst live />);
}

it("takes the keys at once when its text can be seen", () => {
  open(600, 688);
  expect(document.activeElement).toBe(page.field);
});

it("leaves the keys to the page when its last lines would be under the status line, but the first letter counts", () => {
  open(600, 689);
  expect(document.activeElement).toBe(document.body);
  page.type("ciwblue<Esc>");
  expect(document.activeElement).toBe(page.field);
  expect(page.lines[0]).toBe("Paint the door blue.");
});

it("only brings the learner to a text that was not in sight", () => {
  open(780, 868);
  page.press("x");
  expect(document.activeElement).toBe(page.field);
  expect(page.lines[0]).toBe("Paint the door yellow.");
});

it("says what to do after a wrong turn, and keeps the keys readable", () => {
  open(600, 688);
  const caps = () => [...page.host.querySelectorAll<HTMLElement>("kbd[data-turn]")].map((el) => el.dataset.turn);
  page.type("ciw");
  expect(caps()).toEqual(["done", "done", "done", "next", "later"]);
  page.type("<CR>blue<Esc>");
  expect(page.text).toContain("Not quite. Press Start again.");
  expect(caps()).toEqual(["plain", "plain", "plain", "plain", "plain"]);
  page.click("Start again");
  expect(page.text).not.toContain("Not quite");
  page.type("ciwblue<Esc>j.j.");
  expect(page.text).toContain("Three changes, and you typed the word once.");
});

it("does not take the Enter that leads to the box for one in it", () => {
  open(600, 689);
  page.press("<CR>");
  expect(document.activeElement).toBe(page.field);
  page.type("ciwblue<Esc>");
  expect(page.lines[0]).toBe("Paint the door blue.");
});

it("takes the keys over from the link in the menu that led here", () => {
  // The menu stays when the page changes, and its link keeps the focus.
  window.history.replaceState(null, "", "/vim/");
  const link = document.createElement("a");
  link.href = "/vim";
  page.host.before(link);
  link.focus();
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ top: 0, bottom: 0, height: 0 } as DOMRect);
  page.show(<TryFirst live />);
  expect(document.activeElement).toBe(page.field);
  link.remove();
});

it("does not take the focus away from something else", () => {
  const link = document.createElement("a");
  link.href = "/learn/";
  page.host.before(link);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ top: 0, bottom: 0, height: 0 } as DOMRect);
  link.focus();
  page.show(<TryFirst live />);
  expect(document.activeElement).toBe(link);
  link.remove();
});
