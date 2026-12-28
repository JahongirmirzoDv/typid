"use client";

import { useEffect, useRef, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import type { Step, Unit } from "@/content/curriculum/types";
import {
  codeToChar,
  fingerLabel,
  instructionFor,
  instructionForCode,
  keyName,
  locate,
  reachForCode,
  shiftSideFor,
  type ShiftSide,
} from "@/content/keyboard";
import {
  CLUSTER_KEY_BY_CODE,
  EXTRA_KEY,
  KEY_BY_CODE,
  NAV_KEYS,
  NUMPAD_KEYS,
  ROW_ORDER,
  SIX_KEY_ALTERNATE_FINGER,
  fingerOfCode,
  keyOn,
} from "@/content/keys";
import type { Finger, Layout } from "@/content/types";
import type { KeyKnowledge } from "@/engine/mastery";
import type { Token } from "@/engine/types";
import type { FinishedRun } from "@/features/typing";
import { DEFAULT_ROWS, FUNCTION_ROW_GAP, KEYBOARD_WIDTH } from "../keyboard-geometry";
import type { KnowledgeRecorder } from "../knowledge";
import css from "../lesson.module.css";
import type { StepResult } from "../scoring";
import { SIX_CODE } from "../six-finger";
import { Hands, KeyboardVisual, NumpadVisual } from "../visuals";

/**
 * Pieces every step of the lesson player shares: what a step is given and
 * hands back, how a key named by the curriculum maps to a physical key, and
 * the small pictures and controls the steps are built from.
 */

// ---------------------------------------------------------------- contract

/** Everything a step needs to know about the learner and the unit it belongs to. */
export interface StepContext {
  unit: Unit;
  layout: Layout;
  shape: "ansi" | "iso";
  legends: "mac" | "pc";
  /** Which index finger the learner uses for 6. */
  sixFinger: "left" | "right";
  /** True when the learner types this layout on a keyboard the system treats as QWERTY. */
  emulate: boolean;
  recorder: KnowledgeRecorder;
  /** Records a timed-review answer for a key. Repeating the same answer in one sitting counts once. */
  review(key: string, correct: boolean): void;
  /** Saved knowledge by key, for hint fading. */
  knowledge: Readonly<Record<string, KeyKnowledge>>;
  knowledgeReady: boolean;
  /** Show speed as well as accuracy (from the Fluency stage on). */
  speed: boolean;
}

/** What a step hands back when it is finished. */
export interface StepOutcome {
  result: StepResult;
  /** The finished run of a step with typing in it, saved when the unit ends. */
  run?: FinishedRun;
}

export interface StepProps<S extends Step> {
  step: S;
  ctx: StepContext;
  /** Call when the step is finished. A later call replaces the earlier outcome. */
  onDone(outcome: StepOutcome): void;
}

/** The result of a step that measures nothing: it is simply done. */
export function unmeasured(step: Pick<Step, "id" | "kind">): StepResult {
  return { id: step.id, kind: step.kind, scored: false, correct: 0, total: 0, wpm: null, passed: true };
}

// ----------------------------------------------------------- reduced motion

/** Add to anything that moves or fades, so it holds still for learners who ask for less motion. */
export const CALM =
  "motion-reduce:transition-none motion-reduce:animate-none [html[data-motion=reduce]_&]:transition-none [html[data-motion=reduce]_&]:animate-none";

// -------------------------------------------------------------------- keys

/** Which picture a key is drawn on. */
export type Board = "main" | "nav" | "numpad";

const NAV_CODES: ReadonlySet<string> = new Set(NAV_KEYS.map((k) => k.code));

/** Number-pad key for a character typed on it; Enter is its tall key. */
const NUMPAD_BY_CHAR: ReadonlyMap<string, string> = new Map<string, string>([
  ...NUMPAD_KEYS.filter((k) => k.label.length === 1).map((k) => [k.label, k.code] as const),
  ["\n", "NumpadEnter"],
]);

export function boardOf(code: string): Board {
  if (KEY_BY_CODE.has(code) || code === EXTRA_KEY.code) return "main";
  return NAV_CODES.has(code) ? "nav" : "numpad";
}

/** True when the code is a function-row key, which the keyboard picture leaves out by default. */
export function inFunctionRow(code: string): boolean {
  return KEY_BY_CODE.get(code)?.row === "function";
}

/** A key the curriculum names (a character, or a key code), resolved to the physical keyboard. */
export interface Target {
  /** The key as the curriculum names it. */
  key: string;
  /**
   * The name its knowledge is saved under: the curriculum's name, or the key
   * code for a number-pad key, which shares its character with the number row.
   */
  stored: string;
  code: string;
  board: Board;
  /** The Shift key to hold with it, when the character needs one. */
  shiftCode: "ShiftLeft" | "ShiftRight" | null;
  /** The finger to show for it. */
  finger: Finger | null;
  /** Every finger that counts as a right answer (either thumb for the space bar). */
  fingers: readonly Finger[];
  /** What to call it in a sentence: "E", "?", "Left Shift", "4 on the number pad". */
  name: string;
  /** What to write on a keycap: the same, but just "4" for a number-pad key. */
  cap: string;
  /** The one-line teaching instruction. */
  instruction: string;
  /** Where it is from its finger's home key: "up from D". Empty when there is nothing to say. */
  reach: string;
  /** True when a press is checked by physical key instead of by the character it types. */
  byCode: boolean;
}

function fingersOf(code: string, sixFinger: "left" | "right"): Finger[] {
  if (code === "Space") return ["right-thumb", "left-thumb"];
  if (code === SIX_CODE && sixFinger === "left") return [SIX_KEY_ALTERNATE_FINGER];
  const finger = fingerOfCode(code);
  return finger ? [finger] : [];
}

function charName(ch: string): string {
  if (ch === " ") return "Space";
  if (ch === "\n") return "Enter";
  return /^[a-z]$/.test(ch) ? ch.toUpperCase() : ch;
}

/**
 * Resolves a curriculum key for this learner, or null when their keyboard
 * layout cannot type it. The finger, the Shift key, the reach and the
 * instruction all follow the learner's finger for 6: that key, and the ^
 * above it, are taught from F with the right Shift when it is the left one.
 */
export function targetOf(ctx: Pick<StepContext, "layout" | "sixFinger" | "unit">, key: string): Target | null {
  const { layout, sixFinger } = ctx;

  const isCode = key.length > 1 && (keyOn(layout, key) !== undefined || CLUSTER_KEY_BY_CODE.has(key));
  const padCode = ctx.unit.stage === "numpad" ? NUMPAD_BY_CHAR.get(key) : undefined;
  if (isCode || padCode) {
    const code = padCode ?? key;
    const board = boardOf(code);
    const fingers = fingersOf(code, sixFinger);
    const name = keyName(layout, code);
    return {
      key,
      stored: code,
      code,
      board,
      shiftCode: null,
      finger: fingers[0] ?? null,
      fingers,
      name,
      cap: board === "numpad" ? (CLUSTER_KEY_BY_CODE.get(code)?.label ?? name) : name,
      instruction: instructionForCode(layout, code, sixFinger),
      reach: reachForCode(layout, code, sixFinger).text,
      byCode: true,
    };
  }

  const loc = locate(layout, key);
  if (!loc) return null;
  const side = shiftSideFor(layout, key, sixFinger);
  const fingers = fingersOf(loc.key.code, sixFinger);
  return {
    key,
    stored: key,
    code: loc.key.code,
    board: "main",
    shiftCode: side === null ? null : side === "left" ? "ShiftLeft" : "ShiftRight",
    finger: fingers[0] ?? null,
    fingers,
    name: charName(key),
    cap: charName(key),
    instruction: instructionFor(layout, key, sixFinger),
    reach: reachForCode(layout, loc.key.code, sixFinger).text,
    byCode: false,
  };
}

/** The name knowledge of a curriculum key is saved under for this learner: see `Target.stored`. */
export function storedAs(ctx: Pick<StepContext, "layout" | "sixFinger" | "unit">, key: string): string {
  return targetOf(ctx, key)?.stored ?? key;
}

/**
 * A step's instruction as this learner should read it. The course text is
 * written for QWERTY with the right index finger on 6. The card that
 * introduces a key says where it is on the learner's own layout, for the
 * finger they use. For a learner who uses the left index finger for 6, the
 * reach drills for 6 and the ^ above it say so too.
 */
export function instructionOf(step: Step, ctx: Pick<StepContext, "layout" | "sixFinger" | "unit">): string {
  if (step.kind === "meet") return targetOf(ctx, step.key)?.instruction ?? step.instruction;
  if (ctx.sixFinger !== "left" || step.kind !== "type" || step.purpose !== "reach") return step.instruction;
  const target = step.focus[0] === undefined ? null : targetOf(ctx, step.focus[0]);
  if (!target || target.code !== SIX_CODE) return step.instruction;

  const side = shiftSideOfTarget(target);
  if (side !== null) {
    // The drill for ^ is typed the same way; only the Shift key it names is the other one.
    const written = shiftSideFor(ctx.layout, target.key);
    return written === null ? step.instruction : step.instruction.replace(`the ${written} Shift`, `the ${side} Shift`);
  }
  const home = reachForCode(ctx.layout, target.code, ctx.sixFinger).homeChar ?? "";
  const group = step.tokens[0]?.text ?? target.name;
  const finger = target.finger ? fingerLabel(target.finger) : "finger";
  return `Type ${group} again and again. For ${target.name}, your ${finger} reaches ${target.reach}, then comes straight back to ${home}.`;
}

/** The codes to light for a target: its key, and the Shift key to hold with it. */
export function codesOf(target: Target | null): string[] {
  if (!target) return [];
  return target.shiftCode ? [target.code, target.shiftCode] : [target.code];
}

/** The fingers to light for a target: its finger, and the pinky that holds Shift. */
export function fingersFor(target: Target | null): Finger[] {
  if (!target?.finger) return [];
  if (target.shiftCode === "ShiftLeft") return [target.finger, "left-pinky"];
  if (target.shiftCode === "ShiftRight") return [target.finger, "right-pinky"];
  return [target.finger];
}

/** True when a key press is the target: the physical key for special keys, the typed character otherwise. */
export function isPressOf(target: Target, e: KeyboardEvent, ctx: Pick<StepContext, "layout" | "emulate">): boolean {
  if (target.byCode) return e.code === target.code;
  const typed = ctx.emulate ? codeToChar(ctx.layout, e.code, e.shiftKey) : e.key === "Enter" ? "\n" : e.key;
  return typed === target.key;
}

/** True when one Shift key is the key to press and the other one was pressed instead. */
export function isOtherShift(wanted: string, pressed: string): boolean {
  return (wanted === "ShiftLeft" && pressed === "ShiftRight") || (wanted === "ShiftRight" && pressed === "ShiftLeft");
}

// ------------------------------------------------------------------- shift

/** Which Shift key a code is: "left", "right", or null for any other key. */
function shiftSideOf(code: string): ShiftSide | null {
  return code === "ShiftLeft" ? "left" : code === "ShiftRight" ? "right" : null;
}

/** The Shift key to hold for a target, as a side; null when it needs none. */
export function shiftSideOfTarget(target: Target | null): ShiftSide | null {
  return target?.shiftCode ? shiftSideOf(target.shiftCode) : null;
}

/** The Shift key for a target that was typed with the key `code`, which may be another key than the picture's. */
export function shiftSideOfPress(
  ctx: Pick<StepContext, "layout" | "sixFinger">,
  target: Target | null,
  code: string,
): ShiftSide | null {
  return target?.shiftCode ? shiftSideFor(ctx.layout, target.key, ctx.sixFinger, code) : null;
}

/**
 * True when the text has a character this learner types with Shift held, so
 * typing it should check which Shift. Never true for number-pad keys: the
 * pad's + and * need no Shift.
 */
export function typedWithShift(ctx: Pick<StepContext, "layout" | "sixFinger" | "unit">, tokens: readonly Token[]): boolean {
  return tokens.some((token) => [...token.text].some((ch) => targetOf(ctx, ch)?.shiftCode != null));
}

/** True for a capital letter: what Shift makes of a small letter. */
export function isCapital(ch: string): boolean {
  return ch.toLowerCase() !== ch;
}

/**
 * The rule for Shift, as a sentence. A capital is a letter being typed; a
 * symbol such as ? is a key being pressed (the / key). Pass `letter` only when
 * every character meant is a capital: "the key" is true of both kinds.
 */
export function shiftRule(letter: boolean): string {
  return `Shift is held by the hand that is not ${letter ? "typing the letter" : "pressing the key"}.`;
}

/**
 * "Use the left Shift for this one…": the reminder for a character typed with
 * Shift held by the hand that also pressed its key. `ch` is that character.
 * For a capital the hand is typing "the letter"; for a symbol such as ? it is
 * pressing "the key" (the / key). Without `ch`, a capital is meant.
 */
export function shiftReminder(side: ShiftSide, ch?: string): string {
  return `Use the ${side} Shift for this one: ${shiftRule(ch === undefined || isCapital(ch))}`;
}

/** How often Shift was held by the wrong hand in a piece of typing. */
export interface ShiftSlips {
  /** Characters typed with the wrong Shift key. */
  wrongShift: number;
  /** How many of them were capital letters; the rest were symbols such as ? and :. */
  wrongCapitals: number;
}

/**
 * What a summary says about Shift held by the wrong hand: how often, and that
 * each time is a slip. Speaks of capitals when every slip was one, and of the
 * Shift key itself when a symbol was among them. Empty when there was none.
 */
export function shiftSlipWords({ wrongShift, wrongCapitals }: ShiftSlips): string {
  if (wrongShift <= 0) return "";
  const once = wrongShift === 1;
  const slip = once ? "It counts as a slip" : "Each one counts as a slip";
  if (wrongCapitals >= wrongShift) {
    const count = once ? "One capital was" : `${wrongShift} capitals were`;
    return `${count} typed with the wrong Shift key. ${slip}: ${shiftRule(true)}`;
  }
  const count = once ? "once" : `${wrongShift} times`;
  return `The wrong Shift key was held ${count}. ${slip}: ${shiftRule(false)}`;
}

/** Remembers which Shift key is down: a key press only says that one of them is. */
export interface ShiftTracker {
  /** Hand it every key going down and coming up. */
  see(e: Pick<KeyboardEvent, "type" | "code">): void;
  /** Forget what was held, for when the page stops hearing the keyboard. */
  reset(): void;
  /** The Shift key held for this press; null when none is, or when it went down unheard. */
  held(e: Pick<KeyboardEvent, "shiftKey">): ShiftSide | null;
}

export function trackShift(): ShiftTracker {
  const down = { left: false, right: false };
  let last: ShiftSide | null = null;
  return {
    see(e) {
      const side = shiftSideOf(e.code);
      if (!side) return;
      down[side] = e.type === "keydown";
      // With both down, the one pressed last; when that one is let go, the one still held.
      if (down[side]) last = side;
      else last = down.left ? "left" : down.right ? "right" : null;
    },
    reset() {
      down.left = down.right = false;
      last = null;
    },
    held: (e) => (e.shiftKey ? last : null),
  };
}

/** Keys that are never a wrong answer: they move focus, leave, or are held with something else. */
const NOT_AN_ANSWER: ReadonlySet<string> = new Set([
  "Tab",
  "Escape",
  "ShiftLeft",
  "ShiftRight",
  "ControlLeft",
  "ControlRight",
  "AltLeft",
  "AltRight",
  "MetaLeft",
  "MetaRight",
  "CapsLock",
  "ContextMenu",
  "NumLock",
  "PrintScreen",
  "ScrollLock",
  "Pause",
]);

/** True when a key press should be left alone instead of being counted as a wrong key. */
export function isBystander(e: KeyboardEvent): boolean {
  if (e.ctrlKey || e.metaKey || e.altKey) return true;
  if (NOT_AN_ANSWER.has(e.code) || /^F\d+$/.test(e.code)) return true;
  // Enter or Space on a focused button or link belongs to that control.
  return (e.code === "Enter" || e.code === "Space") && isControl(e.target);
}

/** True when a key press belongs to something else on the page: a text field, or an open dialog. */
export function isElsewhere(e: KeyboardEvent): boolean {
  const el = e.target;
  if (el instanceof HTMLElement && (el.isContentEditable || el.matches("input, textarea, select"))) return true;
  return document.querySelector("dialog[open], [role='dialog'][aria-modal='true']") !== null;
}

/** True for a button, link or field: something that handles its own key presses. */
export function isControl(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return el.closest("button, a[href], input, textarea, select, summary, [contenteditable='true'], [role='button']") !== null;
}

/** The character a press typed when the layout in the settings has another one there; null when the two agree. */
function typedInstead(ctx: Pick<StepContext, "layout" | "emulate">, e: KeyboardEvent): string | null {
  if (ctx.emulate || !/^[\x21-\u{10ffff}]$/u.test(e.key)) return null;
  const there = codeToChar(ctx.layout, e.code, e.shiftKey);
  // Caps Lock changes a letter, not the key.
  return there === null || there.toLowerCase() === e.key.toLowerCase() ? null : e.key;
}

/**
 * A name for whatever key was pressed, for a gentle "that was G" nudge. Empty
 * when it has none. On a keyboard that is not the one of the settings, it is
 * what the key typed: the name in the picture is not on that key.
 */
export function pressedName(ctx: Pick<StepContext, "layout" | "emulate">, e: KeyboardEvent): string {
  const typed = typedInstead(ctx, e);
  return typed === null ? keyName(ctx.layout, e.code) : charName(typed);
}

/** "That was G. Look for F.": what to say about a wrong key. */
export function wrongKeyWords(ctx: Pick<StepContext, "layout" | "emulate">, wanted: Target, e: KeyboardEvent): string {
  const look = `Look for ${wanted.name}.`;
  // The key of the picture, with Shift as it should be. "That was 2" would send the learner away from it.
  const typed = e.code === wanted.code && e.shiftKey === (wanted.shiftCode !== null) ? typedInstead(ctx, e) : null;
  if (typed !== null) return `That key typed ${typed} on your computer. ${look}`;
  const pressed = pressedName(ctx, e);
  return pressed && pressed !== wanted.name ? `That was ${pressed}. ${look}` : `Not quite. ${look}`;
}

// ---------------------------------------------------------------- pictures

export interface PressFlash {
  code: string;
  correct: boolean;
  at: number;
}

interface KeyPictureProps {
  ctx: StepContext;
  board: Board;
  next?: readonly string[];
  marked?: readonly string[];
  pressed?: PressFlash | null;
  blank?: boolean;
  fingerColors?: boolean;
  shifted?: boolean;
  /** Draw the function row too. */
  functionRow?: boolean;
  onKeyClick?(code: string): void;
  label?: string;
}

/** How wide each picture is for its height, so that a window's height can say how large to draw it. */
function ratioOf(board: Board, functionRow: boolean): number {
  if (board === "numpad") return 4 / 5;
  // Three keys across and five down, as `NavCluster` draws them.
  if (board === "nav") return 5 / 6;
  return KEYBOARD_WIDTH / (functionRow ? ROW_ORDER.length + FUNCTION_ROW_GAP : DEFAULT_ROWS.length);
}

/**
 * The picture of whichever part of the keyboard a key lives on, as large as
 * the step has room for (lesson.module.css).
 */
export function KeyPicture({
  ctx,
  board,
  next,
  marked,
  pressed,
  blank,
  fingerColors,
  shifted,
  functionRow = false,
  onKeyClick,
  label,
}: KeyPictureProps) {
  const size: CSSProperties & Record<"--ratio", number> = { "--ratio": ratioOf(board, functionRow) };
  let picture: ReactNode;
  if (board === "numpad") {
    picture = (
      <NumpadVisual
        next={next}
        pressed={pressed}
        blank={blank}
        fingerColors={fingerColors}
        onKeyClick={onKeyClick}
        className="mx-auto"
      />
    );
  } else if (board === "nav") {
    picture = <NavCluster next={next} pressed={pressed} blank={blank} onKeyClick={onKeyClick} />;
  } else {
    picture = (
      <KeyboardVisual
        layout={ctx.layout}
        shape={ctx.shape}
        legends={ctx.legends}
        next={next}
        marked={marked}
        pressed={pressed}
        blank={blank}
        fingerColors={fingerColors}
        shifted={shifted}
        rows={functionRow ? ROW_ORDER : undefined}
        onKeyClick={onKeyClick}
        label={label}
        className="mx-auto"
      />
    );
  }
  return (
    <div className={css.keys} style={size}>
      {picture}
    </div>
  );
}

/** The arrow keys and the six keys above them, drawn on their own small grid. */
function NavCluster({
  next = [],
  pressed,
  blank,
  onKeyClick,
}: {
  next?: readonly string[];
  pressed?: PressFlash | null;
  blank?: boolean;
  onKeyClick?(code: string): void;
}) {
  return (
    <div
      role="group"
      aria-label={blank ? "Navigation keys, with no labels" : "Navigation keys"}
      className="mx-auto grid w-fit grid-cols-3 gap-1.5"
      style={{ gridTemplateRows: "repeat(5, 2.75rem)" }}
    >
      {NAV_KEYS.map((k, i) => {
        const flash = pressed?.code === k.code ? pressed : null;
        const lit = next.includes(k.code);
        const tone = flash
          ? flash.correct
            ? "border-success bg-success text-bg"
            : "border-error bg-error text-bg"
          : lit
            ? "border-main bg-main text-on-main"
            : "border-line bg-surface-2 text-sub";
        const className = `flex w-16 items-center justify-center rounded-theme border px-1 text-center font-mono text-xs leading-tight transition-colors ${tone} ${CALM}`;
        const style = { gridColumn: k.col + 1, gridRow: k.row + 1 };
        const name = blank ? `Navigation key ${i + 1}` : keyNameOfNav(k.code, k.label);
        if (onKeyClick) {
          return (
            <button key={k.code} type="button" aria-label={name} style={style} className={className} onClick={() => onKeyClick(k.code)}>
              {blank ? "" : k.label}
            </button>
          );
        }
        return (
          <div key={k.code} style={style} className={className}>
            <span aria-hidden={blank ? true : undefined}>{blank ? "" : k.label}</span>
            {lit && <span className="sr-only"> (press this)</span>}
          </div>
        );
      })}
    </div>
  );
}

const ARROW_NAMES: Readonly<Record<string, string>> = {
  ArrowUp: "Up arrow",
  ArrowDown: "Down arrow",
  ArrowLeft: "Left arrow",
  ArrowRight: "Right arrow",
};

function keyNameOfNav(code: string, label: string): string {
  return ARROW_NAMES[code] ?? label;
}

/** The two hands, with the fingers that should move lit, as large as the step has room for. */
export function HandsPicture({ active, labels = false }: { active: readonly Finger[]; labels?: boolean }) {
  return (
    <div className={css.hands}>
      <Hands active={active} labels={labels} className="mx-auto" />
    </div>
  );
}

/**
 * A step that shows a key and the finger for it: the keyboard, and with it the
 * hands and what is said about the key. In a tall window they stand one under
 * the other: what `children` say, the keyboard, the hands, and `after`. In a
 * short, wide one the keyboard stands on the left and all the rest beside it,
 * so nothing is below the edge of the window (lesson.module.css).
 */
export function Scene({
  keys,
  hands,
  after,
  children,
  className = "",
  style,
}: {
  /** The keyboard, or nothing when the step shows only the hands. */
  keys: ReactNode;
  /** The hands, or nothing when the learner has switched them off. */
  hands: ReactNode;
  after?: ReactNode;
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div className={`${css.scene} ${keys && hands ? css.pair : ""} ${className}`} style={style}>
      <div className={css.panel}>
        {children}
        {hands}
        {after && <div className={css.after}>{after}</div>}
      </div>
      {keys}
    </div>
  );
}

// ----------------------------------------------------------- small pieces

/** One large key, as it looks on the keyboard. */
export function Keycap({ children, size = "md" }: { children: ReactNode; size?: "md" | "lg" }) {
  return (
    <kbd
      className={`inline-flex items-center justify-center rounded-theme border border-b-2 border-line bg-surface-2 font-mono text-text ${
        size === "lg" ? "h-16 min-w-16 px-4 text-3xl" : "h-10 min-w-10 px-3 text-lg"
      }`}
    >
      {children}
    </kbd>
  );
}

export type Mark = "todo" | "right" | "wrong";

/** A row of dots that fill as presses or answers come in. */
export function Dots({ marks, label }: { marks: readonly Mark[]; label: string }) {
  return (
    <div role="img" aria-label={label} className="flex flex-wrap justify-center gap-2">
      {marks.map((mark, i) => (
        <span
          key={i}
          className={`size-3 rounded-full transition-colors ${
            mark === "right" ? "bg-main" : mark === "wrong" ? "bg-error" : "bg-surface-2"
          } ${CALM}`}
        />
      ))}
    </div>
  );
}

/** `done` filled dots out of `total`. */
export function countMarks(done: number, total: number): Mark[] {
  return Array.from({ length: total }, (_, i) => (i < done ? "right" : "todo"));
}

/** A line of feedback that screen readers announce; it keeps its height when empty so nothing jumps. */
export function Notice({ tone = "sub", children }: { tone?: "sub" | "good" | "bad" | "main"; children: ReactNode }) {
  const colour = tone === "good" ? "text-success" : tone === "bad" ? "text-error" : tone === "main" ? "text-main" : "text-sub";
  return (
    <p aria-live="polite" className={`min-h-6 text-center text-base ${css.notice} ${colour}`}>
      {children}
    </p>
  );
}

/** The latest value of something, for event handlers that are attached once. */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}

