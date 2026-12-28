"use client";

import { ArrowRight } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef } from "react";
import { VIM_SKILLS } from "@/content/vim/skills";
import type { VimUnitMeta } from "@/content/vim/types";
import { VIM_UNITS } from "@/content/vim/units";
import { ButtonLink, Card, Kbd, PageHeader, ProgressBar, buttonClass } from "@/ui";
import { namesOf } from "../commands/names";
import { nextUnitFor } from "../next";
import { VIM_MODES } from "../practice/catalog";
import { localDay } from "@/store/db";
import { useToday, useVimKnowledge, useVimProgress, type VimKnowledgeView, type VimProgressView } from "../useVim";
import { LightsMap } from "./LightsMap";
import { StageMap } from "./StageMap";
import { TryFirst } from "./TryFirst";
import { useHash } from "./useHash";
import { HOW_LIGHTS_GO_ON, habitToDrop, inHours, lightsByStage, minutesUpTo, moreIsDue } from "./view";

const PlacementView = dynamic(() => import("./PlacementView").then((m) => m.PlacementView));

/** The front door of the Vim course: a first try for somebody new, and the way on for a learner. */
export function VimHub() {
  const progress = useVimProgress();
  const knowledge = useVimKnowledge();
  const placing = useHash() === "placement";
  const wasPlacing = useRef(false);
  useEffect(() => {
    if (placing !== wasPlacing.current) window.scrollTo(0, 0);
    wasPlacing.current = placing;
  }, [placing]);

  const ready = progress.ready && knowledge.ready;
  const learner = ready && (progress.started || knowledge.met.size > 0);
  const next = useMemo(() => nextUnitFor(progress.completed, knowledge.notes.placed), [progress.completed, knowledge.notes.placed]);
  if (placing) return <PlacementView />;
  return (
    <div className="pb-16">
      <p className="pt-3 text-sm text-sub">
        Stuck in Vim right now?{" "}
        <Link href="/vim/exit/" className="font-medium text-main underline-offset-4 hover:underline">
          Get out in one minute.
        </Link>
      </p>
      {learner ? <Learner progress={progress} knowledge={knowledge} next={next} /> : <Newcomer live={ready} />}

      <section aria-labelledby="course" className="mt-16">
        <StageMap units={progress.units} aside={progress.aside} next={learner ? next : null} />
      </section>

      <MoreCards />
      <WhichVim />
    </div>
  );
}

function Newcomer({ live }: { live: boolean }) {
  return (
    <div className="grid items-start gap-10 pt-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16 lg:pt-6">
      <div className="flex flex-col items-start gap-5 lg:pt-6">
        <h1 className="text-3xl font-semibold tracking-tight text-text sm:text-4xl">Learn Vim from zero</h1>
        <p className="text-lg leading-relaxed text-text">
          Vim is a way to change text with the keyboard alone. Its keys are short words, and you put them together: <Kbd>ciw</Kbd> says change inside word.
        </p>
        <p className="leading-relaxed text-sub">
          The first days are slower than what you do now. That is normal, and it passes. After it, your hands stay on the keys, and one key does your last change again
          wherever you need it.
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <ButtonLink href="/vim/vim-modes/" variant="primary" size="lg">
            Start from zero
            <ArrowRight aria-hidden className="size-4" />
          </ButtonLink>
          <a href="#placement" className={buttonClass("secondary", "lg")}>
            I know some Vim
          </a>
        </div>
        <p className="text-sm text-sub">
          {VIM_SKILLS.length} commands in {VIM_UNITS.length} units of about ten minutes: about {inHours(minutesUpTo(VIM_UNITS.at(-1)!.id))} in all. Nothing to install.
        </p>
      </div>
      <Card className="p-5 sm:p-6">
        <TryFirst live={live} />
      </Card>
    </div>
  );
}

