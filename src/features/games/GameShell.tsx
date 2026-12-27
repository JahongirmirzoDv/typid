"use client";

import { Pause } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { completeRun } from "@/features/progress/complete";
import { playKey } from "@/features/typing/sound";
import type { ScoreRow } from "@/store/db";
import { getSettings } from "@/store/settings";
import { useUi } from "@/store/ui";
import { Button, Kbd, toast } from "@/ui";
import type { GameInfo } from "./catalog";
import type { BaseState, GameDef, GameEngine } from "./engine";
import { useBoard, useEngine, useVisibleHeight } from "./hooks";
import { KeyInput, type KeyInputHandle } from "./KeyInput";
import { GameFrame, PauseOverlay, ResultPanel, StartPanel } from "./parts";
import { gameRun } from "./run";
import { recordScore, type Recorded } from "./scores";

/** Keys pressed in the heat of the last moment must not start the next round. */
export const ENTER_GRACE_MS = 600;

/**
 * One of the game's own choices that is already made, such as the order of
 * the letters just picked with the mouse. A click leaves the focus on it, and
 * pressing it again would change nothing, so Enter there starts the round as
 * it does anywhere else on the page. A choice not yet made keeps Enter: the
 * first press makes the choice, the next one starts.
 */
const MADE_CHOICE = '[data-game-choices] [role="radio"][aria-checked="true"]';

/** What a game reports when a key was wrong, or something was lost. */
const WRONG_EVENTS: ReadonlySet<string> = new Set(["wrong", "fall", "lost", "escape"]);
/** What a game reports when a key did its job. */
const RIGHT_EVENTS: ReadonlySet<string> = new Set(["hit", "pop", "step"]);

interface Result<S> {
  state: S;
  /** The board the round was played on. Another may be chosen before the next round. */
  board: string | undefined;
  score: number;
  headline: string;
  facts: { label: string; value: string }[];
  /** Where the score stands, once saved. */
  recorded: Recorded | null;
  xp: number | null;
  /** A round with no right key is shown but not saved. */
  saved: "saving" | "saved" | "skipped" | "failed";
}

/** True when a dialog or the command palette is open: the keyboard belongs to it. */
export function keyboardIsTaken(): boolean {
  return useUi.getState().paletteOpen || document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]') !== null;
}

/**
 * Everything around an arcade game: the start screen with its rules, the
 * keyboard, pausing (Escape, a hidden tab, or the focus going elsewhere), and
 * the result with the best score and the top five. The game itself is a model
 * (`def`) and a view (`children`) that draws it.
 */