/**
 * Moves keyboard focus to an element shortly after it appears, so Enter or
 * Space activates it. The short wait keeps a key that was still on its way
 * down from triggering it by accident.
 */
export function useFocusSoon<T extends HTMLElement>(delayMs = 500) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const active = document.activeElement;
      if (!active || active === document.body) ref.current?.focus({ preventScroll: true });
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs]);
  return ref;
}

// ------------------------------------------------------------------ device

const COARSE = "(any-pointer: coarse)";
const FINE = "(any-pointer: fine)";

function watchPointers(onChange: () => void): () => void {
  const queries = [window.matchMedia(COARSE), window.matchMedia(FINE)];
  for (const q of queries) q.addEventListener("change", onChange);
  return () => {
    for (const q of queries) q.removeEventListener("change", onChange);
  };
}

function touchOnly(): boolean {
  return window.matchMedia(COARSE).matches && !window.matchMedia(FINE).matches;
}

/** True on a phone or tablet with only a touch screen attached. */
export function useTouchOnly(): boolean {
  return useSyncExternalStore(watchPointers, touchOnly, () => false);
}

/** A window this low has no room for three rows of text above a keyboard whose letters can be read. */
const LOW = "(max-height: 40rem)";

function watchHeight(onChange: () => void): () => void {
  const query = window.matchMedia(LOW);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** True while the window is a low one, such as the browser of a small laptop. */
export function useLowWindow(): boolean {
  return useSyncExternalStore(watchHeight, () => window.matchMedia(LOW).matches, () => false);
}

/** True on an Apple device, where Cmd does what Ctrl does elsewhere. */
export function isApple(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  return /mac|iphone|ipad|ipod/i.test(nav.userAgentData?.platform || nav.platform || "");
}

// ------------------------------------------------------------- tiny store

/** A value outside React state, for things that change on every keystroke. */
export interface Store<T> {
  get(): T;
  set(next: T): void;
  subscribe(listener: () => void): () => void;
}

export function createStore<T>(initial: T): Store<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next) => {
      value = next;
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}
