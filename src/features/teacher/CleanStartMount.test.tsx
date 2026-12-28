// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { placeKey } from "@/features/learn/scoring";
import { noteOpened, openedAssignments } from "@/features/settings/deviceNotes";
import { setValue, wipeData } from "@/store/db";
import { DEFAULT_PROGRESS, PROGRESS_KEY, useProgress } from "@/store/progress";
import { UNDER_WAY } from "./cleanStart";
import { CleanStartMount } from "./CleanStartMount";
import { PUPIL_KEY } from "./keys";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 40))));

beforeEach(async () => {
  await wipeData();
  localStorage.clear();
  useProgress.setState({ ...DEFAULT_PROGRESS, xp: 40, hydrated: true });
  root = createRoot(document.createElement("div"));
});
afterEach(() => act(() => root.unmount()));

describe("CleanStartMount", () => {
  it("brings a clean start to its end that was cut off", async () => {
    await setValue(PUPIL_KEY, { code: "1.x", at: 7 }, 7);
    localStorage.setItem(UNDER_WAY, "7");
    act(() => root.render(<CleanStartMount reload={vi.fn()} />));
    await vi.waitFor(() => expect(useProgress.getState().xp).toBe(0));
    expect(localStorage.getItem(UNDER_WAY)).toBeNull();
  });

  it("does nothing on any other page", async () => {
    act(() => root.render(<CleanStartMount reload={vi.fn()} />));
    await settle();
    expect(useProgress.getState().xp).toBe(40);
    expect(JSON.parse(localStorage.getItem(PROGRESS_KEY)!).state.xp).toBe(40);
  });

  it("loads the page again when another tab made a clean start, and forgets the lesson that is open here", async () => {
    const reload = vi.fn();
    act(() => root.render(<CleanStartMount reload={reload} />));
    window.sessionStorage.setItem(placeKey("home-fj"), "{}");
    const hear = (newValue: string | null) => window.dispatchEvent(new StorageEvent("storage", { key: UNDER_WAY, newValue }));
    // It has begun there, and may still be given up.
    hear("7");
    expect(reload).not.toHaveBeenCalled();
    hear("done");
    hear(null);
    expect(reload).toHaveBeenCalledTimes(1);
    // What a page notes on its way out goes too.
    noteOpened("week-3");
    window.dispatchEvent(new Event("pagehide"));
    expect(window.sessionStorage.getItem(placeKey("home-fj"))).toBeNull();
    // What the new learner's tab noted meanwhile stays.
    expect(openedAssignments()).toEqual(["week-3"]);
  });
});
