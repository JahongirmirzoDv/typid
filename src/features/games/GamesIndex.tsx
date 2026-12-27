"use client";

import { Balloon, Bot, CloudRain, Mountain, Timer, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useSyncStatus } from "@/features/sync/status";
import type { ScoreRow } from "@/store/db";
import { PageHeader } from "@/ui";
import { GAMES, formatScore, type GameSlug } from "./catalog";
import { useAllowed } from "./hooks";
import { alphabetBoard, bestScores } from "./scores";

const ICONS: Readonly<Record<GameSlug, LucideIcon>> = {
  "word-rain": CloudRain,
  alphabet: Timer,
  climber: Mountain,
  balloons: Balloon,
  "bot-race": Bot,
};

type Bests = Partial<Record<GameSlug, ScoreRow>>;

/** The games page: the five games as cards, each with the learner's best score. */
export function GamesIndex() {
  const allowed = useAllowed();
  // `null` until the scores have been read from the browser's database.
  const [bests, setBests] = useState<Bests | null>(null);
  const letters = allowed?.letters.length ?? null;
  const arrived = useSyncStatus((s) => s.arrived);

  useEffect(() => {
    if (letters === null) return;
    let live = true;
    // The sprint card shows the plain A to Z run for the letters this learner plays with.
    bestScores({ alphabet: alphabetBoard("a-z", letters) })
      .then((found) => {
        if (live) setBests(found);
      })
      .catch(() => {
        if (live) setBests({});
      });
    return () => {
      live = false;
    };
  }, [letters, arrived]);

  return (
    <div className="pb-12">
      <PageHeader title="Games" lead="Five small games for a change of pace. Each one is real typing practice, and your best scores are saved." />
      {allowed?.learning && (
        <p className="-mt-4 mb-6 text-sm text-sub">
          The games use the {allowed.letters.length} {allowed.letters.length === 1 ? "letter" : "letters"} you have learned so far, and grow as you learn more.
        </p>
      )}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {GAMES.map((game) => {
          const Icon = ICONS[game.slug];
          const best = bests?.[game.slug];
          return (
            <li key={game.slug}>
              <Link
                href={`/games/${game.slug}/`}
                className="group flex h-full flex-col rounded-theme bg-surface p-5 transition-colors hover:bg-surface-2"
              >
                <Icon aria-hidden size={28} className="text-main" />
                <h2 className="mt-4 text-lg font-semibold text-text">{game.title}</h2>
                <p className="mt-1 text-sub">{game.tagline}</p>
                <p className="mt-auto pt-6 text-sm text-sub">
                  {bests === null ? (
                    <span>&nbsp;</span>
                  ) : best ? (
                    <>
                      Best <span className="ml-1 font-mono tabular-nums text-text">{formatScore(game.slug, best.score)}</span>
                    </>
                  ) : (
                    "Not played yet"
                  )}
                </p>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
