// @vitest-environment jsdom
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_PROGRESS, useProgress, type UnitProgress } from "@/store/progress";
import { useCourse, type Course } from "./useCourse";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const learned: UnitProgress = { stars: 3, checkPassed: true, bestAccuracy: 98, bestWpm: 12, attempts: 1, completedAt: 5 };
const units = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, { ...learned }]));

let host: HTMLDivElement;
let root: Root;
let seen: Course[] = [];

function Page({ onCourse }: { onCourse(course: Course): void }) {
  const course = useCourse();
  useEffect(() => onCourse(course));
  return null;
}
const now = () => seen.at(-1)!;

beforeEach(() => {
  seen = [];
  useProgress.setState({ ...DEFAULT_PROGRESS, hydrated: true, profile: "new", units: units("home-fj") });
  host = document.createElement("div");
  root = createRoot(host);
  act(() => root.render(<Page onCourse={(course) => void seen.push(course)} />));
});
afterEach(() => act(() => root.unmount()));

describe("the known keys of the course", () => {
  it("stay the same list when progress is replaced and no key is new", () => {
    const before = now();
    expect(before.knownKeys).toEqual(["f", "j", " "]);
    // What a round of syncing does: every part of the progress is a new object.
    act(() => useProgress.getState().replace({ ...useProgress.getState(), xp: 500 }));
    expect(now().progress).not.toBe(before.progress);
    expect(now().knownKeys).toBe(before.knownKeys);
  });

  it("are a new list once a key was learned", () => {
    const before = now();
    act(() => useProgress.getState().replace({ ...useProgress.getState(), units: units("home-fj", "home-dk") }));
    expect(now().knownKeys).toEqual(["f", "j", "d", "k", " "]);
    expect(now().knownKeys).not.toBe(before.knownKeys);
  });

  it("follow how the learner says they type", () => {
    act(() => useProgress.getState().replace({ ...useProgress.getState(), profile: "experienced" }));
    expect(now().knownKeys).toHaveLength(27);
  });
});
