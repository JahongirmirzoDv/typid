/**
 * Helpers for the step components' tests: a page to render into, a learner's
 * context that remembers what a step reported, and key presses sent the way a
 * browser sends them. Only tests import this file.
 */
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { buildUnit } from "@/content/curriculum/build";
import type { Step } from "@/content/curriculum/types";
import { qwerty } from "@/content/layouts";
import type { Layout } from "@/content/types";
import type { KeyKnowledge } from "@/engine/mastery";
import type { KnowledgeEvent, KnowledgeRecorder } from "../knowledge";
import type { StepContext } from "./shared";

export interface Stage {
  host: HTMLDivElement;
  show(node: ReactNode): void;
  text(): string;
  close(): void;
}

/** A page to render into. Call `close` when the test is over. */
export function openStage(): Stage {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom has no media queries; the pictures ask whether motion is reduced.
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;

  const host = document.createElement("div");
  document.body.append(host);
  const root: Root = createRoot(host);
  return {
    host,
    show: (node) => act(() => root.render(node)),
    text: () => host.textContent ?? "",
    close: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

export interface Learner {
  ctx: StepContext;
  /** Every knowledge event the step recorded, in order. */
  events: KnowledgeEvent[];
  /** Every timed-review answer the step gave, in order. */
  reviews: { key: string; correct: boolean }[];
}

/** A learner doing one unit, on a US QWERTY keyboard and with nothing saved unless told otherwise. */
export function learner(unitId: string, knowledge: Record<string, KeyKnowledge> = {}, layout: Layout = qwerty): Learner {
  const events: KnowledgeEvent[] = [];
  const reviews: Learner["reviews"] = [];
  const recorder = { add: (event: KnowledgeEvent) => void events.push(event), pending: 0, flush: async () => [] };
  const ctx: StepContext = {
    unit: buildUnit(unitId, layout),
    layout,
    shape: "ansi",
    legends: "pc",
    sixFinger: "right",
    emulate: false,
    recorder: recorder as unknown as KnowledgeRecorder,
    review: (key, correct) => void reviews.push({ key, correct }),
    knowledge,
    knowledgeReady: true,
    speed: false,
  };
  return { ctx, events, reviews };
}

/** The first step of a unit with this title. */
export function stepTitled<S extends Step>(ctx: StepContext, title: string): S {
  const step = ctx.unit.steps.find((s) => s.title === title);
  if (!step) throw new Error(`${ctx.unit.id} has no step called "${title}"`);
  return step as S;
}

function send(target: EventTarget, event: Event): void {
  act(() => {
    target.dispatchEvent(event);
  });
}

export interface KeyInit {
  /** The physical key: "KeyF", "Slash", "ShiftLeft". */
  code: string;
  /** What the key prints or is called: "f", "?", "Shift". */
  key: string;
  shiftKey?: boolean;
  repeat?: boolean;
}

export function keyDown(target: EventTarget, init: KeyInit): void {
  send(target, new KeyboardEvent("keydown", { ...init, bubbles: true, cancelable: true }));
}

export function keyUp(target: EventTarget, init: KeyInit): void {
  send(target, new KeyboardEvent("keyup", { ...init, bubbles: true, cancelable: true }));
}

const SHIFT_CODE = { left: "ShiftLeft", right: "ShiftRight" } as const;

/**
 * One press of a key somewhere on the page, with a Shift key held around it
 * when `shift` names one: Shift down, the key down and up, Shift up.
 */
export function press(target: EventTarget, key: Omit<KeyInit, "shiftKey">, shift?: "left" | "right"): void {
  const held = shift !== undefined;
  if (shift) keyDown(target, { code: SHIFT_CODE[shift], key: "Shift", shiftKey: true });
  keyDown(target, { ...key, shiftKey: held });
  keyUp(target, { ...key, shiftKey: held });
  if (shift) keyUp(target, { code: SHIFT_CODE[shift], key: "Shift", shiftKey: false });
}

/** The hidden field a typing step listens on. */
export function typingField(stage: Stage): HTMLTextAreaElement {
  const field = stage.host.querySelector("textarea");
  if (!field) throw new Error("There is no typing area on the page.");
  return field;
}

/**
 * Types one character into a typing step the way a browser reports it: the
 * key goes down (with Shift held when `shift` names one), the character
 * arrives, the keys come up.
 */
export function typeKey(field: HTMLTextAreaElement, ch: string, code: string, shift?: "left" | "right"): void {
  const held = shift !== undefined;
  if (shift) keyDown(field, { code: SHIFT_CODE[shift], key: "Shift", shiftKey: true });
  keyDown(field, { code, key: ch, shiftKey: held });
  send(field, new InputEvent("beforeinput", { inputType: "insertText", data: ch, bubbles: true, cancelable: true }));
  keyUp(field, { code, key: ch, shiftKey: held });
  if (shift) keyUp(field, { code: SHIFT_CODE[shift], key: "Shift", shiftKey: false });
}

export function backspace(field: HTMLTextAreaElement): void {
  keyDown(field, { code: "Backspace", key: "Backspace" });
  send(field, new InputEvent("beforeinput", { inputType: "deleteContentBackward", bubbles: true, cancelable: true }));
  keyUp(field, { code: "Backspace", key: "Backspace" });
}

/** The codes of the keys the keyboard picture lights as "press this next". */
export function litKeys(stage: Stage): string[] {
  return [...stage.host.querySelectorAll<HTMLElement>("[data-code]")]
    .filter((el) => el.classList.contains("bg-main"))
    .map((el) => el.dataset.code ?? "");
}

/** The lines of feedback on the page that are not empty. */
export function notices(stage: Stage): string[] {
  return [...stage.host.querySelectorAll("[aria-live='polite']")].map((el) => el.textContent ?? "").filter((t) => t !== "");
}
