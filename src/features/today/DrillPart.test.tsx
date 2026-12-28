// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computeStats } from "@/engine/stats";
import { TypingSession } from "@/engine/session";
import type { Plan, Run, RunExtras } from "@/features/practice/Runner";
import { completeRun } from "@/features/progress/complete";
import { wipeData } from "@/store/db";
import { DEFAULT_PROGRESS, useProgress } from "@/store/progress";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { DrillPart } from "./DrillPart";
import type { Drill } from "./fast";

// The runner is tested with the practice pages. Here a run is "typed" by one press.
vi.mock("@/features/practice/Runner", () => ({
  Runner: ({ plan, onDone, onNew }: { plan: Plan; onDone(run: Run, extras: RunExtras): void; onNew(): void }) => {
    const tokens = plan.parts?.flat() ?? [];
    return (
      <>
        <p data-text>{tokens.map((t) => t.text).join(" ")}</p>
        <button data-do="new" onClick={onNew} />
        <button
          data-do="finish"
          onClick={() => {
            const session = new TypingSession(tokens.slice(0, 3).map((t, i) => ({ text: t.text, sep: i < 2 ? " " : "" })));
            [...tokens.slice(0, 3).map((t) => t.text).join(" ")].forEach((ch, i) => session.input(ch, i * 150));
            const record = session.record();
            onDone({ record, stats: computeStats(record), failed: false }, { wrongShift: 0, offPad: 0 });
          }}
        />
      </>
    );
  },
}));
vi.mock("@/features/progress/complete", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/progress/complete")>()),
  completeRun: vi.fn(),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const saved = vi.mocked(completeRun);
const DAY = "2026-12-29";
const drill = (mode: string, options: Record<string, string> = {}, words = 60): Drill => ({ mode, options, minutes: 3, words, why: "It helps." });
let host: HTMLDivElement;
let root: Root;

const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));
const text = () => host.querySelector("[data-text]")?.textContent ?? "";
const press = (what: string) => act(() => host.querySelector<HTMLButtonElement>(`[data-do="${what}"]`)!.click());

async function open(id: "speed" | "steady" | "text", d: Drill, onDone = vi.fn()) {
  act(() => root.render(<DrillPart id={id} drill={d} day={DAY} onDone={onDone} onEmpty={() => {}} />));
  for (let i = 0; i < 200 && text() === ""; i++) await settle();
  expect(text()).not.toBe("");
  return onDone;
}

beforeEach(async () => {
  await wipeData();
  saved.mockReset();
  saved.mockRejectedValue(new Error("not saved in this test"));
  useSettings.setState({ ...DEFAULT_SETTINGS });
  useProgress.setState({ ...DEFAULT_PROGRESS, profile: "experienced", hydrated: true });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("DrillPart", () => {
  it("says what the drill is and why, and saves the run as the session's own, not as one of the practice page", async () => {
    const onDone = await open("steady", drill("must-correct"));
    expect(host.querySelector("h2")?.textContent).toBe("Must correct");
    expect(host.textContent).toContain("It helps.");
    press("finish");
    expect(saved).toHaveBeenCalledTimes(1);
    // The words of this kind of practice are real ones: those typed wrong are remembered.
    expect(saved.mock.calls[0][0]).toMatchObject({ kind: "practice", mode: "today-steady", info: { drill: "must-correct" }, missedWords: true });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("does not count letter groups as words", async () => {
    await open("speed", drill("bigrams"));
    press("finish");
    expect(saved.mock.calls[0][0]).toMatchObject({ mode: "today-speed", missedWords: false });
  });

  it("names the book a passage is from", async () => {
    const onDone = await open("text", drill("quotes", { length: "long" }, 0));
    press("finish");
    expect(saved.mock.calls[0][0]).toMatchObject({ mode: "today-text", info: { drill: "quotes", length: "long" } });
    expect(onDone.mock.calls[0][1].at(-1)).toMatch(/^From .+ by .+\.$/);
  });

  it("has the same text after a reload, and another one when the learner asks", async () => {
    await open("speed", drill("bigrams"));
    const first = text();
    act(() => root.unmount());
    root = createRoot(host);
    await open("speed", drill("bigrams"));
    expect(text()).toBe(first);
    press("new");
    expect(text()).not.toBe(first);
  });
});
