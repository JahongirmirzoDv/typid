/**
 * Turns a unit definition into the concrete steps the lesson player runs.
 *
 * Everything is deterministic: each random choice is seeded from the unit id,
 * so a unit's text never changes between builds, and one unit can be built on
 * its own exactly as it appears in the whole course.
 *
 * Server pages and tests import this file directly. It pulls in the word
 * lists, the sentence bank and the code snippets, so client pages must use
 * `./meta` and `./stages` (or `./index`) instead.
 */
import { locate } from "@/content/keyboard";
import { qwerty, qwertyUk } from "@/content/layouts";
import type { Layout } from "@/content/types";
import { editingSteps } from "./editing";
import { introSteps } from "./intro";
import { UNIT_LIST, unitMeta } from "./meta";
import { numpadSteps } from "./numpad";
import { contextFor, type Ctx } from "./pools";
import { recipeSteps } from "./recipes";
import type { DraftStep } from "./teach";
import type { Block, StageId, Step, Unit } from "./types";

function draftsFor(ctx: Ctx): DraftStep[] {
  const id = ctx.meta.id;
  const drafts = introSteps(id, ctx.layout) ?? editingSteps(id) ?? numpadSteps(ctx) ?? recipeSteps(ctx);
  if (!drafts) throw new Error(`The course has no recipe for the unit "${id}".`);
  return drafts;
}

/**
 * The rule the whole course rests on: a learner is never asked to type a
 * character that has not been taught. A recipe that breaks it stops the build.
 */
function assertTypeable(unit: Unit): void {
  const known = new Set(unit.knownKeys);
  for (const step of unit.steps) {
    if (step.kind !== "type" && step.kind !== "check") continue;
    if (step.tokens.length === 0) throw new Error(`Step ${step.id} has nothing to type.`);
    for (const token of step.tokens) {
      for (const ch of token.text) {
        if (!known.has(ch)) throw new Error(`Step ${step.id} asks for "${ch}" in "${token.text}" before it is taught.`);
      }
    }
  }
}

/**
 * Which Shift key was held is one of the few things about fingers a page can
 * see (docs/PLAN.md, "Honest about fingers"), so every step that types a
 * character needing Shift checks it: capitals, punctuation, symbols and code
 * alike, whether or not its recipe asked. The number pad is left out, because
 * its + and * are keys of their own and take no Shift.
 */
function checkShift(draft: DraftStep, stage: StageId, layout: Layout): DraftStep {
  if (draft.kind !== "type" || draft.shiftCheck || stage === "numpad") return draft;
  const shifted = draft.tokens.some((token) => [...token.text].some((ch) => locate(layout, ch)?.shift === true));
  return shifted ? { ...draft, shiftCheck: true } : draft;
}

/** The unit as it is on one keyboard. */
function unitOn(id: string, layout: Layout): Unit {
  const meta = unitMeta(id);
  if (!meta) throw new Error(`The course has no unit called "${id}".`);
  const ctx = contextFor(meta, layout);

  const steps = draftsFor(ctx).map((draft, i) => ({ id: `${id}.${i + 1}`, ...checkShift(draft, meta.stage, layout) }) as Step);
  const unit: Unit = {
    id: meta.id,
    stage: meta.stage,
    number: meta.number,
    title: meta.title,
    summary: meta.summary,
    kind: meta.kind,
    newKeys: [...meta.newKeys],
    knownKeys: ctx.known,
    speedGoal: meta.speedGoal,
    minutes: meta.minutes,
    steps,
  };
  assertTypeable(unit);
  return unit;
}

/**
 * The unit with the given id, with its steps. The step ids are the same for
 * both QWERTYs, and so is what is taught; what differs is where the marks that
 * moved are and how to reach them. The unit for a US keyboard, which is what a
 * page is made of, brings the steps for a UK one along: see `unitFor`. Throws
 * when there is no such unit.
 */
export function buildUnit(id: string, layout: Layout = qwerty): Unit {
  const unit = unitOn(id, layout);
  if (layout !== qwerty) return unit;
  const us = new Set(unit.steps.map((step) => JSON.stringify(step)));
  const uk = unitOn(id, qwertyUk).steps.filter((step) => !us.has(JSON.stringify(step)));
  return uk.length > 0 ? { ...unit, uk } : unit;
}

/** Every unit of the course, in course order, with its steps. */
export function buildAllUnits(layout: Layout = qwerty): Unit[] {
  return UNIT_LIST.map((meta) => buildUnit(meta.id, layout));
}

// --------------------------------------------------------------- minutes

/**
 * Characters a learner types in a minute at each stage, for estimating how
 * long a unit takes. A beginner manages about 12 WPM (60 characters) in a
 * drill; by the Mastery stage about 30 WPM. Symbols and code are slower than
 * plain words, because so many of their characters need Shift.
 */
const CHARS_PER_MINUTE: Readonly<Record<StageId, number>> = {
  keyboard: 60,
  home: 60,
  top: 70,
  bottom: 80,
  capitals: 85,
  editing: 90,
  fluency: 110,
  numbers: 80,
  symbols: 70,
  code: 75,
  numpad: 100,
  mastery: 150,
};

/** Reading speed, in characters a second: about 200 words a minute. */
const READ_CHARS_PER_SECOND = 17;

function blockChars(block: Block): number {
  switch (block.type) {
    case "p":
    case "tip":
      return block.text.length;
    case "list":
      return block.items.join(" ").length;
    case "keyboard":
    case "hands":
      // A picture takes a moment to take in, whatever its caption says.
      return (block.caption?.length ?? 0) + 60;
    case "keys":
      return 30;
  }
}

function stepSeconds(step: Step, charsPerMinute: number): number {
  const typing = (chars: number) => (chars / charsPerMinute) * 60;
  /** Every key press: the characters, and the space or Enter after each word. */
  const presses = (tokens: readonly { text: string; sep: string }[]) =>
    tokens.reduce((n, t) => n + t.text.length + t.sep.length, 0);

  switch (step.kind) {
    case "read":
      return 8 + step.blocks.reduce((n, b) => n + blockChars(b), 0) / READ_CHARS_PER_SECOND;
    case "meet":
      return 20;
    case "press":
      return 5 + step.codes.length * 2;
    case "place":
      return 5 + step.keys.length * 3.5;
    case "finger":
      return 5 + step.keys.length * 3;
    case "check":
      return 8 + step.keys.length * 8 + typing(presses(step.tokens));
    case "editor":
      return 10 + step.tasks.length * 30;
    case "type":
      return 6 + (step.seconds ?? typing(presses(step.tokens)));
  }
}

/**
 * Roughly how long a built unit takes, in minutes: reading at 200 words a
 * minute, typing at the pace of the unit's stage, timed steps at their full
 * length. The `minutes` written in `units.ts` are checked against this.
 */
export function estimateMinutes(unit: Unit): number {
  const pace = CHARS_PER_MINUTE[unit.stage];
  const seconds = unit.steps.reduce((n, step) => n + stepSeconds(step, pace), 0);
  return seconds / 60;
}
