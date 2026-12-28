"use client";

import { Route } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { skillsUsed } from "@/content/vim/match";
import type { HopRound } from "@/engine/vim/generate.types";
import { parseMarked } from "@/engine/vim/marked";
import type { VimKey } from "@/engine/vim/types";
import { Button } from "@/ui";
import { VimKeys } from "../box";
import { lookOf, windowOf } from "../box/picture";
import type { ScreenHandle } from "../box/Screen";
import { announcement, describePlace, placeName, restOfKeys } from "../box/words";
import { useInSight } from "../learn/inSight";
import { noteTry } from "../store";
import { HopTrial, stopsOf, type Hop, type Stop } from "./hopTrial";
import { KeysBox } from "./KeysBox";
import { keysText, type Outcome } from "./summary";
import { Trail } from "./Trail";

/** Keys that are still going down when a letter is reached are not meant for the next one. */
const REST_MS = 220;
/** The end of the round comes a moment after the last letter, so that its way can be seen. */
const LAST_LOOK_MS = 1600;
const ONLY_MOVES = "Your text is back. This game is only about moving.";

interface Drawn {
  from: { line: number; col: number };
  stops: readonly Stop[];
  first: number;
}

/** What a hop says for the sums of the round. */
export function outcomeOfHop({ result, rating, keys, best, train, ms }: Hop): Outcome {
  return {
    kind: "task",
    finished: true,
    right: !result.helped && rating !== "long",
    // The wait is for looking, and nobody is hurried.
    ms,
    // What the end of the round names is the better way, not the one that was slow.
    skills: train,
    keys: keys.length,
    par: Math.min(keys.length, best?.length ?? keys.length),
    rating,
    helped: result.helped,
  };
}

/** A round of Target hop: one text, and one letter after another to go to. */
export function HopView({ round, usable, onHop, onNote, onEnd }: {
  round: HopRound;
  /** The commands the short way may use. */
  usable: ReadonlySet<string>;
  onHop(n: number, outcome: Outcome): void;
  onNote(note: Promise<unknown>): void;
  onEnd(): void;
}) {
  const root = useRef<HTMLElement>(null);
  const screen = useRef<ScreenHandle>(null);
  const trial = useRef<HopTrial | null>(null);
  const timers = useRef<number[]>([]);
  const [hop, setHop] = useState<Hop | null>(null);
  const [drawn, setDrawn] = useState<Drawn | null>(null);
  const [hint, setHint] = useState<readonly VimKey[] | null>(null);
  const [over, setOver] = useState(false);
  const rows = useMemo(() => parseMarked(round.start).lines.length, [round]);
  const drawnNow = useRef(false);

  const later = (run: () => void, ms: number) => timers.current.push(window.setTimeout(run, ms));
  const draw = (note?: string) => {
    const t = trial.current!;
    screen.current?.show(t.state, { target: t.target, ...(note ? { note: { tone: "next", text: note } } : {}), done: t.over });
  };
  const aloud = () => {
    const t = trial.current!;
    return t.target ? `Go to ${placeName(t.state.lines, t.target)}.` : "That was the last one.";
  };

  useEffect(() => {
    trial.current = new HopTrial(round, usable, performance.now());
    draw();
    const { lines, cursor } = trial.current.state;
    screen.current?.say(`${aloud()} ${describePlace(lines, cursor)}`);
    const mine = timers.current;
    mine.push(window.setTimeout(() => trial.current?.prepare(), 0));
    return () => {
      for (const timer of mine.splice(0)) window.clearTimeout(timer);
    };
    // A round is one text: another one gets another view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useInSight(root);

  const paint = (from: Drawn["from"], keys: readonly VimKey[]) => {
    const { state } = trial.current!;
    drawnNow.current = true;
    setDrawn({ from, stops: stopsOf(state.lines, from, keys), first: windowOf(lookOf(state))[0] });
  };

  const onKey = (key: VimKey, at: number) => {
    const t = trial.current!;
    if (t.over) return;
    if (drawnNow.current) {
      // The next hop has begun: the way of the one before goes.
      drawnNow.current = false;
      setDrawn(null);
      setHint(null);
    }
    screen.current?.pressed(key);
    const before = t.state;
    const reached = t.press(key, at);
    draw(t.tookBack ? ONLY_MOVES : undefined);
    if (!reached) return screen.current?.say(t.tookBack ? ONLY_MOVES : announcement(before, t.state, []));

    setHop(reached);
    paint(reached.from, reached.best ?? reached.keys);
    onHop(reached.at, outcomeOfHop(reached));
    const { result, rating } = reached;
    onNote(noteTry(result, { used: skillsUsed(result.events), rating, oneThing: false }, Date.now()));
    screen.current?.pressed(null);
    screen.current?.freeze(true);
    screen.current?.say(`There. You took ${keysText(reached.keys.length)}. The short way takes ${keysText(reached.best?.length ?? reached.keys.length)}. ${aloud()}`);
    if (t.over) {
      setOver(true);
      later(onEnd, LAST_LOOK_MS);
      return;
    }
    later(() => {
      screen.current?.freeze(false);
      t.prepare();
    }, REST_MS);
  };

  const showWay = () => {
    const t = trial.current!;
    const from = t.state.cursor;
    const keys = t.showWay();
    draw();
    screen.current?.focus();
    if (!keys) return;
    screen.current?.say(`One way: ${restOfKeys(keys)}.`);
    setHint(keys);
    paint(t.state.cursor ?? from, keys);
  };

  const same = hop !== null && (hop.best === null || hop.keys.length <= hop.best.length);
  return (
    <section ref={root} aria-label="Target hop" className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <div>
        <h2 className="text-xl leading-relaxed text-text">Go to the ring.</h2>
        {/* What came of the hop stands above the text, where the eyes are, and has its place from the start. */}
        <div className="mt-1 flex h-20 flex-col justify-center gap-1">
          {hint ? (
            <Way title="One way" keys={hint} good />
          ) : hop ? (
            <>
              <Way title="You" keys={hop.keys} />
              {same ? <p className="flex h-9 items-center text-success">That is as short as it gets.</p> : <Way title="Short way" keys={hop.best!} good />}
            </>
          ) : (
            <p className="text-sub">Any way counts. Try to need only a few keys.</p>
          )}
        </div>
      </div>
      <KeysBox
        ref={screen}
        label="Go to the ring. Practice box."
        rows={rows}
        frozen={over}
        over={drawn && <Trail {...drawn} />}
        onKey={onKey}
        onFocusBox={() => screen.current?.focus()}
      >
        {!over && (
          <Button onClick={showWay}>
            <Route aria-hidden className="size-4" />
            Show me a way
          </Button>
        )}
      </KeysBox>
    </section>
  );
}

/** A long way runs out of the line: the number says enough. */
function Way({ title, keys, good = false }: { title: string; keys: readonly VimKey[]; good?: boolean }) {
  return (
    <div className="flex h-9 items-center gap-3">
      <span className={`w-20 shrink-0 text-sm ${good ? "text-success" : "text-sub"}`}>{title}</span>
      <span className="w-16 shrink-0 text-sm tabular-nums text-text">{keysText(keys.length)}</span>
      <div className="h-7 min-w-0 flex-1 overflow-hidden">
        <VimKeys keys={keys.slice(0, MOST_CAPS)} size="sm" />
      </div>
    </div>
  );
}
const MOST_CAPS = 24;
