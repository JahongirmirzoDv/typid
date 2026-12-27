"use client";

import {
  Ear,
  Hand,
  Lightbulb,
  MousePointerClick,
  Move,
  Pointer,
  Search,
  Timer,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useKnowledge } from "@/features/learn/knowledge";
import { useCourse } from "@/features/learn/useCourse";
import { useSyncStatus } from "@/features/sync/status";
import { useHydrated } from "@/lib/useHydrated";
import { PageHeader, ProgressBar } from "@/ui";
import { getAllKeysPref, getBests, setAllKeysPref } from "./best";
import { EXERCISES, type ExerciseId, type LightName } from "./exercises";
import { KeySetPicker } from "./KeySetPicker";
import { chooseKeys, taughtKeys } from "./keyset";
import { bestLine } from "./Result";
import { lightsFor, type BestScore } from "./score";
import { useLook } from "./useLook";

const ICON: Readonly<Record<ExerciseId, LucideIcon>> = {
  find: Search,
  place: MousePointerClick,
  name: Lightbulb,
  finger: Hand,
  sweep: Pointer,
  neighbours: Move,
  fill: Timer,
  dictation: Ear,
};

const LIGHT: Readonly<Record<LightName, string>> = {
  place: "Place light",
  finger: "Finger light",
  fluency: "Fluency light",
};

/** The Recall page: the eight memory exercises, and how many keys are fully learned. */
export function RecallHub() {
  const hydrated = useHydrated();
  const look = useLook();
  const layoutId = look.layout.id;
  // Bests and lights are read again when syncing brought something in. The old ones stay until then.
  const arrived = useSyncStatus((s) => s.arrived);
  const knowledge = useKnowledge(layoutId, arrived);
  const course = useCourse();

  /** The learner's "All keys" choice; `null` until it has been read. */
  const [allKeys, setAllKeys] = useState<boolean | null>(null);
  const [bests, setBests] = useState<Partial<Record<ExerciseId, BestScore>>>({});

  useEffect(() => {
    let alive = true;
    getAllKeysPref()
      .then((on) => alive && setAllKeys(on))
      .catch(() => alive && setAllKeys(false));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    getBests(layoutId)
      .then((stored) => alive && setBests(stored))
      .catch(() => alive && setBests({}));
    return () => {
      alive = false;
    };
  }, [layoutId, arrived]);

  const ready = hydrated && course.ready && knowledge.ready && allKeys !== null;
  const chosen = chooseKeys(look.layout, course.knownKeys, allKeys === true);
  const lights = lightsFor(chosen.keys, knowledge.list);

  const toggleAllKeys = (on: boolean) => {
    setAllKeys(on);
    void setAllKeysPref(on, Date.now()).catch(() => {});
  };

  return (
    <div className="flex flex-1 flex-col pb-16">
      <PageHeader
        title="Recall"
        lead="Eight short memory exercises. They teach you where every key is and which finger presses it, so you never have to look down."
      />

      <section aria-label="Your keys" className="mb-10 grid min-h-40 gap-8 md:grid-cols-2">
        {ready && (
          <>
            <div className="flex flex-col gap-3">
              <p className="text-lg text-text">
                <span className="font-mono text-3xl tabular-nums text-main">{lights.learned}</span> of{" "}
                <span className="font-mono tabular-nums">{lights.total}</span> keys fully learned
              </p>
              <ProgressBar
                value={lights.total > 0 ? lights.learned / lights.total : 0}
                label="Keys fully learned"
                className="max-w-sm"
              />
              <p className="max-w-md text-sm text-sub">
                A key is fully learned when its three lights are on. So far: Place{" "}
                <span className="font-mono tabular-nums text-text">{lights.place}</span>, Finger{" "}
                <span className="font-mono tabular-nums text-text">{lights.finger}</span>, Fluency{" "}
                <span className="font-mono tabular-nums text-text">{lights.fluency}</span>.{" "}
                <Link href="/stats/" className="rounded-sm text-main underline underline-offset-4">
                  See every key
                </Link>
              </p>
            </div>
            <KeySetPicker
              layout={look.layout}
              source={chosen.source}
              keys={chosen.keys}
              hasTaught={taughtKeys(look.layout, course.knownKeys).length > 0}
              allKeys={allKeys === true}
              onAllKeys={toggleAllKeys}
            />
          </>
        )}
      </section>

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {EXERCISES.map((exercise) => {
          const Icon = ICON[exercise.id];
          const best = ready ? bests[exercise.id] : undefined;
          return (
            <li key={exercise.id}>
              <Link
                href={`/recall/${exercise.id}/`}
                className="group flex h-full flex-col gap-3 rounded-theme bg-surface p-5 hover:bg-surface-2"
              >
                <Icon aria-hidden size={22} className="text-main" />
                <span className="text-lg font-medium text-text">{exercise.name}</span>
                <span className="flex-1 text-sm text-sub">{exercise.about}</span>
                <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs text-sub">
                  <span>{LIGHT[exercise.light]}</span>
                  {best ? (
                    <span>
                      Best <span className="font-mono tabular-nums text-text">{bestLine(best)}</span>
                    </span>
                  ) : (
                    <span>Not played yet</span>
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