function Learner({ progress, knowledge, next }: { progress: VimProgressView; knowledge: VimKnowledgeView; next: VimUnitMeta | null }) {
  const stages = useMemo(() => lightsByStage(knowledge.notes.skills), [knowledge.notes.skills]);
  const habit = habitToDrop(knowledge.notes.habits, knowledge.met);
  const keepOldEditor = !progress.completed.has("vim-your-editor") && next !== null && next.number <= VIM_UNITS.findIndex((u) => u.id === "vim-your-editor") + 1;
  return (
    <>
      <PageHeader title="Vim" lead="One unit at a time, and a few commands to come back to each day." />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <ContinueCard progress={progress} next={next} />
        <ReviewCard knowledge={knowledge} />
      </div>
      {progress.aside.map((unit) => (
        <p key={unit.id} className="mt-4 text-sub">
          To read when you like:{" "}
          <Link href={`/vim/${unit.id}/`} className="font-medium text-main underline-offset-4 hover:underline">
            {unit.title}
          </Link>
          . {unit.summary}
        </p>
      ))}
      {habit && (
        <Card className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-sm font-medium text-main">One habit to drop</h2>
            <p className="mt-1 font-medium text-text">{habit.name}</p>
            <p className="mt-1 max-w-2xl text-sub">{habit.say}</p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-3">
            <p className="flex flex-wrap items-center gap-1.5" translate="no">
              <span className="font-mono text-sm text-sub line-through">
                <span className="sr-only">Instead of </span>
                {habit.slow}
              </span>
              <ArrowRight aria-hidden className="mx-1 size-4 text-sub" />
              <span className="sr-only">press </span>
              {namesOf(habit.better).names.map((name) => (
                <Kbd key={name}>{name}</Kbd>
              ))}
            </p>
            <Link href="/vim/practice/slow/" className="text-sm font-medium text-main underline-offset-4 hover:underline">
              Practise it
            </Link>
          </div>
        </Card>
      )}
      <Card className="mt-4">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 className="font-medium text-text">
            Your commands
            <span className="block font-mono text-sm font-normal tabular-nums text-sub sm:ml-3 sm:inline">
              {knowledge.learned.size} of {VIM_SKILLS.length} learned, {knowledge.met.size} met
            </span>
          </h2>
          <Link href="/vim/commands/" className="text-sm font-medium text-main underline-offset-4 hover:underline">
            Every command
          </Link>
        </div>
        {knowledge.learned.size < VIM_SKILLS.length && <p className="-mt-1 mb-4 text-sm text-sub">{HOW_LIGHTS_GO_ON}</p>}
        <LightsMap stages={stages} />
      </Card>
      {keepOldEditor && (
        <p className="mt-4 text-sm text-sub">
          Keep the editor you know for your work until unit {VIM_UNITS.find((u) => u.id === "vim-your-editor")?.number}, Vim in your own editor. Here you learn, there you get things done.
        </p>
      )}
    </>
  );
}

function ContinueCard({ progress, next }: { progress: VimProgressView; next: VimUnitMeta | null }) {
  const done = progress.completed.size;
  return (
    <Card className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-main">{next ? (progress.started ? "Continue" : "Start here") : "Course complete"}</p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-text">
          {next ? (
            <>
              <span className="mr-2 font-mono font-normal text-sub">Unit {next.number}</span>
              {next.title}
            </>
          ) : (
            "You have been through the whole course"
          )}
        </h2>
        <p className="mt-1 text-sub">{next ? next.summary : "Keep your commands fresh with a review each day, and use them in your own editor."}</p>
        <div className="mt-5 max-w-md">
          <ProgressBar value={done / progress.total} label="Vim course progress" />
          <p className="mt-2 text-sm text-sub">
            <span className="font-mono tabular-nums">
              {done} of {progress.total}
            </span>{" "}
            units learned
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-col gap-2">
        {next && (
          <ButtonLink href={`/vim/${next.id}/`} variant="primary" size="lg">
            Open unit {next.number}
            <ArrowRight aria-hidden className="size-4" />
          </ButtonLink>
        )}
        {progress.examPassed && (
          <ButtonLink href="/vim/certificate/" variant={next ? "ghost" : "primary"} size="lg">
            Your certificate
          </ButtonLink>
        )}
      </div>
    </Card>
  );
}

