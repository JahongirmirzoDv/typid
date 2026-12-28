"use client";

import { Volume2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { MeetStep as MeetStepDef } from "@/content/curriculum/types";
import { useSettings } from "@/store/settings";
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
  isPressOf,
  shiftReminder,
  shiftSideOfPress,
  targetOf,
  trackShift,
  unmeasured,
  useLatest,
  wrongKeyWords,
  type PressFlash,
  type StepProps,
} from "./shared";

/** Reads a sentence aloud with the browser's own voice. Does nothing where there is none. */
function speak(text: string): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const utterance = new SpeechSynthesisUtterance(text.replace(" — ", ": "));
  utterance.lang = "en-US";
  utterance.rate = 0.95;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

/**
 * Meet a new key: it is lit on the keyboard, its finger is coloured on the
 * hands, and one sentence says how to reach it. Then the learner presses it a
 * few times, and each press fills a dot. A character that needs Shift counts
 * only with the Shift key of the other hand. Unscored.
 */
export function MeetStep({ step, ctx, onDone }: StepProps<MeetStepDef>) {
  const voice = useSettings((s) => s.voice);
  const total = Math.max(1, step.presses);
  const [count, setCount] = useState(0);
  const [flash, setFlash] = useState<PressFlash | null>(null);
  const [nudge, setNudge] = useState("");

  const target = targetOf(ctx, step.key);
  const instruction = target?.instruction ?? "";
  const finished = count >= total;

  // Said once, when the key is first shown.
  useEffect(() => {
    if (!voice || !instruction) return;
    speak(instruction);
    return () => window.speechSynthesis?.cancel();
  }, [voice, instruction]);

  const press = () => {
    const next = count + 1;
    setCount(next);
    setNudge("");
    if (next >= total) onDone({ result: unmeasured(step) });
  };
  const latest = useLatest({ press, ctx, target });
  const listening = target !== null && !finished;

  useEffect(() => {
    if (!listening) return;
    // A key press says that Shift is held, not which one: that is heard as the Shift keys go down and up.
    const shift = trackShift();
    const onKeyUp = (e: KeyboardEvent) => shift.see(e);
    const onKeyDown = (e: KeyboardEvent) => {
      shift.see(e);
      const { ctx: now, target: wanted } = latest.current;
      if (!wanted || isElsewhere(e)) return;
      if (isPressOf(wanted, e, now)) {
        // The key being met belongs to the lesson, whatever it would normally do.
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat) return;
        // The character is right, but Shift was held by the hand that pressed the key: it does not count.
        // Where the page cannot tell which Shift it was (an on-screen keyboard), the character is enough.
        const wantedShift = shiftSideOfPress(now, wanted, e.code);
        const held = shift.held(e);
        if (wantedShift !== null && held !== null && held !== wantedShift) {
          setFlash({ code: held === "left" ? "ShiftLeft" : "ShiftRight", correct: false, at: performance.now() });
          setNudge(shiftReminder(wantedShift, wanted.key));
          return;
        }
        setFlash({ code: wanted.code, correct: true, at: performance.now() });
        latest.current.press();
        return;
      }
      if (e.repeat || isBystander(e)) return;
      e.preventDefault();
      if (e.code) setFlash({ code: e.code, correct: false, at: performance.now() });
      if (e.getModifierState?.("CapsLock") && e.key.toLowerCase() === wanted.key) {
        setNudge("Caps Lock is on. Press Caps Lock once to turn it off, then try again.");
        return;
      }
      setNudge(wrongKeyWords(now, wanted, e));
    };
    // Heard first (capture), so a site shortcut on the same key does not fire as well.
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    // A Shift key let go while the page was not listening is not held any more.
    window.addEventListener("blur", shift.reset);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", shift.reset);
    };
  }, [listening, latest]);

  if (!target) {
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <p className="text-lg text-text">Your keyboard layout does not have this key, so there is nothing to press here.</p>
        <button
          type="button"
          className="rounded-theme bg-surface px-4 py-2 text-sm text-text hover:bg-surface-2"
          onClick={() => onDone({ result: unmeasured(step) })}
        >
          Carry on
        </button>
      </div>
    );
  }

  const left = total - count;
  const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;

  return (
    <Scene
      className={css.meet}
      keys={
        <KeyPicture
          ctx={ctx}
          board={target.board}
          next={finished ? [] : codesOf(target)}
          pressed={flash}
          shifted={target.shiftCode !== null}
          functionRow={inFunctionRow(target.code)}
        />
      }
      hands={<HandsPicture active={fingersFor(target)} labels />}
      after={
        !finished && (
          <button
            type="button"
            className="rounded-theme px-3 py-1 text-sm text-sub hover:text-text"
            onClick={(e) => {
              e.currentTarget.blur();
              onDone({ result: unmeasured(step) });
              setCount(total);
            }}
          >
            My keyboard does not have this key
          </button>
        )
      }
    >
      {/* The sentence that says how to reach the key is the step's instruction, which stands above this. */}
      <div className={css.prompt}>
        <Keycap size="lg">{target.cap}</Keycap>
        <div className="flex flex-col items-center gap-2">
          <Dots marks={countMarks(count, total)} label={`${count} of ${total} presses done`} />
          <p className="text-sm text-sub">
            {finished
              ? "That is the feel of it."
              : left < total
                ? `${left} more.`
                : total === 1
                  ? "Press it once."
                  : `Press it ${total} times.`}
          </p>
        </div>
        {canSpeak && (
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-theme px-3 py-1 text-sm text-sub hover:text-text"
            onClick={(e) => {
              e.currentTarget.blur();
              speak(instruction);
            }}
          >
            <Volume2 aria-hidden className="size-4" />
            Read it aloud
          </button>
        )}
      </div>
      <Notice tone="main">{nudge}</Notice>
    </Scene>
  );
}
