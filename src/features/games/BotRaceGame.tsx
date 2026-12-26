"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { tokenize } from "@/engine/generate/text";
import { createRng } from "@/engine/rng";
import { TypingSession } from "@/engine/session";
import { completeRun } from "@/features/progress/complete";
import { TypingArea, useRun, type FinishedRun } from "@/features/typing";
import { getValue, recentResults, setValue } from "@/store/db";
import { Button, Kbd, toast } from "@/ui";
import { gameBySlug, type GameInfo } from "./catalog";
import { ENTER_GRACE_MS, keyboardIsTaken } from "./GameShell";
import { useAllowed, useBoard, useWords } from "./hooks";
import {
  DEFAULT_WPM,
  FACTOR_KEY,
  averageWpm,
  botFinishMs,
  createRace,
  makeBots,
  nextFactor,
  placeOf,
  playerTyped,
  raceLength,
  raceText,
  sanitizeFactor,
  stepRace,
  type Bot,
  type RaceQuote,
  type RaceState,
} from "./models/botRace";
import { GameFrame, ResultPanel, StartPanel } from "./parts";
import { recordScore, type Recorded } from "./scores";

const INFO = gameBySlug("bot-race") as GameInfo;

/** How many recent results are looked at for the learner's speed. */
const RESULTS_READ = 60;

const PLACE_HEADLINE = ["You won the race!", "Second place", "Third place", "Fourth place"] as const;
const PLACE_SHORT = ["1st", "2nd", "3rd", "4th"] as const;

type RacePhase = "start" | "racing" | "over";

/** What the bots are set from: the learner's recent speed and the stored factor. */
interface Setup {
  wpm: number;
  factor: number;
}

interface Race {
  seed: string;
  bots: Bot[];
}

interface Result {
  run: Pick<FinishedRun, "record" | "stats" | "failed">;
  bots: Bot[];
  total: number;
  place: number;
  recorded: Recorded | null;
  xp: number | null;
  saving: boolean;
}

