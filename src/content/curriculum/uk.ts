import type { LayoutId } from "../types";
import type { Unit } from "./types";

/**
 * The unit as a learner with this layout reads it. A page is written for a US
 * keyboard and brings the steps that read differently on a UK one along
 * (`Unit.uk`), because the page is made before anybody knows who will open it.
 */
export function unitFor(unit: Unit, layout: LayoutId): Unit {
  if (layout !== "qwerty-uk" || !unit.uk) return unit;
  const own = new Map(unit.uk.map((step) => [step.id, step]));
  return { ...unit, steps: unit.steps.map((step) => own.get(step.id) ?? step) };
}
