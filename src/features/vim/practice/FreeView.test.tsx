// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act } from "react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { FreeView } from "./FreeView";
import { FREE_TEXTS, OWN_LINES } from "./freeTexts";
import { TestPage } from "./testPage";

let page: TestPage;
let opener: Element | null = null;
beforeEach(async () => {
  page = await TestPage.fresh();
  // As a browser does it: the focus goes in with the dialog, and back to where it was at the end.
  HTMLDialogElement.prototype.showModal = function () {
    opener = document.activeElement;
    this.open = true;
    this.querySelector("textarea")?.focus();
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    (opener as HTMLElement | null)?.focus();
  };
  page.show(<FreeView met={new Set()} />);
});
afterEach(() => page.close());

const area = () => page.host.querySelector<HTMLTextAreaElement>("dialog textarea")!;
/** A click takes the focus with it, which `click()` alone does not. */
function choose(name: string) {
  act(() => page.button(name)!.focus());
  page.click(name);
}
function use(text: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area(), text);
    area().dispatchEvent(new Event("input", { bubbles: true }));
  });
  choose("Use this text");
}
const first = (n: number) => FREE_TEXTS[n].text.split("\n")[0].replace("▮", "");

it("takes keys at once after a text was used, the first, the next and the same again", () => {
  choose("My own text");
  use("one two\nthree");
  expect(document.activeElement).toBe(page.field);
  page.type("x");
  expect(page.lines).toEqual(["ne two", "three"]);

  choose("Another text");
  use("four five");
  page.type("dw");
  expect(page.lines).toEqual(["five"]);

  choose("Another text");
  choose("Use this text");
  expect(document.activeElement).toBe(page.field);
  expect(page.lines).toEqual(["four five"]);
});

it("takes keys at once after a sample was chosen", () => {
  choose(FREE_TEXTS[1].name);
  page.type("x");
  expect(page.lines[0]).toBe(first(1).slice(1));
  // The one that is there already stays as it is.
  choose(FREE_TEXTS[1].name);
  page.type("x");
  expect(page.lines[0]).toBe(first(1).slice(2));
});

it("opens with the old text selected, so that a new one takes its place", () => {
  choose("My own text");
  use("one two");
  choose("Another text");
  expect([area().value, area().selectionStart, area().selectionEnd]).toEqual(["one two", 0, 7]);
});

it("keeps what was done to a text of one's own while a sample is looked at", () => {
  choose("My own text");
  use("one two\nthree");
  page.type("wx");
  choose(FREE_TEXTS[0].name);
  page.type("x");
  choose("My own text");
  expect(page.lines).toEqual(["one wo", "three"]);
  // A look at a sample without a key in between changes nothing.
  choose(FREE_TEXTS[0].name);
  choose("My own text");
  page.type("x");
  expect(page.lines).toEqual(["one o", "three"]);

  choose("Start again");
  expect(page.lines).toEqual(["one two", "three"]);
  expect(document.activeElement).toBe(page.field);
});

it("says how much of a long text is there", () => {
  choose("My own text");
  use(Array(OWN_LINES + 1).fill("x").join("\n"));
  expect(page.text).toContain(`only its first ${OWN_LINES} lines are here`);
});
