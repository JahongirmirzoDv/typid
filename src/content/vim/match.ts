/** Which skills of the course a learner's commands were a use of. */
import type { CommandEvent, InsertKeyEvent, VimEvent } from "@/engine/vim/types";
import { VIM_SKILLS } from "./skills";
import type { SkillMatch } from "./types";

type Wanted = string | null | readonly string[] | undefined;

const fits = (wanted: Wanted, got: string | null): boolean =>
  wanted === undefined || (Array.isArray(wanted) ? got !== null && wanted.includes(got) : wanted === got);

const REGISTERS = { named: /^[a-z]$/, append: /^[A-Z]$/, "0": /^0$/, _: /^_$/, "+": /^[+*]$/ } as const;

/** Whether an event is what a match describes. All that the match gives must fit. */
export function matches(match: SkillMatch, event: VimEvent): boolean {
  if (match.proof || event.type === "mode" || event.replayed) return false;
  return event.type === "insert-key" ? matchesInsert(match, event) : matchesCommand(match, event);
}

function matchesInsert(match: SkillMatch, event: InsertKeyEvent): boolean {
  return match.insert === event.key;
}

function matchesCommand(match: SkillMatch, event: CommandEvent): boolean {
  return (
    !event.failed &&
    match.insert === undefined &&
    fits(match.operator, event.operator) &&
    fits(match.name, event.name) &&
    (match.counted === undefined || match.counted === (event.count !== null)) &&
    (match.visual === undefined || match.visual === event.mode.startsWith("visual")) &&
    (match.register === undefined || (event.register !== null && REGISTERS[match.register].test(event.register))) &&
    (match.line === undefined || (event.arg !== null && match.line.test(event.arg)))
  );
}

/** The ids of the skills that these events used. A match with a `proof` needs the whole task and is left out here. */
export function skillsUsed(events: readonly VimEvent[]): ReadonlySet<string> {
  const used = new Set<string>();
  for (const event of events) {
    if (event.type === "mode") continue;
    for (const { id, match } of VIM_SKILLS) if (!used.has(id) && match?.some((m) => matches(m, event))) used.add(id);
  }
  return used;
}
