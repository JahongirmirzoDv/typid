/**
 * Every single page behind the menu, and the rows of the settings page and of
 * the list of Vim commands, for the palette's search. There are hundreds, so
 * none is listed before something is typed that finds it, and this file with
 * all it imports is loaded only when the palette opens. Pure.
 */
import { STAGES, UNIT_LIST } from "@/content/curriculum";
import { GUIDES } from "@/content/guides";
import { VIM_SKILLS, vimSkill } from "@/content/vim/skills";
import { VIM_UNITS } from "@/content/vim/units";
import { GAMES } from "@/features/games/catalog";
import { CATALOG, hrefOf } from "@/features/practice/catalog";
import { EXERCISES } from "@/features/recall/exercises";
import { ROWS } from "@/features/settings/schema";
import { MORE_KEYS, MORE_WORDS } from "@/features/vim/commands/moreWords";
import { namesOf } from "@/features/vim/commands/names";
import { VIM_MODES } from "@/features/vim/practice/catalog";
import type { Command, CommandKind } from "./commands";
import { PLACE_WORDS } from "./placeWords";

type More = Pick<Command, "names" | "phrases" | "keys" | "keywords" | "topic" | "badge">;

function place(kind: CommandKind, group: string, href: string, title: string, hint: string, more: More = {}): Command {
  const words = PLACE_WORDS[href];
  return {
    ...more,
    id: `go:${href}`,
    title,
    names: words?.names,
    phrases: [...(more.phrases ?? []), ...(words?.phrases ?? [])],
    keywords: `${more.keywords ?? ""} ${words?.keywords ?? ""}`,
    group,
    kind,
    hint,
    about: hint,
    quiet: true,
    action: { type: "go", href },
  };
}

/** Where equally good answers stand in the list: practice first, then the course, and Vim after all that is typing. */
export function buildPlaces(): Command[] {
  const vim = { topic: "vim" } as const;
  return [
    ...CATALOG.map((e) => place("practice", "Practice", hrefOf(e), e.title, e.about)),
    ...STAGES.map((s) => place("lesson", `Stage ${s.number}`, `/learn/#stage-${s.id}`, s.title, s.summary, { keywords: "course" })),
    ...GUIDES.map((g) => place("guide", "Guide", `/guide/${g.slug}/`, g.title, g.summary)),
    ...UNIT_LIST.map((u) =>
      place("lesson", `Unit ${u.number}`, `/learn/${u.id}/`, u.title, u.summary, { keys: u.newKeys, keywords: "lesson" }),
    ),
    ...EXERCISES.map((e) => place("recall", "Recall", `/recall/${e.id}/`, e.name, e.about, { keywords: "memory" })),
    ...GAMES.map((g) => place("game", "Game", `/games/${g.slug}/`, g.title, g.tagline)),

    place("page", "Go to", "/start/", "Get started", "Say where you are starting from"),
    place("page", "Go to", "/badges/", "Badges", "What you have earned, and what you can earn"),
    place("page", "Go to", "/certificate/", "Certificate", "For the course, or for your speed"),
    place("page", "Go to", "/about/", "About", "What Typid is and how it teaches"),
    place("page", "Go to", "/privacy/", "Privacy", "What is saved, and where"),

    // The other rows are commands: they are changed in the palette itself.
    ...ROWS.filter((row) => (row.kind === "custom" || row.kind === "range") && row.id !== "backup").map((row) =>
      place("setting", "Setting", `/settings/#setting-${row.id}-label`, row.id === "theme" ? "Colours and themes" : row.label, row.hint, {
        keywords: row.keywords,
      }),
    ),

    place("vim", "Vim", "/vim/exit/", "How to get out of Vim", "Save or not, and leave: step by step", vim),
    place("vim", "Vim", "/vim/practice/", "Vim practice", "Short rounds, real jobs and one edit a day", vim),
    place("vim", "Vim", "/vim/commands/", "Vim commands", "Every command, to look up, to try and to print", vim),
    place("vim", "Vim", "/vim/certificate/", "Vim certificate", "For passing the Vim exam", vim),
    ...VIM_SKILLS.map((s) =>
      place("vim", "Vim command", `/vim/commands/#command-${s.id}`, s.name, s.does, {
        ...vim,
        badge: s.keys,
        keys: [...namesOf(s.keys).names, ...(MORE_KEYS[s.id] ?? [])],
        phrases: MORE_WORDS[s.id],
      }),
    ),
    ...VIM_UNITS.map((u) =>
      place("vim", `Vim unit ${u.number}`, `/vim/${u.id}/`, u.title, u.summary, {
        ...vim,
        keywords: `${u.teaches.map((id) => vimSkill(id)?.keys ?? "").join(" ")} course lesson`,
      }),
    ),
    ...VIM_MODES.map((m) => place("vim", "Vim practice", `/vim/practice/${m.id}/`, m.name, m.summary, vim)),
  ];
}
