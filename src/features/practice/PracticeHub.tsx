"use client";

import {
  ArrowLeftRight,
  AtSign,
  BookOpen,
  Brain,
  Calculator,
  CalendarDays,
  CaseSensitive,
  Code,
  Combine,
  Copy,
  Crosshair,
  Ear,
  Eye,
  EyeOff,
  FileText,
  Flag,
  Footprints,
  Gauge,
  GraduationCap,
  Hand,
  Hash,
  Keyboard,
  Layers,
  Lightbulb,
  Link2,
  ListX,
  PenLine,
  Pilcrow,
  Quote,
  Rows3,
  ShieldCheck,
  Sparkles,
  Target,
  Timer,
  Trophy,
  Undo2,
  Zap,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useCourse } from "@/features/learn/useCourse";
import { canSpeak } from "@/features/recall/speech";
import { useSyncStatus } from "@/features/sync/status";
import { useSettingsReady } from "@/features/test/useTestData";
import { useHydrated } from "@/lib/useHydrated";
import { db } from "@/store/db";
import { useProgress } from "@/store/progress";
import { useSettings } from "@/store/settings";
import { PageHeader, Switch } from "@/ui";
import { GROUPS, entriesOfGroup, hrefOf, isWriting, resultModeOf } from "./catalog";
import { bestByMode, showsEverything, starterCards } from "./hub";
import type { CatalogEntry } from "./types";

const ICON: Readonly<Record<string, LucideIcon>> = {
  sprint: Zap,
  "top-words": Timer,
  bursts: Sparkles,
  race: Trophy,
  "zero-mistake": ShieldCheck,
  "must-correct": Undo2,
  "slow-steady": Gauge,
  blind: EyeOff,
  trainer: Target,
  "missed-words": ListX,
  "slow-pairs": Link2,
  "pick-key": Crosshair,
  finger: Hand,
  row: Rows3,
  "known-keys": GraduationCap,
  bigrams: Combine,
  trigrams: Layers,
  doubles: Copy,
  "one-hand": ArrowLeftRight,
  capitals: CaseSensitive,
  punctuation: Pilcrow,
  numbers: Hash,
  symbols: AtSign,
  numpad: Calculator,
  quotes: Quote,
  books: BookOpen,
  "own-text": FileText,
  "your-words": PenLine,
  code: Code,
  dictation: Ear,
  "read-ahead": Eye,
  memory: Lightbulb,
  daily: CalendarDays,
  // The other things a beginner sees.
  lesson: Footprints,
  recall: Brain,
  test: Keyboard,
};

const CARD = "group flex h-full flex-col gap-3 rounded-theme bg-surface p-5";

function Card({
  id,
  title,
  about,
  href,
  foot,
}: {
  id: string;
  title: string;
  about: string;
  /** Null when there is nothing behind the card yet; `about` then says when there is. */
  href: string | null;
  foot?: React.ReactNode;
}) {
  const Icon = ICON[id] ?? Flag;
  const inside = (
    <>
      <Icon aria-hidden size={22} className={href === null ? "text-sub" : "text-main"} />
      <span className={`text-lg font-medium ${href === null ? "text-sub" : "text-text"}`}>{title}</span>
      <span className="flex-1 text-sm text-sub">{about}</span>
      {foot}
    </>
  );
  if (href === null) return <div className={CARD}>{inside}</div>;
  return (
    <Link href={href} className={`${CARD} hover:bg-surface-2`}>
      {inside}
    </Link>
  );
}

function ModeCard({ entry, best }: { entry: CatalogEntry; best: number | undefined }) {
  return (
    <Card
      id={entry.id}
      title={entry.title}
      about={entry.about}
      href={hrefOf(entry)}
      foot={
        <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs text-sub">
          <span>{entry.trains}</span>
          {best !== undefined && (
            <span>
              Best <span className="font-mono tabular-nums text-text">{Math.round(best)}</span> wpm
            </span>
          )}
        </span>
      }
    />
  );
}

