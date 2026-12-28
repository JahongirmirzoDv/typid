// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act, type ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UNIT_LIST } from "@/content/curriculum";
import { buildUnit } from "@/content/curriculum/build";
import { unitFor } from "@/content/curriculum/uk";
import { DEFAULT_PROGRESS, useProgress } from "@/store/progress";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { LessonPlayer } from "./LessonPlayer";
import { placeKey, storePlace } from "./scoring";
import { litKeys, notices, openStage, press, typeKey, typingField, type Stage } from "./steps/testing";
import { forgetKeyboard } from "./ukKeyboard";

vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _prefetch, ...rest }: { href: string; children: ReactNode; prefetch?: boolean }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.setAttribute("open", "");
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute("open");
  this.dispatchEvent(new Event("close"));
};

const UNIT = buildUnit("symbols-at-hash-dollar");
/** The card that introduces @, the drill after it, and their places in the unit. */
const MEET = UNIT.steps.findIndex((s) => s.kind === "meet" && s.key === "@");
const DRILL = MEET + 1;

let stage: Stage;
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  forgetKeyboard();
  window.scrollTo = () => {};
  useSettings.setState({ ...DEFAULT_SETTINGS });
  useProgress.setState({ ...DEFAULT_PROGRESS, hydrated: true });
  stage = openStage();
});
afterEach(() => stage.close());

const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 25))));
async function openAt(index: number, unit = UNIT) {
  sessionStorage.setItem(placeKey(unit.id), storePlace({ index, results: {}, runs: {} }));
  stage.show(<LessonPlayer unit={unit} />);
  await settle();
}
const question = () => document.querySelector("dialog[open]");
const button = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === name)!;
const click = (name: string) => act(async () => button(name).click());
/** What a UK keyboard sends for Shift with 2. */
const ukQuote = () => press(window, { code: "Digit2", key: '"' }, "right");

describe("a lesson for a learner with UK keys in the settings", () => {
  it("says where the marks are on a UK keyboard, and lights those keys", async () => {
    useSettings.setState({ layout: "qwerty-uk" });
    await openAt(MEET);
    expect(stage.text()).toContain("then press the ' key with your right pinky");
    expect(litKeys(stage).sort()).toEqual(["Quote", "ShiftLeft"]);

    stage.close();
    stage = openStage();
    await openAt(DRILL);
    const uk = unitFor(UNIT, "qwerty-uk").steps[DRILL];
    expect(uk.instruction).not.toBe(UNIT.steps[DRILL].instruction);
    expect(stage.text()).toContain(uk.instruction);
  });

  it("leaves the US lesson as it was", async () => {
    await openAt(DRILL);
    expect(stage.text()).not.toContain("UK keys");
    expect(stage.text()).toContain(UNIT.steps[DRILL].instruction);
    expect(document.querySelector('[data-code="IntlBackslash"]')).toBeNull();
  });

  it("does not follow the layout into the middle of a drill: the new text starts at its beginning", async () => {
    await openAt(DRILL);
    typeKey(typingField(stage), ";", "Semicolon");
    act(() => useSettings.setState({ layout: "qwerty-uk" }));
    const drill = unitFor(UNIT, "qwerty-uk").steps[DRILL];
    expect(stage.host.querySelector("[data-state]")?.getAttribute("data-state")).toBe("idle");
    // ' is typed by the right pinky, which rests on ;. On a US keyboard @ is reached from S.
    expect(drill.kind === "type" && drill.tokens[0].text).toBe(";@;");
    expect(stage.host.querySelector("[data-state]")?.textContent).toContain(";@;");
  });
});

describe("the prerendered page of a unit", () => {
  it("never shows a sentence that is not true of a UK keyboard, because nobody knows yet who reads it", () => {
    for (const { id } of UNIT_LIST) {
      const unit = buildUnit(id);
      const first = unit.uk?.find((step) => step.id === unit.steps[0].id);
      if (!first) continue;
      expect([first.title, first.instruction], id).toEqual([unit.steps[0].title, unit.steps[0].instruction]);
      expect(renderToString(<LessonPlayer unit={unit} />), id).toContain("Getting your lesson ready");
    }
    expect(renderToString(<LessonPlayer unit={buildUnit("keyboard-tour")} />)).not.toContain("Getting your lesson ready");
  });
});

describe('"Do you have a UK keyboard?"', () => {
  it("is asked when the keys show it, and Yes goes on in the same step with the UK keys", async () => {
    await openAt(MEET);
    expect(litKeys(stage).sort()).toEqual(["Digit2", "ShiftRight"]);
    ukQuote();
    expect(notices(stage).at(-1)).toBe('That key typed " on your computer. Look for @.');
    expect(question()?.textContent).toContain("Do you have a UK keyboard?");
    // More of the same press, or a Space on its way, must not answer it.
    expect(document.activeElement?.tagName).toBe("P");

    await click("Yes, show UK keys");
    expect(question()).toBeNull();
    expect(useSettings.getState().layout).toBe("qwerty-uk");
    expect(stage.text()).toContain(`Step ${MEET + 1} of ${UNIT.steps.length}`);
    expect(litKeys(stage).sort()).toEqual(["Quote", "ShiftLeft"]);

    press(window, { code: "Quote", key: "@" }, "left");
    expect(stage.host.querySelector("[role='img'][aria-label$='presses done']")?.getAttribute("aria-label")).toMatch(/^1 of/);
  });

  it("is asked once: No is remembered on this device, and changes nothing", async () => {
    await openAt(MEET);
    ukQuote();
    await click("No");
    expect(useSettings.getState().layout).toBe("qwerty");
    ukQuote();
    expect(question()).toBeNull();

    stage.close();
    stage = openStage();
    await openAt(MEET);
    ukQuote();
    expect(question()).toBeNull();
  });

  it("takes Esc for No", async () => {
    await openAt(MEET);
    ukQuote();
    await act(async () => (question() as HTMLDialogElement).close());
    expect(useSettings.getState().layout).toBe("qwerty");
    ukQuote();
    expect(question()).toBeNull();
  });

  it("is not asked once a key has shown that the keyboard is another one", async () => {
    await openAt(MEET);
    // A German keyboard has the " on the 2 too, and ö where ; is.
    press(window, { code: "Semicolon", key: "ö" });
    ukQuote();
    expect(question()).toBeNull();
  });

  it("is not asked on another layout, nor when the site swaps the letters itself", async () => {
    useSettings.setState({ emulateLayout: true });
    await openAt(MEET);
    ukQuote();
    expect(question()).toBeNull();
    act(() => useSettings.setState({ emulateLayout: false, layout: "qwerty-uk" }));
    press(window, { code: "Quote", key: "@" }, "left");
    expect(question()).toBeNull();
  });

  it("waits until a text is typed to its end", async () => {
    await openAt(DRILL);
    typeKey(typingField(stage), '"', "Digit2", "right");
    expect(question()).toBeNull();
  });
});
