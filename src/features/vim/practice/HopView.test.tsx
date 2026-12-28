// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HopView } from "./HopView";
import { TestPage } from "./testPage";

let page: TestPage;
beforeEach(async () => {
  page = await TestPage.fresh();
  const usable = new Set(["hjkl", "word-moves"]);
  const round = { start: "▮red car\nblue boat", targets: [{ line: 1, col: 0 }, { line: 1, col: 5 }] };
  page.show(<HopView round={round} usable={usable} onHop={() => {}} onNote={() => {}} onEnd={() => {}} />);
});
afterEach(() => page.close());

const live = () => page.host.querySelector(".vb [role=status]")!.textContent!.replace("\u00a0", "");

it("says where to go, and then where the cursor is", () => {
  expect(live()).toBe("Go to line 2, b in “blue”. The cursor is on line 1, r in “red”.");
  page.type("j");
  expect(live()).toBe("There. You took 1 key. The short way takes 1 key. Go to line 2, b in “boat”.");
});

it("moves a low window to the next ring when it is out of sight, once", async () => {
  const scrollBy = vi.fn();
  vi.stubGlobal("scrollBy", scrollBy);
  vi.stubGlobal("innerHeight", 360);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const [top, bottom] = this.classList.contains("vb-ring") ? [405, 425] : [100, 120];
    return { top, bottom, height: 0 } as DOMRect;
  });
  page.type("j");
  expect(scrollBy.mock.calls).toEqual([[{ top: 425 + 16 - 360, behavior: "instant" }]]);
  // The same ring does not pull the page again. The box takes keys after a short rest.
  await new Promise((done) => setTimeout(done, 300));
  page.type("l");
  expect(live()).toBe("l");
  expect(scrollBy).toHaveBeenCalledTimes(1);
  vi.unstubAllGlobals();
});

it("says the keys of a way that was asked for", () => {
  page.click("Show me a way");
  expect(live()).toBe("One way: j.");
});