function ReviewCard({ knowledge: { reviews, notes } }: { knowledge: VimKnowledgeView }) {
  const today = useToday();
  const due = reviews.skills.length > 0;
  return (
    <Card className="flex flex-col items-start justify-between gap-5 p-6">
      <div>
        <h2 className="font-medium text-text">{reviews.welcomeBack && due ? "Welcome back" : "Today's reviews"}</h2>
        <p className="mt-1 text-sub">
          {!due
            ? moreIsDue(notes.skills, today, localDay)
              ? "That is enough for today. The rest can wait."
              : "Nothing to come back to today. It is all still fresh."
            : reviews.welcomeBack
              ? `${reviews.skills.length < 10 ? "A few" : "Ten"} commands to warm up, the ones you use most. The rest can wait.`
              : "A few commands you met before, just before you would forget them."}
        </p>
      </div>
      {due ? (
        <ButtonLink href="/vim/practice/review/" variant="secondary" className="bg-surface-2">
          {reviews.welcomeBack ? "Warm up" : "Start the reviews"}
        </ButtonLink>
      ) : (
        <ButtonLink href="/vim/practice/" variant="secondary" className="bg-surface-2">
          Practise something else
        </ButtonLink>
      )}
    </Card>
  );
}

/** Rounds named on the card, for a feeling of what is there. */
const SOME_MODES = ["hop", "edit", "golf", "daily"];

function MoreCards() {
  return (
    <div className="mt-16 grid gap-4 md:grid-cols-2">
      <Card className="flex flex-col items-start gap-4 p-6">
        <div>
          <h2 className="font-semibold text-text">Practice</h2>
          <p className="mt-1 text-sub">{VIM_MODES.length} ways to use what you know: short rounds, real jobs, and one edit a day.</p>
        </div>
        <ul className="flex flex-wrap gap-2">
          {VIM_MODES.filter((m) => SOME_MODES.includes(m.id)).map((m) => (
            <li key={m.id}>
              <Link href={`/vim/practice/${m.id}/`} prefetch={false} className="block rounded-full bg-surface-2 px-3 py-1 text-sm text-text hover:text-main">
                {m.name}
              </Link>
            </li>
          ))}
        </ul>
        <ButtonLink href="/vim/practice/" className="mt-auto bg-surface-2">
          All practice
        </ButtonLink>
      </Card>
      <Card className="flex flex-col items-start gap-4 p-6">
        <div>
          <h2 className="font-semibold text-text">Every command</h2>
          <p className="mt-1 text-sub">
            All {VIM_SKILLS.length}, with a box to try each one. Search by keys or in your own words, like delete to the end. It prints as a cheat sheet.
          </p>
        </div>
        <ButtonLink href="/vim/commands/" className="mt-auto bg-surface-2">
          See the commands
        </ButtonLink>
      </Card>
    </div>
  );
}

function WhichVim() {
  return (
    <section aria-labelledby="which-vim" className="mt-16 max-w-2xl">
      <h2 id="which-vim" className="font-semibold text-text">
        Which Vim is this?
      </h2>
      <p className="mt-2 leading-relaxed text-sub">
        The box on this site is a small Vim made for learning. What its commands do was checked against the real program, Vim 9.1. It does not know every command Vim has, and it
        tells you when it does not know one. What you learn here also works in Neovim and in the Vim mode of VS Code and other editors, and the course says where they differ.
      </p>
      <p className="mt-2 leading-relaxed text-sub">Typid is not connected with the Vim project.</p>
    </section>
  );
}
