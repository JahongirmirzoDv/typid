"use client";

import { useEffect, useMemo, useState } from "react";
import { getValue, setValue } from "@/store/db";
import { Segmented } from "@/ui";
import { gameBySlug, type GameInfo, type GameSlug } from "./catalog";
import type { GameDef } from "./engine";
import { GameShell } from "./GameShell";
import { allowedNote, useAllowed, useWords } from "./hooks";
import {
  ALPHABET_VARIANTS,
  createAlphabet,
  keyAlphabet,
  medalFor,
  stepAlphabet,
  timeMs,
  type AlphabetState,
  type AlphabetVariant,
} from "./models/alphabet";
import { createBalloons, keyBalloons, stepBalloons, type BalloonsState } from "./models/balloons";
import { createClimber, keyClimber, stepClimber, type ClimberState } from "./models/climber";
import { createWordRain, keyWordRain, stepWordRain, type WordRainState } from "./models/wordRain";
import { alphabetBoard } from "./scores";
import { AlphabetView } from "./views/AlphabetView";
import { BalloonsView } from "./views/BalloonsView";
import { ClimberView } from "./views/ClimberView";
import { WordRainView } from "./views/WordRainView";

function info(slug: GameSlug): GameInfo {
  return gameBySlug(slug) as GameInfo;
}

const WORD_RAIN = info("word-rain");
const ALPHABET = info("alphabet");
const CLIMBER = info("climber");
const BALLOONS = info("balloons");

/** Words fall; type them away before they land. */
export function WordRainGame() {
  const allowed = useAllowed();
  const pool = useWords("5k");

  const def = useMemo<GameDef<WordRainState> | null>(() => {
    if (!allowed || !pool) return null;
    const config = { words: pool, letters: allowed.letters };
    return {
      create: (rng) => createWordRain(config, rng),
      step: stepWordRain,
      key: keyWordRain,
      isOver: (s) => s.status === "over",
      score: (s) => s.score,
      tally: (s) => ({ durationMs: s.elapsedMs, correct: s.letters, wrong: s.mistakes }),
      info: (s) => ({ wave: s.wave, words: s.cleared }),
      facts: (s) => [
        { label: "Words", value: String(s.cleared) },
        { label: "Best combo", value: `×${s.bestCombo}` },
        { label: "Wave", value: String(s.wave) },
      ],
      headline: () => "Three words landed",
    };
  }, [allowed, pool]);

  return (
    <GameShell info={WORD_RAIN} def={def} note={allowedNote(allowed)}>
      {(engine) => <WordRainView engine={engine} />}
    </GameShell>
  );
}

/** Where the last chosen sprint variant is kept, so it is still chosen on the next visit. */
const VARIANT_KEY = "games.alphabet.variant";

function isVariant(value: unknown): value is AlphabetVariant {
  return ALPHABET_VARIANTS.some((v) => v.id === value);
}

const MEDAL_HEADLINE = { gold: "Gold medal!", silver: "Silver medal!", bronze: "Bronze medal!" } as const;