export function GameShell<S extends BaseState>({
  info,
  def,
  note,
  options,
  children,
}: {
  info: GameInfo;
  /** The game to run, from the next round on; `null` while its data is still loading. */
  def: GameDef<S> | null;
  /** A line on the start screen about this learner's version of the game. */
  note?: string | null;
  /** Choices on the start screen, offered again after a round. */
  options?: ReactNode;
  /** Draws the game. Rendered only while a round is on. `best` is the best saved score (`null` while loading). */
  children(engine: GameEngine<S>, best: ScoreRow | null | undefined): ReactNode;
}) {
  const inputRef = useRef<KeyInputHandle>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const overAt = useRef(0);
  const [result, setResult] = useState<Result<S> | null>(null);
  const [version, setVersion] = useState(0);

  const finish = (state: S, played: GameDef<S>) => {
    const at = Date.now();
    overAt.current = performance.now();
    const score = played.score(state);
    const tally = played.tally(state);
    // On a phone this puts the keyboard away, so the result can be read.
    inputRef.current?.blur();
    const shown = { state, board: played.board, score, headline: played.headline?.(state) ?? "Game over", facts: played.facts?.(state) ?? [] };
    if (tally.correct <= 0) {
      setResult({ ...shown, recorded: null, xp: null, saved: "skipped" });
      return;
    }
    setResult({ ...shown, recorded: null, xp: null, saved: "saving" });
    void (async () => {
      let recorded: Recorded | null = null;
      let xp: number | null = null;
      try {
        // The score first, so the badges that count games see it when the round is recorded.
        recorded = await recordScore(info.slug, score, { at, board: played.board, info: played.info?.(state) });
        const done = await completeRun({ kind: "game", mode: info.slug, run: gameRun(tally), info: { score }, learn: false, at });
        xp = done.award.xp;
      } catch {
        if (!recorded) toast("This score could not be saved on this device.", "error");
      }
      setResult((r) => (r && r.state === state ? { ...r, recorded, xp, saved: recorded ? "saved" : "failed" } : r));
      setVersion((v) => v + 1);
    })();
  };

  const { engine, phase } = useEngine(def, finish);
  // During a round, the scores of the board it is played on.
  const board = useBoard(info.slug, (engine.inPlay() ?? def)?.board, version);

  const begin = () => {
    if (!def) return;
    setResult(null);
    engine.start();
    inputRef.current?.focus();
  };
  const resume = () => {
    engine.resume();
    inputRef.current?.focus();
  };

  // Latest actions, so the listeners below are attached once.
  const act = useRef({ begin, resume });
  useEffect(() => {
    act.current = { begin, resume };
  });

  // Enter starts, carries on, and plays again.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (e.defaultPrevented || keyboardIsTaken()) return;
      const target = e.target as HTMLElement | null;
      const own = inputRef.current?.element() ?? null;
      const free = target === own || (target?.closest(MADE_CHOICE) ?? null) !== null;
      // On any other button or link Enter already means "press this"; another field keeps its keys.
      if (!free && target?.closest("button, a, input, textarea, select, summary, [contenteditable='true']")) return;
      const now = engine.getPhase();
      if (now === "playing") return;
      if (now === "over" && performance.now() - overAt.current < ENTER_GRACE_MS) return;
      e.preventDefault();
      if (now === "paused") act.current.resume();
      else act.current.begin();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [engine]);

  // A hidden tab pauses the game.
  useEffect(() => {
    const onHide = () => {
      if (document.hidden) engine.pause();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [engine]);

  // Key sounds, from what the model says happened.
  useEffect(
    () =>
      engine.onEvents((events) => {
        if (events.some((e) => WRONG_EVENTS.has(e.type))) playKey(getSettings(), true);
        else if (events.some((e) => RIGHT_EVENTS.has(e.type))) playKey(getSettings(), false);
      }),
    [engine],
  );

  // On a phone the keyboard covers the lower half of the page: bring the game up to the top of what is left.
  const visible = useVisibleHeight();
  useEffect(() => {
    const stage = stageRef.current;
    if (phase !== "playing" || visible === null || !stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > visible) window.scrollBy({ top: rect.top - 8 });
  }, [phase, visible]);

  // A round needs both hands: work that can wait, waits.
  useEffect(() => {
    if (phase !== "playing") return;
    useUi.getState().setHandsOn(true);
    return () => useUi.getState().setHandsOn(false);
  }, [phase]);

  // While a round is on, the rest of the page steps back, as it does for a typing test.
  useEffect(() => {
    if (phase !== "playing" || !getSettings().focusMode) return;
    useUi.getState().setTyping(true);
    return () => useUi.getState().setTyping(false);
  }, [phase]);

  const best = board === null ? null : board[0];
  const live = phase === "playing" || phase === "paused";
  // Marked, so the Enter key can tell the game's own choices from every other control on the page.
  const choices = options ? <div data-game-choices="">{options}</div> : undefined;

  let screen: ReactNode = null;
  if (phase === "over" && result) {
    const { recorded } = result;
    // Once another board is chosen for the next round, the scores loaded are no longer this round's.
    const rows = result.board === def?.board ? board : [];
    const known = recorded ? (recorded.isBest ? result.score : (recorded.previousBest?.score ?? result.score)) : (rows?.[0]?.score ?? null);
    const shownBest = result.saved === "saving" || (!recorded && rows === null) ? undefined : known;
    screen = (
      <ResultPanel
        info={info}
        headline={result.headline}
        score={result.score}
        best={shownBest}
        isBest={recorded?.isBest === true}
        facts={result.facts}
        top={recorded?.top ?? rows}
        highlightId={recorded?.row.id}
        xp={result.xp}
        onAgain={begin}
        options={choices}
      >
        {result.saved === "skipped" && <p className="text-sm text-sub">No key was right this round, so it was not saved. Have another go.</p>}
      </ResultPanel>
    );
  } else if (!live) {
    screen = <StartPanel info={info} best={best} note={note} options={choices} ready={def !== null} onStart={begin} />;
  }

  return (
    <GameFrame info={info}>
      <div className="relative">
        <KeyInput
          ref={inputRef}
          label={`${info.title}. ${info.tagline} Press Escape to pause.`}
          onChar={(ch) => engine.key(ch)}
          onEscape={() => {
            if (engine.getPhase() !== "playing") return false;
            engine.pause();
            return true;
          }}
          onBlur={() => engine.pause()}
        />
        {screen}
        {live && (
          <>
            <div
              ref={stageRef}
              data-live={phase === "playing"}
              className="relative rounded-theme outline-offset-8 data-[live=true]:outline-2 data-[live=true]:outline-main/50"
              // A click on the game keeps the keyboard listening instead of taking the focus away.
              onMouseDown={(e) => {
                e.preventDefault();
                inputRef.current?.focus();
              }}
            >
              {children(engine, best)}
              {phase === "paused" && <PauseOverlay onResume={resume} onQuit={() => engine.quit()} />}
            </div>
            <div className="dim-while-typing mt-5 flex items-center justify-between gap-4 text-sm text-sub">
              <span>
                <Kbd>Esc</Kbd> pauses the game
              </span>
              <Button size="sm" variant="ghost" onClick={() => engine.pause()} disabled={phase !== "playing"}>
                <Pause aria-hidden size={16} />
                Pause
              </Button>
            </div>
          </>
        )}
      </div>
    </GameFrame>
  );
}
