"use client";

import { useEffect, useState } from "react";
import type { PressStep as PressStepDef } from "@/content/curriculum/types";
import css from "../lesson.module.css";
import {
  Dots,
  HandsPicture,
  Keycap,
  KeyPicture,
  Notice,
  Scene,
  codesOf,
  countMarks,
  fingersFor,
  inFunctionRow,
  isBystander,
  isElsewhere,
  isOtherShift,
  pressedName,
  targetOf,
  unmeasured,
  useLatest,
  type PressFlash,
  type StepProps,
} from "./shared";

/**
 * Keys light up one at a time and the learner presses each one. Nothing is
 * scored: a wrong key gets a gentle nudge and the same key stays lit.
 */
export function PressStep({ step, ctx, onDone }: StepProps<PressStepDef>) {
  const total = step.codes.length;
  const [at, setAt] = useState(0);
  const [flash, setFlash] = useState<PressFlash | null>(null);
  const [nudge, setNudge] = useState("");

  const code = at < total ? step.codes[at] : null;
  const target = code === null ? null : targetOf(ctx, code);
  const name = target?.name ?? code ?? "";

  /** Leaves the current key, pressed or skipped, and finishes after the last one. */
  const moveOn = () => {
    const next = at + 1;
    setAt(next);
    setNudge("");
    if (next >= total) onDone({ result: unmeasured(step) });
  };
  const latest = useLatest({ moveOn, ctx });

  useEffect(() => {
    if (code === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isElsewhere(e)) return;
      if (e.code === code) {
        // The lit key belongs to the lesson, whatever it would normally do (Tab, F5, Space, Esc).
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat) return;
        setFlash({ code, correct: true, at: performance.now() });
        latest.current.moveOn();
        return;
      }
      // A Shift key is normally left alone, but not when the lesson is about telling the two apart.
      const otherShift = isOtherShift(code, e.code) && !e.ctrlKey && !e.metaKey && !e.altKey;
      if (e.repeat || (isBystander(e) && !otherShift)) return;
      e.preventDefault();
      if (e.code) setFlash({ code: e.code, correct: false, at: performance.now() });
      const pressed = pressedName(latest.current.ctx, e);
      setNudge(pressed ? `That was ${pressed}. Look for ${name}.` : `Not that one. Look for ${name}.`);
    };
    // Heard first (capture), so a site shortcut on the same key does not fire as well.
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [code, name, latest]);

  const functionRow = step.codes.some(inFunctionRow);

  return (
    <Scene
      className={css.press}
      keys={
        <KeyPicture
          ctx={ctx}
          board={target?.board ?? "main"}
          next={codesOf(target)}
          pressed={flash}
          functionRow={functionRow}
        />
      }
      hands={<HandsPicture active={fingersFor(target)} />}
      after={
        code !== null && (
          <button
            type="button"
            className="rounded-theme px-3 py-1 text-sm text-sub hover:text-text"
            onClick={(e) => {
              // Back to the page, so the next key press is not taken as a click on this button.
              e.currentTarget.blur();
              moveOn();
            }}
          >
            My keyboard does not have this key
          </button>
        )
      }
    >
      {code === null ? (
        <p className="text-xl text-text">
          {total === 1 ? "You found it." : `You found all ${total} keys.`}
        </p>
      ) : (
        <div className={css.prompt}>
          <p className="flex items-center gap-3 text-xl text-text">
            Press <Keycap size="lg">{target?.cap ?? name}</Keycap>
            {target?.board === "numpad" && "on the number pad"}
          </p>
          {target?.instruction && <p className={`max-w-xl text-sub ${css.reach}`}>{target.instruction}</p>}
        </div>
      )}

      {total > 1 && <Dots marks={countMarks(at, total)} label={`${at} of ${total} keys pressed`} />}
      <Notice tone="main">{nudge}</Notice>
    </Scene>
  );
}
