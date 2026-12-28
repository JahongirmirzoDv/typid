"use client";

import { ChevronDown, Printer, Search, X } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { VIM_SKILLS } from "@/content/vim/skills";
import type { VimSkill } from "@/content/vim/types";
import type { VimKnowledge } from "@/engine/vimSkill";
import { Button, EmptyState, Kbd, PageHeader, Segmented } from "@/ui";
import { Bar } from "../hub/Bar";
import { replaceHash, useHash } from "../hub/useHash";
import { litOf } from "../hub/view";
import { useVimKnowledge } from "../useVim";
import { CheatSheet } from "./CheatSheet";
import { CommandDetail } from "./CommandDetail";
import { groupCommands, type GroupBy } from "./groups";
import { namesOf } from "./names";
import { searchCommands } from "./search";

const rowId = (id: string) => `command-${id}`;

/** All commands of the course: to look up, to try, and to print. */
export function CommandsPage() {
  const { met, notes, learned, ready } = useVimKnowledge();
  const [query, setQuery] = useState("");
  const typed = useDeferredValue(query).trim();
  const [by, setBy] = useState<GroupBy>("stage");
  const [which, setWhich] = useState<"all" | "met">("all");
  const hash = useHash();
  const open = hash.startsWith("command-") ? hash.slice("command-".length) : null;
  const field = useRef<HTMLInputElement>(null);

  const mine = ready && met.size > 0;
  const onlyMet = mine && which === "met";
  const listed = useMemo(() => (onlyMet ? VIM_SKILLS.filter((s) => met.has(s.id)) : VIM_SKILLS), [onlyMet, met]);
  const groups = useMemo(() => groupCommands(listed, by), [listed, by]);
  const found = useMemo(() => (typed === "" ? null : searchCommands(listed, typed)), [listed, typed]);

  // A link to one command: the row is there, the browser only has to go to it. And a row that is opened here may
  // have moved up, when the one above it closed.
  useEffect(() => {
    const target = hash === "" ? null : document.getElementById(hash);
    if (!target) return;
    const { top } = target.getBoundingClientRect();
    if (top < 0 || top > window.innerHeight * 0.6) target.scrollIntoView({ block: "start" });
  }, [hash]);

  /** Opened by hand, so the keys go to its box at once. Somebody who came by a link may want to read first. */
  const [byHand, setByHand] = useState<string | null>(null);
  const toggle = (id: string) => {
    setByHand(id);
    replaceHash(open === id ? null : rowId(id));
  };
  const row = (skill: VimSkill) => <Row key={skill.id} skill={skill} note={notes.skills[skill.id]} mine={mine} open={open === skill.id} byHand={byHand === skill.id} onToggle={() => toggle(skill.id)} />;

  return (
    <div className="pb-16 print:pb-0">
      <CheatSheet groups={groups} met={onlyMet} />
      <div className="no-print">
        <PageHeader title="Vim commands" lead={`All ${VIM_SKILLS.length} commands of the course. Open one to try it.`}>
          <Button onClick={() => window.print()}>
            <Printer aria-hidden className="size-4" />
            {onlyMet ? "Print the ones I met" : "Print all of them"}
          </Button>
        </PageHeader>

        <form
          role="search"
          className="relative"
          onSubmit={(e) => {
            e.preventDefault();
            // What is on screen may be a moment behind what was typed.
            const first = searchCommands(listed, query)[0];
            if (!first || query.trim() === "") return;
            if (open !== first.id) toggle(first.id);
          }}
        >
          <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-sub" />
          <input
            ref={field}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search commands"
            aria-describedby="found"
            placeholder="ciw, or delete to the end"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            className="w-full rounded-theme border border-line bg-surface py-3 pl-12 pr-12 text-lg text-text placeholder:text-sub"
          />
          {query !== "" && (
            <button
              type="button"
              aria-label="Clear the search"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-sub hover:text-text"
              onClick={() => {
                setQuery("");
                field.current?.focus();
              }}
            >
              <X aria-hidden className="size-5" />
            </button>
          )}
        </form>

        <div className="mt-4 flex min-h-9 flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className={found ? "invisible" : ""}>
              <Segmented<GroupBy>
                label="Order"
                size="sm"
                value={by}
                onChange={setBy}
                options={[
                  { value: "stage", label: "By stage" },
                  { value: "kind", label: "By kind" },
                ]}
              />
            </div>
            {mine && (
              <Segmented<"all" | "met">
                label="Which commands"
                size="sm"
                value={which}
                onChange={setWhich}
                options={[
                  { value: "all", label: "All" },
                  { value: "met", label: "Only the ones I met" },
                ]}
              />
            )}
          </div>
          <p id="found" role="status" className="text-sm text-sub">
            {found ? `${found.length} found` : mine ? `${learned.size} of ${VIM_SKILLS.length} learned, ${met.size} met` : ""}
          </p>
        </div>

        {found ? (
          found.length > 0 ? (
            <ul className="mt-6 border-t border-line">{found.map(row)}</ul>
          ) : (
            <div className="mt-6">
              <EmptyState title="No command found">
                Try other words, like copy, word or undo. Or type the keys, like dd.
              </EmptyState>
            </div>
          )
        ) : (
          groups.map((group) => (
            <section key={group.id} aria-labelledby={group.id} className="mt-10">
              <h2 id={group.id} className="mb-2 scroll-mt-6 text-lg font-semibold tracking-tight text-text px-2 sm:px-3">
                {group.title}
              </h2>
              <ul className="border-t border-line">{group.skills.map(row)}</ul>
            </section>
          ))
        )}
      </div>
    </div>
  );
}

interface RowProps {
  skill: VimSkill;
  note: VimKnowledge | undefined;
  /** The learner has met some commands, so their lights are shown. */
  mine: boolean;
  open: boolean;
  byHand: boolean;
  onToggle(): void;
}

function Row({ skill, note, mine, open, byHand, onToggle }: RowProps) {
  const { names, note: when } = namesOf(skill.keys);
  const { on, of } = litOf(skill, note);
  const id = rowId(skill.id);
  return (
    <li id={id} className="scroll-mt-4 border-b border-line">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`${id}-more`}
          onClick={onToggle}
          className="flex w-full items-center gap-4 rounded-md px-2 py-3 text-left hover:bg-surface sm:px-3"
        >
          <span className="grid min-w-0 flex-1 gap-x-6 gap-y-1.5 sm:grid-cols-[13rem_minmax(0,1fr)] sm:items-center">
            <span className="flex flex-wrap items-center gap-1.5 text-lg leading-7" translate="no">
              {names.map((name) => (
                <Kbd key={name}>{name}</Kbd>
              ))}
              {when && <span className="text-xs text-sub">{when}</span>}
            </span>
            <span className="min-w-0">
              <span className="block font-medium text-text">{skill.name}</span>
              <span className="block text-sm font-normal text-sub">{skill.does}</span>
            </span>
          </span>
          {mine && (
            <span className="shrink-0">
              <Bar on={on} of={of} met={note !== undefined} />
              <span className="sr-only">{note === undefined ? "new" : `${on} of ${of} lights on`}</span>
            </span>
          )}
          <ChevronDown aria-hidden className={`size-5 shrink-0 text-sub transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
        </button>
      </h3>
      <div id={`${id}-more`} hidden={!open}>
        {open && <CommandDetail skill={skill} note={note} autoFocus={byHand} />}
      </div>
    </li>
  );
}
