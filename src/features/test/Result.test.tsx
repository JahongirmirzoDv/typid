// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { computeStats } from "@/engine/stats";
import { session, type } from "@/engine/testing";
import { Result } from "./Result";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

function show(keys: string, text = "the cat") {
  const s = session(text);
  type(s, keys);
  const record = s.record();
  const stats = computeStats(record);
  act(() =>
    root.render(
      <Result
        run={{ record, stats, failed: false }}
        meta={{ typeLabel: "words 10", quote: null, zen: false }}
        completed={null}
        onNext={() => {}}
        onRepeat={() => {}}
        onPractise={() => {}}
      />,
    ),
  );
  return stats;
}

const tips = () => [...host.querySelectorAll('[role="tooltip"]')].map((t) => t.textContent ?? "");

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("Result", () => {
  it("explains raw speed as the engine counts it: what is left on the line, not every key pressed", () => {
    // "the cat" with two wrong letters typed and deleted on the way ("<" is Backspace):
    // 9 character keys pressed, 7 characters left on the line ("the", the space, "cat").
    // 11 keystrokes 100 ms apart last 1.0 s, so raw = 7 / 5 / (1.0 / 60) = 84.
    // Counting all 9 character keys would give 9 / 5 / (1.0 / 60) = 108.
    const stats = show("x<the y<cat");
    expect(stats.chars.correct + stats.chars.incorrect + stats.chars.extra).toBe(7);
    expect(stats.raw).toBeCloseTo(84, 5);

    const raw = tips().find((t) => t.startsWith("Raw speed"));
    expect(raw).toBe("Raw speed counts every character left on the line, right or wrong. Letters you deleted are not counted.");
    expect(tips().join(" ")).not.toContain("every key you pressed");
  });
});
