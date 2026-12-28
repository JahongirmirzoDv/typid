/**
 * The Vim units with all their steps. Heavy: only `app/vim/[unit]/page.tsx` imports it, while the site is built. Pages
 * in the browser use the outline in `units.ts`.
 */
import type { VimLessons, VimStep, VimUnit } from "./types";
import { vimUnit } from "./units";
import { lessons as start } from "./lessons/start";
import { lessons as move } from "./lessons/move";
import { lessons as type_ } from "./lessons/type";
import { lessons as grammar } from "./lessons/grammar";
import { lessons as aim } from "./lessons/aim";
import { lessons as objects } from "./lessons/objects";
import { lessons as search } from "./lessons/search";
import { lessons as visual } from "./lessons/visual";
import { lessons as registers } from "./lessons/registers";
import { lessons as travel } from "./lessons/travel";
import { lessons as shape } from "./lessons/shape";
import { lessons as ex } from "./lessons/ex";
import { lessons as macros } from "./lessons/macros";
import { lessons as master } from "./lessons/master";

const LESSONS: VimLessons = { ...start, ...move, ...type_, ...grammar, ...aim, ...objects, ...search, ...visual, ...registers, ...travel, ...shape, ...ex, ...macros, ...master };

/** One unit with its steps, or `undefined` when there is none. */
export function vimUnitSteps(id: string): VimUnit | undefined {
  const meta = vimUnit(id);
  const drafts = LESSONS[id];
  if (!meta || !drafts) return undefined;
  return { ...meta, steps: drafts.map((draft, i) => ({ ...draft, id: `${id}.${i + 1}` }) as VimStep) };
}
