// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { VimQuestion } from "@/content/vim/types";
import { QuestionView } from "../learn/QuestionView";
import { Choices } from "./Choices";
import { PredictView } from "./PredictView";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
const scrollBy = vi.fn();
const onAnswer = vi.fn();
const onNext = vi.fn();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["performance", "setTimeout", "clearTimeout"] });
  window.scrollBy = scrollBy as unknown as typeof window.scrollBy;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<Choices choices={["one", "two", "three"].map((show) => ({ show }))} answer={1} why="Because." onAnswer={onAnswer} onNext={onNext} />));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

const press = (key: string) => act(() => void document.body.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));

it("takes the first answer by its number, says which was right, and goes on with Enter", () => {
  press("3");
  press("2");
  expect(onAnswer.mock.calls).toEqual([[false]]);
  expect(host.querySelector("[role=status]")!.textContent).toBe("Not quite. Answer 2 is right.Because.");
  // An Enter that came too early still belonged to the answer.
  press("Enter");
  expect(onNext).not.toHaveBeenCalled();
  act(() => vi.advanceTimersByTime(600));
  press("Enter");
  expect(onNext).toHaveBeenCalledTimes(1);
});

it("moves the page only when the button to go on is below the screen", () => {
  const place = vi.spyOn(HTMLButtonElement.prototype, "getBoundingClientRect");
  place.mockReturnValue(new DOMRect(0, window.innerHeight + 100, 80, 36));
  press("2");
  // 100 below the edge, 36 high and 24 of room.
  expect(scrollBy.mock.calls).toEqual([[0, 160]]);
});

it("leaves the page alone when all of it can be seen", () => {
  press("2");
  expect(scrollBy).not.toHaveBeenCalled();
});

it("brings the focus to each new question, so that it is read out", () => {
  const item = { start: "a re▮d car", keys: "x", choices: ["a re▮ car", "a ▮car"], answer: 0, why: "x: one character.", skills: ["delete-char"] };
  const show = (n: number) => act(() => root.render(<PredictView key={n} item={item} onDone={() => {}} onNote={() => {}} onNext={onNext} />));
  show(1);
  expect(document.activeElement?.tagName).toBe("H2");
  expect(document.activeElement?.textContent).toContain("What is there then?");
  press("1");
  act(() => vi.advanceTimersByTime(600));
  expect(document.activeElement?.textContent).toContain("Next");
  // The button is gone with the question before.
  show(2);
  expect(document.activeElement?.tagName).toBe("H2");

  const question: VimQuestion = { ask: "What does x do?", choices: ["It deletes.", "It copies."], answer: 0, why: "x deletes.", skills: ["delete-char"] };
  act(() => root.render(<QuestionView question={question} seed="a" nextLabel="Next" onDone={() => {}} onNext={onNext} />));
  expect(document.activeElement?.textContent).toBe("What does x do?");
});

it("does not take the focus from something the learner has gone to", () => {
  const other = document.createElement("button");
  document.body.append(other);
  other.focus();
  const question: VimQuestion = { ask: "What does x do?", choices: ["It deletes.", "It copies."], answer: 0, why: "x deletes.", skills: ["delete-char"] };
  act(() => root.render(<QuestionView question={question} seed="a" nextLabel="Next" onDone={() => {}} onNext={onNext} />));
  expect(document.activeElement).toBe(other);
  other.remove();
});
