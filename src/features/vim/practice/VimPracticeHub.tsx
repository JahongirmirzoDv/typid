"use client";

import {
  ArrowRight,
  Brain,
  CalendarDays,
  Circle,
  Crosshair,
  FileText,
  FolderOpen,
  Gauge,
  PencilLine,
  Quote,
  RefreshCw,
  Repeat,
  Rows3,
  Trophy,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { ButtonLink, PageHeader } from "@/ui";
import { habitToDrop } from "../hub/view";
import { useVimKnowledge } from "../useVim";
import { vimMode, type VimModeId, type VimModeInfo } from "./catalog";
import { HUB_GROUPS, isOpen, unitThatOpens } from "./wants";

const ICON: Readonly<Record<string, LucideIcon>> = { Brain, CalendarDays, Circle, Crosshair, FileText, FolderOpen, Gauge, PencilLine, Quote, RefreshCw, Repeat, Rows3, Trophy, Undo2 };

const hrefOf = (mode: VimModeId) => `/vim/practice/${mode}/`;

function ModeCard({ info, open }: { info: VimModeInfo; open: boolean }) {
  const Icon = ICON[info.icon] ?? Circle;
  const unit = open ? undefined : unitThatOpens(info.id);
  return (
    <li className="group relative flex h-full flex-col gap-3 rounded-theme bg-surface p-5 transition-colors hover:bg-surface-2 motion-reduce:transition-none">
      <Icon aria-hidden size={22} className={open ? "text-main" : "text-sub"} />
      <Link href={hrefOf(info.id)} className="text-lg font-medium text-text after:absolute after:inset-0 after:rounded-theme">
        {info.name}
      </Link>
      <p className="flex-1 text-sm text-sub">{info.summary}</p>
      {/* Every card keeps the line, so that nothing moves when the notes have been read. */}
      <p className="min-h-5 text-xs text-sub">
        {unit ? (
          <>
            Best after{" "}
            <Link href={`/vim/${unit.id}/`} className="relative text-text underline decoration-line underline-offset-2 hover:decoration-main">
              {unit.title}
            </Link>
          </>
        ) : info.noKeyboard ? (
          "Works on a phone"
        ) : null}
      </p>
    </li>
  );
}

function Today({ title, children, href, action, primary }: { title: string; children: React.ReactNode; href: string; action: string; primary: boolean }) {
  return (
    <div className="flex h-full flex-col items-start gap-2 rounded-theme border border-line p-6">
      <h2 className="text-lg font-medium text-text">{title}</h2>
      <div className="flex-1 text-text">{children}</div>
      <ButtonLink href={href} variant={primary ? "primary" : "secondary"} className="mt-3">
        {action}
        <ArrowRight aria-hidden className="size-4" />
      </ButtonLink>
    </div>
  );
}

/** Every way to practise Vim, with what is worth doing today on top. */
export function VimPracticeHub() {
  const { ready, notes, met, reviews } = useVimKnowledge();
  const due = reviews.skills.length;
  const habit = ready ? habitToDrop(notes.habits, met) : null;
  const today = ready && (due > 0 || habit !== null);

  return (
    <div className="flex flex-1 flex-col pb-16">
      <PageHeader title="Vim practice" lead="Short rounds, and no clock that hurries you. Pick what you want to get better at.">
        <Link href="/vim/" className="text-sm text-sub hover:text-text">
          To the lessons
        </Link>
      </PageHeader>

      {today && (
        <section aria-label="Today" className="mb-12 grid grid-cols-1 gap-4 md:grid-cols-2">
          {due > 0 && (
            <Today title="Today's reviews" href={hrefOf("review")} action="Start" primary>
              <p>{reviews.welcomeBack ? "Welcome back. Ten to warm up." : due === 1 ? "One command is due. It takes a minute." : `${due} commands are due. Use them once more, and they stay with you.`}</p>
            </Today>
          )}
          {habit && (
            <Today title="A slow way to drop" href={hrefOf("slow")} action="Find the short way" primary={due === 0}>
              <p>{habit.name}</p>
              <p className="mt-1 text-sub">{habit.say}</p>
            </Today>
          )}
        </section>
      )}

      <div className="flex flex-col gap-12">
        {HUB_GROUPS.map((group) => (
          <section key={group.id} aria-labelledby={`group-${group.id}`}>
            <h2 id={`group-${group.id}`} className="text-xl font-semibold text-text">
              {group.title}
            </h2>
            <p className="mb-5 mt-1 text-sub">{group.about}</p>
            <ul className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${group.modes.length % 3 === 0 ? "lg:grid-cols-3" : ""}`}>
              {group.modes.map((id) => (
                <ModeCard key={id} info={vimMode(id)!} open={!ready || isOpen(id, met)} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