/** Type the alphabet against the clock. */
export function AlphabetGame() {
  const allowed = useAllowed();
  // `null` until the variant chosen last time has been read, so a round never starts and is then swapped for another.
  const [chosen, setVariant] = useState<AlphabetVariant | null>(null);
  const variant = chosen ?? "a-z";

  // Stored data is read only after the page has loaded.
  useEffect(() => {
    let live = true;
    getValue<unknown>(VARIANT_KEY)
      .then((saved) => {
        if (live) setVariant((now) => now ?? (isVariant(saved) ? saved : "a-z"));
      })
      .catch(() => {
        // Not readable: A to Z it is.
        if (live) setVariant((now) => now ?? "a-z");
      });
    return () => {
      live = false;
    };
  }, []);

  const choose = (next: AlphabetVariant) => {
    setVariant(next);
    setValue(VARIANT_KEY, next, Date.now()).catch(() => {
      // Not saved: the choice still holds for this visit.
    });
  };

  const def = useMemo<GameDef<AlphabetState> | null>(() => {
    if (!allowed || chosen === null) return null;
    const variant = chosen;
    const config = { variant, letters: allowed.letters };
    return {
      create: (rng) => createAlphabet(config, rng),
      step: stepAlphabet,
      key: keyAlphabet,
      isOver: (s) => s.status === "over",
      score: (s) => timeMs(s),
      tally: (s) => ({ durationMs: s.elapsedMs, correct: s.index, wrong: s.mistakes }),
      board: alphabetBoard(variant, allowed.letters.length),
      info: (s) => ({ variant, letters: allowed.letters.length, mistakes: s.mistakes }),
      facts: (s) => [{ label: "Wrong keys", value: String(s.mistakes) }],
      headline: (s) => {
        const medal = medalFor(timeMs(s), s.keys.length);
        return medal ? MEDAL_HEADLINE[medal] : "Done! Go again for a medal";
      },
    };
  }, [allowed, chosen]);

  const options = (
    <div className="flex flex-col gap-2">
      <Segmented
        label="Order of the letters"
        value={variant}
        onChange={choose}
        options={ALPHABET_VARIANTS.map((v) => ({ value: v.id, label: v.label }))}
      />
      <p className="text-sm text-sub">{ALPHABET_VARIANTS.find((v) => v.id === variant)?.about}</p>
    </div>
  );

  return (
    <GameShell info={ALPHABET} def={def} note={allowedNote(allowed)} options={options}>
      {(engine, best) => <AlphabetView engine={engine} bestMs={best ? best.score : null} />}
    </GameShell>
  );
}

/** Climb a wall of text ahead of the lava. */
export function ClimberGame() {
  const allowed = useAllowed();
  const pool = useWords("1k");

  const def = useMemo<GameDef<ClimberState> | null>(() => {
    if (!allowed || !pool) return null;
    const config = { letters: allowed.letters, capitals: allowed.capitals, punctuation: allowed.symbols, words: pool };
    return {
      create: (rng) => createClimber(config, rng),
      step: stepClimber,
      key: keyClimber,
      isOver: (s) => s.status === "over",
      score: (s) => s.score,
      tally: (s) => ({ durationMs: s.elapsedMs, correct: s.steps, wrong: s.mistakes }),
      info: (s) => ({ mistakes: s.mistakes }),
      facts: (s) => [
        { label: "Slips", value: String(s.mistakes) },
        { label: "Time", value: `${Math.round(s.elapsedMs / 1000)} s` },
      ],
      headline: () => "The lava caught up",
    };
  }, [allowed, pool]);

  return (
    <GameShell info={CLIMBER} def={def} note={allowedNote(allowed)}>
      {(engine) => <ClimberView engine={engine} />}
    </GameShell>
  );
}

/** Pop balloons by typing the character each one carries. */
export function BalloonsGame() {
  const allowed = useAllowed();

  const def = useMemo<GameDef<BalloonsState> | null>(() => {
    if (!allowed) return null;
    const config = { letters: allowed.letters, digits: allowed.digits, symbols: allowed.symbols };
    return {
      create: (rng) => createBalloons(config, rng),
      step: stepBalloons,
      key: keyBalloons,
      isOver: (s) => s.status === "over",
      score: (s) => s.score,
      tally: (s) => ({ durationMs: s.elapsedMs, correct: s.popped, wrong: s.mistakes }),
      info: (s) => ({ popped: s.popped, streak: s.bestStreak }),
      facts: (s) => [
        { label: "Popped", value: String(s.popped) },
        { label: "Best streak", value: String(s.bestStreak) },
      ],
      headline: () => "Five balloons got away",
    };
  }, [allowed]);

  return (
    <GameShell info={BALLOONS} def={def} note={allowedNote(allowed)}>
      {(engine) => <BalloonsView engine={engine} />}
    </GameShell>
  );
}
