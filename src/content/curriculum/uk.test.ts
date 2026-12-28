import { describe, expect, it } from "vitest";
import { instructionFor, instructionForCode, locate, reachForCode, shiftSideFor } from "@/content/keyboard";
import { getLayout } from "@/content/layouts";
import { buildAllUnits, buildUnit } from "./build";
import type { MeetStep, Step, TypeStep } from "./types";
import { unitFor } from "./uk";

const us = getLayout("qwerty");
const uk = getLayout("qwerty-uk");
const US_UNITS = buildAllUnits();
const UK_UNITS = buildAllUnits(uk);

/** Everything a step says or shows, as one text. */
const said = (step: Step) => JSON.stringify(step);
const stepOf = <K extends Step["kind"]>(unitId: string, kind: K, match: (step: Extract<Step, { kind: K }>) => boolean) =>
  buildUnit(unitId, uk).steps.find((s): s is Extract<Step, { kind: K }> => s.kind === kind && match(s as never))!;

describe("the course on a UK keyboard", () => {
  it("has the same units, and the same steps in the same places", () => {
    // Progress is kept by unit and by step id: a learner who changes the layout goes on where they were.
    const shape = (units: typeof US_UNITS) =>
      units.map((u) => [u.id, u.newKeys, u.knownKeys, u.steps.map((s) => [s.id, s.kind, s.title, s.kind === "type" ? s.purpose : null])]);
    expect(shape(UK_UNITS)).toEqual(shape(US_UNITS));
  });

  it("is the US course unless it is told otherwise", () => {
    expect(buildAllUnits(us)).toEqual(US_UNITS);
    expect(buildUnit("symbols-at-hash-dollar")).toEqual(US_UNITS.find((u) => u.id === "symbols-at-hash-dollar"));
  });

  it("teaches the six marks that moved where a UK keyboard has them", () => {
    const meet = (unitId: string, key: string) => (stepOf(unitId, "meet", (s) => s.key === key) as MeetStep).instruction;
    expect(meet("caps-apostrophe-quote", '"')).toBe(instructionFor(uk, '"'));
    expect(meet("caps-apostrophe-quote", '"')).toContain("press the 2 key");
    expect(meet("symbols-at-hash-dollar", "@")).toContain("press the ' key");
    expect(meet("symbols-at-hash-dollar", "#")).toBe("# — right pinky. Reach two keys right from ;, then come back to ;.");
    expect(meet("symbols-backslash-pipe-backtick-tilde", "\\")).toContain("Reach down and left from A");
    expect(meet("symbols-backslash-pipe-backtick-tilde", "~")).toContain("press the # key");
  });

  it("reaches for them from their own home key, with their own Shift", () => {
    const reach = (unitId: string, key: string) =>
      stepOf(unitId, "type", (s) => s.purpose === "reach" && s.focus[0] === key) as TypeStep;
    const quote = reach("caps-apostrophe-quote", '"');
    // 2 belongs to the left ring finger, whose home key is S.
    expect(quote.tokens[0].text).toBe('s"s');
    expect(quote.instruction).toBe('Type s"s again and again, holding the right Shift for " and letting go of it for S.');
    const hash = reach("symbols-at-hash-dollar", "#");
    expect(hash.tokens[0].text).toBe(";#;");
    expect(hash.instruction).toBe("Type ;#; again and again: reach two keys right from ;, then come straight back to ;.");
    expect(hash.shiftCheck).toBeUndefined();
    expect(reach("symbols-backslash-pipe-backtick-tilde", "|").tokens[0].text).toBe("a|a");
  });

  it("asks for the Shift check wherever this layout needs Shift, and nowhere else", () => {
    for (const unit of UK_UNITS) {
      if (unit.stage === "numpad") continue;
      for (const step of unit.steps) {
        if (step.kind !== "type") continue;
        const shifted = step.tokens.some((t) => [...t.text].some((ch) => shiftSideFor(uk, ch) !== null));
        expect(step.shiftCheck === true, step.id).toBe(shifted);
      }
    }
  });

  it("lights the keys of this keyboard in the pictures of its rows and fingers", () => {
    const pictures = (id: string) =>
      buildUnit(id, uk).steps.flatMap((s) => (s.kind === "read" ? s.blocks.flatMap((b) => (b.type === "keyboard" ? [b] : [])) : []));
    const row = (caption: string) => pictures("keyboard-tour").find((b) => b.caption?.startsWith(caption))!.highlight;
    expect(row("The top row")).not.toContain("Backslash");
    expect(row("The home row, in the middle")).toContain("Backslash");
    expect(row("The bottom row. Each finger")).toContain("IntlBackslash");
    expect(pictures("keyboard-fingers").find((b) => b.caption?.startsWith("Pinkies"))!.highlight).toContain("IntlBackslash");
  });

  it("says nothing that is true of a US keyboard only", () => {
    // The sentences the shared key helpers make for a key that moved, as a US learner reads them.
    const wrong = [...'"@#~\\|'].map((ch) => instructionFor(us, ch));
    for (const code of ["Enter", "ShiftLeft", "Backslash"]) wrong.push(instructionForCode(us, code));
    wrong.push(reachForCode(us, "Enter").text);
    for (const unit of UK_UNITS)
      for (const step of unit.steps)
        for (const text of wrong) expect(said(step).includes(JSON.stringify(text).slice(1, -1)), `${step.id}: ${text}`).toBe(false);
    // Between ; and Enter are ' and #.
    expect(said(buildUnit("keyboard-space-enter-backspace", uk).steps[4])).toContain("Enter is three keys to the right of ;.");
    expect(said(buildUnit("keyboard-space-enter-backspace", us).steps[4])).toContain("Enter is two keys to the right of ;.");
  });

  it("drills only characters a UK keyboard has, and never £ or ¬", () => {
    for (const unit of UK_UNITS)
      for (const step of unit.steps)
        if (step.kind === "type" || step.kind === "check")
          for (const token of step.tokens)
            for (const ch of token.text) {
              expect("£¬".includes(ch), step.id).toBe(false);
              expect(locate(uk, ch), `${step.id} ${ch}`).not.toBeNull();
            }
  });
});

describe("the steps a page brings along for a UK keyboard", () => {
  it("make the UK unit out of the US one, and are only those that differ", () => {
    for (const [i, unit] of US_UNITS.entries()) {
      expect(unitFor(unit, "qwerty-uk").steps, unit.id).toEqual(UK_UNITS[i].steps);
      for (const step of unit.uk ?? []) expect(step).not.toEqual(unit.steps.find((s) => s.id === step.id));
    }
  });

  it("are left out of a unit that knows none of the keys that moved", () => {
    expect(buildUnit("home-fj")).not.toHaveProperty("uk");
    expect(buildUnit("top-ei")).not.toHaveProperty("uk");
    expect(buildUnit("symbols-at-hash-dollar").uk!.length).toBeGreaterThan(0);
  });

  it("stay out of the way on every other layout", () => {
    const unit = buildUnit("symbols-at-hash-dollar");
    expect(unitFor(unit, "qwerty")).toBe(unit);
    expect(unitFor(unit, "dvorak")).toBe(unit);
  });
});
