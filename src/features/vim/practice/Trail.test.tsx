// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Trail } from "./Trail";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;

/** Letters are 10 wide and lines 30 high. */
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  Range.prototype.getBoundingClientRect = function () {
    const row = this.startContainer.parentElement!.closest<HTMLElement>(".vb-row")!;
    return new DOMRect(10 * this.startOffset, 30 * Number(row.dataset.n), 10, 20);
  };
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  delete (Range.prototype as Partial<Range>).getBoundingClientRect;
  vi.restoreAllMocks();
});

const show = (stops: { keys: string; at: { line: number; col: number } }[]) =>
  act(() =>
    root.render(
      <div>
        <div className="vb-text">
          {["one two three", "four"].map((line, n) => (
            <div key={line} className="vb-row" data-n={n}>
              <span className="vb-code">{line}</span>
            </div>
          ))}
        </div>
        <Trail from={{ line: 0, col: 0 }} stops={stops} first={0} />
      </div>,
    ),
  );
const pills = () => [...host.querySelectorAll("[data-trail] > span")].map((el) => el.textContent);

it("names each part of the way at its end, and follows when the way changes", () => {
  show([
    { keys: "w", at: { line: 0, col: 4 } },
    { keys: "/f<CR>", at: { line: 1, col: 0 } },
  ]);
  expect(pills()).toEqual(["w", "/f Enter"]);
  expect(host.querySelectorAll("[data-trail] path")).toHaveLength(2);
  show([{ keys: "j", at: { line: 1, col: 0 } }]);
  expect(pills()).toEqual(["j"]);
});

it("draws nothing for a place that is out of sight", () => {
  show([{ keys: "G", at: { line: 9, col: 0 } }]);
  expect(pills()).toEqual([]);
});
