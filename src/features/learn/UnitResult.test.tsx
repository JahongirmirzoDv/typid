// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { unitMeta } from "@/content/curriculum";
import { buildUnit } from "@/content/curriculum/build";
import {
  UnitResult,
  openedFrom,
  openedFromToday,
  unitFromAssignmentHref,
  unitFromTodayHref,
  type UnitResultProps,
} from "./UnitResult";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const UNIT = buildUnit("home-fj");
const NEXT = unitMeta("home-dk")!;

let host: HTMLDivElement;
let root: Root;

function show(props: Partial<UnitResultProps>) {
  act(() =>
    root.render(
      <UnitResult unit={UNIT} stars={3} passed accuracy={100} wpm={null} xp={10} knowledge={{}} next={NEXT} onAgain={() => {}} {...props} />,
    ),
  );
}
/** The buttons and links under the result, in order: [name, where it leads (null for a button)]. */
const actions = () =>
  [...host.querySelectorAll<HTMLElement>("a, button")].map((el) => [el.textContent?.trim(), el.getAttribute("href")] as const);
const named = (name: string) => [...host.querySelectorAll<HTMLElement>("a, button")].find((el) => el.textContent?.trim() === name);
const isMain = (name: string) => named(name)?.className.includes("bg-main") ?? false;

beforeEach(() => {
  vi.useFakeTimers();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("UnitResult: where to go next", () => {
  it("offers the next unit, another go and the course when the unit was opened from the course", () => {
    show({});
    expect(actions()).toEqual([
      [`Continue to ${NEXT.title}`, `/learn/${NEXT.id}/`],
      ["Practise again", null],
      ["Back to the course", "/learn/"],
    ]);
    expect(isMain(`Continue to ${NEXT.title}`)).toBe(true);
  });

  it("leads back to today's session first when a learned unit was opened from it", () => {
    show({ from: "today" });
    expect(actions()).toEqual([
      ["Back to today's session", "/today/"],
      [`Continue to ${NEXT.title}`, `/learn/${NEXT.id}/`],
      ["Practise again", null],
    ]);
    expect(isMain("Back to today's session")).toBe(true);
    expect(isMain(`Continue to ${NEXT.title}`)).toBe(false);
  });

  it("puts the keyboard on the way back to the session", () => {
    show({ from: "today" });
    act(() => void vi.advanceTimersByTime(600));
    expect(document.activeElement).toBe(named("Back to today's session"));
  });

  it("keeps another go first when the unit is not learned yet, with the session as the way back", () => {
    show({ from: "today", passed: false, stars: 0 });
    expect(actions()).toEqual([
      [`Continue to ${NEXT.title}`, `/learn/${NEXT.id}/`],
      ["Practise again", null],
      ["Back to today's session", "/today/"],
    ]);
    expect(isMain("Practise again")).toBe(true);
    expect(isMain("Back to today's session")).toBe(false);
  });

  it("still leads back to the session after the last unit of the course", () => {
    show({ from: "today", next: null });
    expect(actions()).toEqual([
      ["Back to today's session", "/today/"],
      ["Practise again", null],
    ]);
  });
});

describe("UnitResult: a unit opened from a teacher's assignment", () => {
  it("leads back to the assignment first when the unit is learned", () => {
    show({ from: "assignment" });
    expect(actions()).toEqual([
      ["Back to your assignment", "/assignment/"],
      [`Continue to ${NEXT.title}`, `/learn/${NEXT.id}/`],
      ["Practise again", null],
    ]);
    expect(isMain("Back to your assignment")).toBe(true);
    act(() => void vi.advanceTimersByTime(600));
    expect(document.activeElement).toBe(named("Back to your assignment"));
  });

  it("keeps another go first when the unit is not learned yet", () => {
    show({ from: "assignment", passed: false, stars: 0 });
    expect(actions().map(([name]) => name)).toEqual([`Continue to ${NEXT.title}`, "Practise again", "Back to your assignment"]);
    expect(isMain("Practise again")).toBe(true);
  });
});

describe("the mark on the assignment's link to a unit", () => {
  it("is read back from the address of the unit page", () => {
    const href = unitFromAssignmentHref("home-fj");
    expect(href).toBe("/learn/home-fj/?from=assignment");
    expect(openedFrom(new URL(href, "http://typid.test").search)).toBe("assignment");
    expect(openedFrom(new URL(unitFromTodayHref("home-fj"), "http://typid.test").search)).toBe("today");
  });

  it("is nothing for any other address", () => {
    for (const search of ["", "?from=", "?from=course", "?from=assignments", "?from=constructor"]) expect(openedFrom(search), search).toBeNull();
    expect(openedFromToday("?from=assignment")).toBe(false);
  });
});

describe("the mark on the session's link to a unit", () => {
  it("is read back from the address of the unit page", () => {
    const href = unitFromTodayHref("home-fj");
    expect(href).toBe("/learn/home-fj/?from=today");
    expect(openedFromToday(new URL(href, "http://typid.test").search)).toBe(true);
  });

  it("is not seen in an address without it", () => {
    expect(openedFromToday("")).toBe(false);
    expect(openedFromToday("?from=course")).toBe(false);
    expect(openedFromToday("?from=todayish")).toBe(false);
    expect(openedFromToday("?mode=words&from=today")).toBe(true);
  });
});

describe("UnitResult: the accuracy shown", () => {
  /** The figures on the result that are a percentage and nothing else. */
  const percentages = () =>
    [...host.querySelectorAll("*")].filter((el) => el.children.length === 0 && /^\d+%$/.test(el.textContent ?? "")).map((el) => el.textContent);

  it("never shows the 90% a unit needed when the typing fell just short of it", () => {
    // 184 right of 205 is 89.76%: not learned, so it must not read as the 90% that would have passed.
    show({ passed: false, stars: 0, accuracy: (184 / 205) * 100 });
    expect(percentages()).toEqual(["89%"]);
  });

  it("never shows the figure of a star that was not reached", () => {
    // 181 of 185 keys are 97.84%: two stars, and "Three stars need 98% accuracy." stands above the number.
    show({ passed: true, stars: 2, accuracy: 97.84 });
    expect(percentages()).toEqual(["97%"]);
    show({ passed: true, stars: 3, accuracy: 98 });
    expect(percentages()).toEqual(["98%"]);
  });

  it("rounds down as well when a unit is not learned for another reason", () => {
    show({ passed: false, stars: 0, accuracy: 93.6 });
    expect(percentages()).toEqual(["93%"]);
  });

  it("puts the way on above the new keys, where a small window still shows it", () => {
    show({ passed: true, stars: 2, accuracy: 97 });
    const order = [...host.querySelectorAll("a, button, h3")].map((el) => el.textContent ?? "");
    expect(order.findIndex((s) => s.includes("Practise again"))).toBeLessThan(order.findIndex((s) => s.includes("Your new key")));
  });
});