/** A fresh seed for a fresh text. Called when a race starts, never while drawing. */
function newSeed(): string {
  return Math.random().toString(36).slice(2, 10);
}

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)} s`;
}

/** The quotes, fetched as their own chunk. `null` until they arrive; an empty list if they cannot be fetched. */
function useRaceQuotes(): readonly RaceQuote[] | null {
  const [quotes, setQuotes] = useState<readonly RaceQuote[] | null>(null);
  useEffect(() => {
    let live = true;
    import("@/content/quotes.json")
      .then((file) => {
        if (live) setQuotes(file.default as RaceQuote[]);
      })
      .catch(() => {
        // No quotes: the race is run over common words instead.
        if (live) setQuotes([]);
      });
    return () => {
      live = false;
    };
  }, []);
  return quotes;
}

/** Race three bots through a short text, typed on the ordinary typing surface. */
export function BotRaceGame() {
  const allowed = useAllowed();
  const pool = useWords("1k");
  const quotes = useRaceQuotes();

  const [phase, setPhase] = useState<RacePhase>("start");
  const [setup, setSetup] = useState<Setup | null>(null);
  const [race, setRace] = useState<Race | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [version, setVersion] = useState(0);
  const board = useBoard(INFO.slug, undefined, version);

  const raceRef = useRef<RaceState | null>(null);
  const startedAt = useRef<number | null>(null);
  const typed = useRef(0);
  const overAt = useRef(0);
  const barRefs = useRef<(HTMLDivElement | null)[]>([]);

  // The learner's recent speed and the factor, read again after every race.
  useEffect(() => {
    let live = true;
    Promise.all([recentResults({ limit: RESULTS_READ }), getValue<unknown>(FACTOR_KEY)])
      .then(([rows, factor]) => {
        if (live) setSetup({ wpm: averageWpm(rows), factor: sanitizeFactor(factor) });
      })
      .catch(() => {
        if (live) setSetup((s) => s ?? { wpm: DEFAULT_WPM, factor: 1 });
      });
    return () => {
      live = false;
    };
  }, [version]);

  const ready = allowed !== null && pool !== null && quotes !== null && setup !== null;

  const text = useMemo(() => {
    if (!race || !allowed || !pool || !quotes) return null;
    // Digits ride along with the other marks: a quote keeps the ones that were taught.
    const symbols = [...allowed.symbols, ...allowed.digits];
    return raceText(
      { quotes, words: pool, letters: allowed.letters, capitals: allowed.capitals, symbols, learning: allowed.learning },
      createRng(`bot-race:${race.seed}`),
    );
  }, [race, allowed, pool, quotes]);
  const tokens = useMemo(() => (text ? tokenize(text.text) : []), [text]);
  const total = useMemo(() => raceLength(tokens.map((t) => t.text)), [tokens]);

  // Wrong keys are refused, so the text on screen is always right and the race is decided by speed alone.
  const { session } = useRun(
    () => new TypingSession(tokens, { onError: "stopLetter", backspace: "off", end: { kind: "text" }, fail: "none" }),
    `${race?.seed ?? ""}|${total}`,
  );

  const begin = () => {
    if (!ready || !setup) return;
    setResult(null);
    setRace({ seed: newSeed(), bots: makeBots(setup.wpm, setup.factor) });
    setPhase("racing");
  };

  /** Leaves a race half way. The session's clock cannot be paused, so a stopped race starts over. */
  const stop = () => {
    setPhase("start");
    setRace(null);
  };

  const finish = (run: FinishedRun) => {
    if (!race || !setup) return;
    const at = Date.now();
    overAt.current = performance.now();
    const place = placeOf(run.stats.durationMs, race.bots, total);
    const factor = nextFactor(setup.factor, place === 1);
    const quoteId = text?.quoteId;
    setSetup({ ...setup, factor });
    setResult({ run, bots: race.bots, total, place, recorded: null, xp: null, saving: true });
    setPhase("over");
    void (async () => {
      let recorded: Recorded | null = null;
      let xp: number | null = null;
      try {
        await setValue(FACTOR_KEY, factor, at);
        recorded = await recordScore(INFO.slug, run.stats.wpm, { at, info: { place } });
        const done = await completeRun({ kind: "game", mode: INFO.slug, run, info: { place, ...(quoteId ? { quoteId } : {}) }, at });
        xp = done.award.xp;
      } catch {
        if (!recorded) toast("This race could not be saved on this device.", "error");
      }
      setResult((r) => (r && r.run === run ? { ...r, recorded, xp, saving: false } : r));
      setVersion((v) => v + 1);
    })();
  };

  // Latest actions, so the listeners below are attached once per phase.
  const act = useRef({ begin, stop });
  useEffect(() => {
    act.current = { begin, stop };
  });

  // The bots run from the learner's first key; the bars follow everyone.
  useEffect(() => {
    if (phase !== "racing" || !race || total <= 0) return;
    raceRef.current = createRace(total, race.bots);
    startedAt.current = null;
    typed.current = 0;
    let last = performance.now();
    let raf = 0;
    const loop = () => {
      const now = performance.now();
      const state = raceRef.current;
      if (state && startedAt.current !== null && state.status === "racing") {
        raceRef.current = stepRace(state, now - Math.max(last, startedAt.current));
      }
      last = now;
      const shown = raceRef.current;
      if (shown) {
        const bars = barRefs.current;
        if (bars[0]) bars[0].style.width = `${shown.player.progress * 100}%`;
        shown.bots.forEach((bot, i) => {
          const bar = bars[i + 1];
          if (bar) bar.style.width = `${bot.progress * 100}%`;
        });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase, race, total]);

  // Enter starts a race; Escape or a hidden tab stops one.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey || keyboardIsTaken()) return;
      if (phase === "racing") {
        if (e.key === "Escape") {
          e.preventDefault();
          act.current.stop();
        }
        return;
      }
      if (e.key !== "Enter" || e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("button, a, input, textarea, select, summary, [contenteditable='true']")) return;
      if (phase === "over" && performance.now() - overAt.current < ENTER_GRACE_MS) return;
      e.preventDefault();
      act.current.begin();
    };
    const onHide = () => {
      if (document.hidden && phase === "racing") act.current.stop();
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [phase]);

  const best = board === null ? null : board[0];

  if (phase === "racing" && race && text && total > 0) {
    const racers = [{ name: "You", wpm: null as number | null }, ...race.bots];
    return (
      <GameFrame info={INFO}>
        <div className="flex flex-col gap-10">
          <div className="dim-while-typing grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-3 text-sm">
            {racers.map((racer, i) => (
              <div key={racer.name} className="contents">
                <span className={i === 0 ? "font-medium text-main" : "text-sub"}>
                  {racer.name}
                  {racer.wpm !== null && <span className="ml-2 font-mono tabular-nums">{Math.round(racer.wpm)}</span>}
                </span>
                <div aria-hidden className="h-2.5 overflow-hidden rounded-full bg-surface">
                  <div
                    ref={(el) => {
                      barRefs.current[i] = el;
                    }}
                    className={`h-full w-0 rounded-full ${i === 0 ? "bg-main" : "bg-sub"}`}
                  />
                </div>
              </div>
            ))}
          </div>
          <TypingArea
            key={race.seed}
            session={session}
            lines={3}
            onStart={() => {
              startedAt.current = performance.now();
            }}
            onKeystroke={(k) => {
              if (!k.correct || k.blocked || !raceRef.current) return;
              typed.current += 1;
              raceRef.current = playerTyped(raceRef.current, typed.current);
            }}
            onFinish={finish}
            label="Bot Race. Type the text shown to race the bots. Press Escape to stop the race."
          />
          <div className="dim-while-typing flex flex-wrap items-center justify-between gap-4 text-sm text-sub">
            <span>
              The numbers are each bot&apos;s speed in words per minute. <Kbd>Esc</Kbd> stops the race.
            </span>
            <Button size="sm" variant="ghost" onClick={stop}>
              Stop the race
            </Button>
          </div>
        </div>
      </GameFrame>
    );
  }

  if (phase === "over" && result) {
    const { run, place, recorded } = result;
    const won = place === 1;
    const standings = [
      { name: "You", wpm: run.stats.wpm, ms: run.stats.durationMs, you: true },
      ...result.bots.map((b) => ({ name: b.name, wpm: b.wpm, ms: botFinishMs(b.wpm, result.total), you: false })),
    ].sort((a, b) => a.ms - b.ms || (a.you ? 1 : -1));
    const known = recorded ? (recorded.isBest ? run.stats.wpm : (recorded.previousBest?.score ?? run.stats.wpm)) : (best?.score ?? null);
    return (
      <GameFrame info={INFO}>
        <ResultPanel
          info={INFO}
          headline={PLACE_HEADLINE[place - 1] ?? PLACE_HEADLINE[3]}
          score={run.stats.wpm}
          best={result.saving ? undefined : known}
          isBest={recorded?.isBest === true}
          facts={[
            { label: "Accuracy", value: `${Math.round(run.stats.accuracy)}%` },
            { label: "Place", value: `${PLACE_SHORT[place - 1] ?? "4th"} of 4` },
          ]}
          top={recorded?.top ?? board}
          highlightId={recorded?.row.id}
          xp={result.xp}
          onAgain={begin}
          againLabel="Race again"
        >
          <ol className="divide-y divide-line/60">
            {standings.map((s, i) => (
              <li key={s.name} className={`flex items-baseline gap-4 py-1.5 ${s.you ? "text-main" : "text-text"}`}>
                <span className="w-5 font-mono tabular-nums text-sub">{i + 1}</span>
                <span>{s.name}</span>
                <span className="ml-auto font-mono tabular-nums">{Math.round(s.wpm)} wpm</span>
                <span className="w-16 text-right font-mono text-sm tabular-nums text-sub">{seconds(s.ms)}</span>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-sm text-sub">
            {won ? "You beat all three, so the bots will be 5% faster next time." : "The bots will ease off by 3% next time."}
          </p>
        </ResultPanel>
      </GameFrame>
    );
  }

  const botsNote = setup
    ? `This race the bots run at ${makeBots(setup.wpm, setup.factor)
        .map((b) => Math.round(b.wpm))
        .join(", ")
        .replace(/, (\d+)$/, " and $1")} words per minute.`
    : null;
  const note = [botsNote, allowed?.learning ? "The text uses only the letters you have learned so far." : null].filter(Boolean).join(" ");

  return (
    <GameFrame info={INFO}>
      <StartPanel info={INFO} best={best} note={note || null} ready={ready} onStart={begin} startLabel="Start the race" />
    </GameFrame>
  );
}
