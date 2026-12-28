/** The list of commands in parts: by the stage that teaches them, or by what kind of word they are. Pure. */
import type { SkillKind, VimSkill } from "@/content/vim/types";
import { VIM_STAGES, unitOfSkill } from "@/content/vim/units";

export type GroupBy = "stage" | "kind";

export interface CommandGroup {
  /** Its place on the page, for links: "stage-move". */
  id: string;
  title: string;
  skills: VimSkill[];
}

const KINDS: readonly (readonly [SkillKind, string])[] = [
  ["move", "Moves"],
  ["edit", "Small changes"],
  ["operator", "Actions that take a move or a thing"],
  ["object", "Things with names"],
  ["mode", "Modes and typing"],
  ["search", "Search"],
  ["register", "Copies and slots"],
  ["visual", "Selecting"],
  ["ex", "Lines that start with a colon"],
  ["macro", "Recordings"],
  ["app", "Files, windows and settings"],
];

export function groupCommands(skills: readonly VimSkill[], by: GroupBy): CommandGroup[] {
  const groups =
    by === "stage"
      ? VIM_STAGES.map((s) => ({ id: `stage-${s.id}`, title: s.title, skills: skills.filter((skill) => unitOfSkill(skill.id)?.stage === s.id) }))
      : KINDS.map(([kind, title]) => ({ id: `kind-${kind}`, title, skills: skills.filter((skill) => skill.kind === kind) }));
  return groups.filter((g) => g.skills.length > 0);
}