/**
 * The practice hub: every mode as a card, in five groups. Before the alphabet
 * checkpoint it shows four things and a switch to show the rest.
 */
export function PracticeHub() {
  const hydrated = useHydrated();
  const settingsReady = useSettingsReady();
  const course = useCourse();
  const profile = useProgress((s) => s.profile);
  const showAll = useSettings((s) => s.showAllPractice);
  const setSetting = useSettings((s) => s.set);
  const [bests, setBests] = useState<Record<string, number>>({});
  const arrived = useSyncStatus((s) => s.arrived);
  const switchBox = useRef<HTMLDivElement>(null);
  /** Set when the switch is used while it has the focus: how to give the focus to the switch in its new place. */
  const handOver = useRef<FocusOptions | null>(null);

  // Until saved progress is read the page shows the beginner's view, as the prerendered page does.
  const known = hydrated && settingsReady && course.ready;
  const who = { completed: course.completedUnitIds, profile };
  const everything = known && showsEverything({ ...who, showAll });
  /** True when the learner still has the choice: the alphabet checkpoint is not passed. */
  const canChoose = known && !showsEverything({ ...who, showAll: false });
  const speech = hydrated ? canSpeak() : true;

  useEffect(() => {
    if (!hydrated) return;
    let live = true;
    db()
      .results.where("kind")
      .equals("practice")
      .toArray()
      .then((rows) => live && setBests(bestByMode(rows)))
      .catch(() => {
        // No stored results to show: the cards simply have no best yet.
      });
    return () => {
      live = false;
    };
  }, [hydrated, arrived]);

  // The switch sits under the four cards, and in the page header once everything shows. It is a
  // new element in each place, so the focus is handed on: a keyboard user keeps their place.
  useEffect(() => {
    const how = handOver.current;
    handOver.current = null;
    if (how) switchBox.current?.querySelector<HTMLElement>('[role="switch"]')?.focus(how);
  }, [everything]);

  const showEverything = (className: string) => (
    <div ref={switchBox} className={className}>
      <Switch
        checked={showAll}
        onChange={(on) => {
          const used = document.activeElement;
          // Only someone using the keyboard needs the page moved to where the switch now is.
          handOver.current = used && switchBox.current?.contains(used) ? { preventScroll: !used.matches(":focus-visible") } : null;
          setSetting("showAllPractice", on);
        }}
        label="Show everything"
        hint={everything ? undefined : "Every practice mode, including ones that use keys you have not learned yet."}
      />
    </div>
  );

  return (
    <div className="flex flex-1 flex-col pb-16">
      <PageHeader
        title="Practice"
        lead={
          everything
            ? "Pick what you want to work on. Every mode is a short run."
            : "A few good ways to practise while you learn the keys."
        }
      >
        {everything && canChoose && showEverything("w-full max-w-xs")}
      </PageHeader>

      {!everything && (
        <>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {starterCards({ knownKeys: course.knownKeys, next: course.nextUnit }).map((entry) => (
              <li key={entry.id}>
                <Card id={entry.id} title={entry.title} about={entry.about} href={entry.href} />
              </li>
            ))}
          </ul>
          <p className="mb-4 mt-8 text-text">
            The rest of the practice modes appear after the alphabet checkpoint. Turn on Show everything to see them now.
          </p>
          {showEverything("max-w-md")}
        </>
      )}

      {everything &&
        GROUPS.map((group) => {
          const entries = entriesOfGroup(group.id).filter((e) => speech || e.id !== "dictation");
          return (
            <section key={group.id} aria-labelledby={`group-${group.id}`} className="mb-12">
              <h2 id={`group-${group.id}`} className="text-xl font-semibold tracking-tight text-text">
                {group.title}
              </h2>
              <p className="mb-4 mt-1 text-sm text-sub">{group.about}</p>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {entries.map((entry) => (
                  <li key={entry.id}>
                    {/* Writing has no best: two words typed fast would beat every real answer. */}
                    <ModeCard entry={entry} best={isWriting(entry) ? undefined : bests[resultModeOf(entry)]} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
    </div>
  );
}
