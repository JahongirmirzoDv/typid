"use client";

import { RotateCcw } from "lucide-react";
import { startTransition, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { SIX_KEY_ALTERNATE_FINGER, ROW_ORDER, fingerOfCode } from "@/content/keys";
import type { SixFinger } from "@/content/keyboard";
import type { Finger } from "@/content/types";
import { vimSkill } from "@/content/vim/skills";
import { parseKeys } from "@/engine/vim/keys";
import type { VimKey } from "@/engine/vim/types";
import { countMarks } from "@/features/learn/steps/shared";
import { Hands, KeyboardVisual } from "@/features/learn/visuals";
import { Button, Kbd } from "@/ui";
import { VimKeys } from "../box";
import { BackToText } from "../box/BackToText";
import { capsOf, describeCaps, keyLabel } from "../box/caps";
import { fingerHint, isElsewhere } from "../box/hint";
import { useOtherPlaces } from "../box/otherPlaces";
import { Screen, type ScreenHandle } from "../box/Screen";
import { TouchKeys } from "../box/TouchKeys";
import { isTyping } from "../box/words";
import { useDoneKeys } from "../practice/useDoneKeys";
import { Drill, drillStart } from "./drill";
import { Count, type StepViewProps } from "./parts";
import { useKeyboard } from "./ReadView";

/** How long the result of a movement stays before the text is put back. The next key puts it back at once. */
const SHOW_RESULT_MS = 700;

function fingersOf(codes: readonly string[], six: SixFinger): Finger[] {
  return codes.flatMap((code) => (code === "Digit6" && six === "left" ? SIX_KEY_ALTERNATE_FINGER : (fingerOfCode(code) ?? [])));
}

interface Now {
  /** Which command is drilled, how often its movement was done, and how many keys of the next one. */
  part: number;
  count: number;
  at: number;
  done: boolean;
  /** The key that was pressed instead of the right one. */
  wrong: VimKey | null;
}
const BEGIN: Now = { part: 0, count: 0, at: 0, done: false, wrong: null };

/** The keys of each command as one movement, a few times over, with the keyboard and the hands. */
export function FingersView({ step, leave, onDone, onEnd }: StepViewProps<"fingers">) {
  const root = useRef<HTMLElement>(null);
  const screen = useRef<ScreenHandle>(null);
  const drill = useRef<Drill | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const shownAt = useRef(0);
  const [now, setNow] = useState(BEGIN);
  /** It was done to its end once: a second go may be left at any time. */
  const [once, setOnce] = useState(false);
  const [focused, setFocused] = useState(false);
  const [ctrl, setCtrl] = useState(false);
  const { layout, shape, legends, six } = useKeyboard();
  const elsewhere = useOtherPlaces();

  const rows = useMemo(() => Math.max(...step.skills.map((id) => Math.min(7, drillStart(id).lines.length))) + 1, [step]);
  const skill = vimSkill(step.skills[now.part])!;
  const keys = parseKeys(skill.sample);
  const next = now.done ? null : keys[now.at];
  const hint = next === null || isElsewhere(next, elsewhere) ? null : fingerHint(layout, next, six);

  const draw = () => {
    const { state } = drill.current!;
    screen.current?.show(state, { note: null });
    root.current!.dataset.typing = String(isTyping(state.mode));
  };
  const begin = () => {
    window.clearTimeout(timer.current);
    drill.current = new Drill(step.skills, step.times);
    screen.current?.pressed(null);
    draw();
  };
  const onMount = useEffectEvent(() => {
    shownAt.current = performance.now();
    begin();
  });
  useEffect(() => {
    onMount();
    return () => window.clearTimeout(timer.current);
  }, []);

  const take = (key: VimKey) => {
    const d = drill.current!;
    if (d.done) return;
    window.clearTimeout(timer.current);
    const { what } = d.press(key);
    if (what === "wrong") {
      screen.current?.say(`That was ${keyLabel(key)}. Now ${keyLabel(d.next!)}.`);
      setNow((n) => ({ ...n, wrong: key }));
      return;
    }
    screen.current?.pressed(key);
    draw();
    const done = what === "end";
    startTransition(() => setNow({ part: d.part, count: d.count, at: d.at, done, wrong: null }));
    if (done) {
      setOnce(true);
      screen.current?.freeze(true);
      screen.current?.say("Done. Press Enter to go on.");
      onDone(0, { kind: "step", finished: true, right: true, ms: Math.round(performance.now() - shownAt.current) });
    } else if (what !== "key") {
      screen.current?.say(what === "part" ? `Now ${describeCaps(capsOf(d.keys))}.` : `${d.count} of ${step.times}.`);
      timer.current = window.setTimeout(() => {
        d.putBack();
        screen.current?.pressed(null);
        draw();
      }, SHOW_RESULT_MS);
    }
  };

  const again = () => {
    screen.current?.freeze(false);
    begin();
    setNow(BEGIN);
    screen.current?.focus();
  };
  useDoneKeys(now.done ? { Enter: onEnd, "1": again } : null);

  const nudge = now.wrong !== null && next !== null ? `That was ${keyLabel(now.wrong)}. Now press ${keyLabel(next)}.` : null;
  return (
    <section ref={root} aria-label="Finger drill" className="group/box @container grid w-full grid-cols-1 items-start gap-x-10 gap-y-6 lg:grid-cols-2">
      <div className="flex flex-col gap-5">
        <div>
          <p className="text-xl text-text">{skill.name}</p>
          <p className="mt-1 text-sub">{skill.does}</p>
        </div>
        <div className="flex flex-col gap-3">
          <div className="flex min-h-10 items-center">
            <VimKeys keys={keys} next={now.done ? keys.length : now.at} />
          </div>
          <p className={`min-h-12 sm:min-h-6 ${nudge ? "text-main" : "text-sub"}`}>{now.done ? "That is it. Your fingers know the way now." : (nudge ?? hint?.say ?? "")}</p>
        </div>
        <div>
          <Screen
            ref={screen}
            label={`${skill.name}. Press ${describeCaps(capsOf(keys))}, ${step.times} times. Practice box.`}
            rows={rows}
            autoFocus
            onKey={take}
            onFocus={setFocused}
            onCtrlUsed={() => setCtrl(false)}
          />
          {!now.done && (
            <TouchKeys
              ctrl={ctrl}
              onCtrl={(on) => {
                setCtrl(on);
                screen.current?.holdCtrl(on);
              }}
              onKey={(key) => screen.current?.send(key)}
            />
          )}
        </div>
        <div className="flex min-h-10 flex-wrap items-center gap-2">
          {now.done ? (
            <>
              <Button variant="primary" onClick={onEnd}>
                {leave}
                <Kbd>Enter</Kbd>
              </Button>
              <Button onClick={again}>
                <RotateCcw aria-hidden className="size-4" />
                Once more
                <Kbd>1</Kbd>
              </Button>
            </>
          ) : (
            <>
              <BackToText className="mr-auto" focused={focused} onBack={() => screen.current?.focus()} />
              <Count what="Time" at={now.count} marks={countMarks(now.count, step.times)} />
              {once && (
                <Button variant="ghost" onClick={onEnd}>
                  {leave}
                </Button>
              )}
            </>
          )}
        </div>
      </div>
      <div className="hidden flex-col items-center gap-6 md:flex">
        <KeyboardVisual layout={layout} shape={shape} legends={legends} rows={ROW_ORDER} next={hint?.codes} label={hint ? `Keyboard. ${hint.say}` : "Keyboard"} />
        <Hands active={hint ? fingersOf(hint.codes, six) : []} size="sm" />
      </div>
    </section>
  );
}
