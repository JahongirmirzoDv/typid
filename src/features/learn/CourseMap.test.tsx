// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UNIT_LIST } from "@/content/curriculum";
import { DEFAULT_PROGRESS, useProgress, type Progress, type UnitProgress } from "@/store/progress";
import { CourseMap } from "./CourseMap";

vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _prefetch, ...rest }: { href: string; children: ReactNode; prefetch?: boolean }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const learned: UnitProgress = { stars: 3, checkPassed: true, bestAccuracy: 100, bestWpm: 0, attempts: 1, completedAt: 1 };
const tried: UnitProgress = { stars: 0, checkPassed: false, bestAccuracy: 60, bestWpm: 0, attempts: 1, completedAt: null };
/** The first `n` units of the course, learned. */
const firstLearned = (n: number): Progress["units"] => Object.fromEntries(UNIT_LIST.slice(0, n).map((u) => [u.id, learned]));

let host: HTMLDivElement;
let root: Root;

function show(progress: Partial<Progress>, loaded = true) {
  act(() => useProgress.setState({ ...DEFAULT_PROGRESS, ...progress, hydrated: loaded }));
  act(() => root.render(<CourseMap />));
}
/** The links of the card at the top, in order. The unit cards further down sit inside the stage sections. */
const actions = () => [...host.querySelectorAll<HTMLAnchorElement>("a")].filter((a) => a.closest("section") === null);
const names = () => actions().map((a) => a.textContent?.trim());
const hrefs = () => actions().map((a) => a.getAttribute("href"));

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  act(() => useProgress.setState({ ...DEFAULT_PROGRESS, hydrated: false }));
});

describe("CourseMap: the card at the top", () => {
  it("sends someone who has not begun straight to the first unit", () => {
    show({});
    expect(names()).toEqual(["Start learning"]);
    expect(hrefs()).toEqual([`/learn/${UNIT_LIST[0].id}/`]);
  });

  it("is prerendered as a fresh start: no saved progress has loaded yet", () => {
    show({}, false);
    expect(names()).toEqual(["Start learning"]);
    expect(hrefs()).toEqual([`/learn/${UNIT_LIST[0].id}/`]);
  });

  it("sends a learner who has started to today's session, with the next unit as the second choice", () => {
    show({ units: firstLearned(1) });
    const next = UNIT_LIST[1];
    expect(names()).toEqual(["Continue today's session", `Open unit ${next.number}`]);
    expect(hrefs()).toEqual(["/today/", `/learn/${next.id}/`]);
    // The session is the main button; the unit is the quiet one beside it.
    expect(actions()[0].className).toContain("bg-main");
    expect(actions()[1].className).not.toContain("bg-main");
    expect(host.querySelector("h2")?.textContent).toContain(next.title);
  });

  it("counts a unit that was tried but not passed as a start", () => {
    show({ units: { [UNIT_LIST[0].id]: tried } });
    expect(hrefs()).toEqual(["/today/", `/learn/${UNIT_LIST[0].id}/`]);
  });

  it("still leads to today's session once every unit is learned", () => {
    show({ units: firstLearned(UNIT_LIST.length) });
    expect(host.querySelector("h2")?.textContent).toBe("You have learned every unit");
    expect(names()).toEqual(["Continue today's session", "Go to practice"]);
    expect(hrefs()).toEqual(["/today/", "/practice/"]);
  });
});

describe("CourseMap: on a phone with no keyboard", () => {
  const NEEDS = "The lessons need a real keyboard. Open them on a computer.";
  const phone = (query: string) => ({ matches: query.includes("coarse"), addEventListener() {}, removeEventListener() {} });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("says once, above everything else, what the lessons need", () => {
    vi.stubGlobal("matchMedia", phone);
    show({});
    const text = host.textContent ?? "";
    expect(text.split(NEEDS)).toHaveLength(2);
    expect(text.indexOf(NEEDS)).toBeLessThan(text.indexOf("Start here"));
    // Reading and tapping work without a keyboard, so the way in stays.
    expect(hrefs()).toEqual([`/learn/${UNIT_LIST[0].id}/`]);
  });

  it("says nothing of it on a computer", () => {
    show({});
    expect(host.textContent).not.toContain(NEEDS);
  });
});
