"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { codeToChar } from "@/content/keyboard";
import { getLayout } from "@/content/layouts";
import type { TypingSession } from "@/engine/session";
import { computeStats } from "@/engine/stats";
import type { KeyMeta, SessionRecord, Stats, Update } from "@/engine/types";
import { getSettings, useSettings } from "@/store/settings";
import { useUi } from "@/store/ui";
import { playKey } from "./sound";
import { TypingSurface } from "./surface";

/** One keystroke, as the on-screen keyboard and lesson logic need to see it. */
export interface Keystroke {
  typed: string;
  /** What should have been pressed (" " for space, "\n" for Enter); null past the end of a word. */
  expected: string | null;
  correct: boolean;
  /** True when the key was rejected and the caret did not move. */
  blocked: boolean;
  /** What should be pressed next, or null when the session is over. */
  next: string | null;
  meta: KeyMeta;
}

/** A few-times-a-second summary for live counters. */
export interface Live {
  elapsedMs: number;
  /** Time left in a timed session, otherwise null. */
  remainingMs: number | null;
  wpm: number;
  accuracy: number;
  wordsDone: number;
  /** Total words in a fixed text, otherwise null. */
  wordsTotal: number | null;
  /** 0 to 1 where the session has a known length, otherwise 0. */
  progress: number;
}

export interface FinishedRun {
  record: SessionRecord;
  stats: Stats;
  failed: boolean;
}

export interface TypingAreaHandle {
  focus(): void;
}

export interface TypingAreaProps {
  /** The run to type. Pass a new session object to start over. */
  session: TypingSession;
  onFinish(run: FinishedRun): void;
  onStart?(): void;
  onLive?(live: Live): void;
  onKeystroke?(k: Keystroke): void;
  /** Visible lines of text. Default 3. */
  lines?: number;
  /** Hide mistakes. Defaults to the learner's setting. */
  blind?: boolean;
  /** Fade the rest of the page while typing. Defaults to the learner's setting. */
  focusMode?: boolean;
  /** Take keyboard focus when shown. Default true. */
  autoFocus?: boolean;
  /** Describes the text for screen readers. */
  label?: string;
  className?: string;
  ref?: Ref<TypingAreaHandle>;
}

const LIVE_EVERY_MS = 250;
const TICK_MS = 100;
/** The textarea always holds this, so a backspace always has something to delete. */
const SENTINEL = " ";

function liveOf(session: TypingSession, t: number): Live {
  const stats = computeStats(session.record(t));
  const end = session.options.end;
  const elapsedMs = session.elapsed(t);
  const fixed = end.kind === "text" || end.kind === "words";
  const total = fixed ? session.words.length : null;
  let progress = 0;
  if (end.kind === "time") progress = Math.min(1, elapsedMs / (end.seconds * 1000));
  else if (total) progress = Math.min(1, session.wordIndex / total);
  return {
    elapsedMs,
    remainingMs: end.kind === "time" ? Math.max(0, end.seconds * 1000 - elapsedMs) : null,
    wpm: stats.wpm,
    accuracy: stats.accuracy,
    wordsDone: session.wordIndex,
    wordsTotal: total,
    progress,
  };
}

function isEditable(el: Element | null): boolean {
  if (!el || el === document.body) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "BUTTON" || tag === "A" || (el as HTMLElement).isContentEditable;
}

/**
 * The typing surface: shows a session's text, captures keystrokes, and reports
 * progress. All typing in the site goes through this component.
 */
export function TypingArea({
  session,
  onFinish,
  onStart,
  onLive,
  onKeystroke,
  lines = 3,
  blind,
  focusMode,
  autoFocus = true,
  label = "Typing area. Type the text shown.",
  className = "",
  ref,
}: TypingAreaProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const surfaceRef = useRef<TypingSurface | null>(null);
  const [focused, setFocused] = useState(true);

  const caret = useSettings((s) => s.caret);
  const blindSetting = useSettings((s) => s.blind);
  const isBlind = blind ?? blindSetting;

  // Latest callbacks, so the input handlers never need to be re-attached.
  const cb = useRef({ onFinish, onStart, onLive, onKeystroke, focusMode });
  useEffect(() => {
    cb.current = { onFinish, onStart, onLive, onKeystroke, focusMode };
  });

  useImperativeHandle(ref, () => ({ focus: () => inputRef.current?.focus({ preventScroll: true }) }), []);

  useEffect(() => {
    surfaceRef.current?.setOptions({ lines, blind: isBlind, caret });
  }, [lines, isBlind, caret]);

  useEffect(() => {
    const host = hostRef.current!;
    const mount = mountRef.current!;
    const input = inputRef.current!;
    const s = getSettings();
    const surface = new TypingSurface(mount, session, { lines, blind: blind ?? s.blind, caret: s.caret });
    surfaceRef.current = surface;
    host.dataset.state = "idle";
    input.value = SENTINEL;

    let ticker: number | null = null;
    let lastLive = 0;
    let done = false;
    let lastCode: string | undefined;
    let shift: "left" | "right" | undefined;
    const held = { left: false, right: false };
    /** What the IME composition held after the last input event. */
    let composed = "";

    const now = () => performance.now();
    const meta = (): KeyMeta => ({ code: lastCode, shift });

    const stopTicker = () => {
      if (ticker !== null) window.clearInterval(ticker);
      ticker = null;
    };

    const finish = () => {
      if (done) return;
      done = true;
      stopTicker();
      host.dataset.state = "finished";
      useUi.getState().setTyping(false);
      const record = session.record();
      cb.current.onLive?.(liveOf(session, record.endedAt ?? now()));
      cb.current.onFinish({ record, stats: computeStats(record), failed: session.status === "failed" });
    };

    const tick = () => {
      const t = now();
      const u = session.tick(t);
      if (u.ended) return finish();
      if (cb.current.onLive && t - lastLive >= LIVE_EVERY_MS) {
        lastLive = t;
        cb.current.onLive(liveOf(session, t));
      }
    };

    const after = (u: Update, typed: string, expectedBefore: string | null) => {
      if (!u.accepted) return;
      if (host.dataset.state === "idle" && session.status !== "idle") {
        host.dataset.state = "running";
        ticker = window.setInterval(tick, TICK_MS);
        cb.current.onStart?.();
      }
      if (cb.current.focusMode ?? getSettings().focusMode) useUi.getState().setTyping(true);
      surface.update(u);
      const last = session.log.at(-1);
      const wrong = u.blocked || (last !== undefined && (last.type === "char" || last.type === "sep") && !last.correct);
      playKey(getSettings(), wrong);
      cb.current.onKeystroke?.({
        typed,
        expected: expectedBefore,
        correct: !wrong,
        blocked: u.blocked,
        next: session.expected(),
        meta: meta(),
      });
      if (u.ended) finish();
    };

    const type = (text: string) => {
      for (const ch of text) {
        if (done) return;
        const expected = session.expected();
        after(session.input(ch === "\r" ? "\n" : ch, now(), meta()), ch, expected);
      }
    };

    const erase = (word: boolean) => {
      if (done) return;
      const u = session.backspace(now(), word);
      if (!u.accepted) return;
      surface.update(u);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "ShiftLeft") held.left = true;
      if (e.code === "ShiftRight") held.right = true;
      if (e.code === "ShiftLeft" || e.code === "ShiftRight") {
        shift = e.code === "ShiftLeft" ? "left" : "right";
        return;
      }
      lastCode = e.code || undefined;
      if (!e.shiftKey) shift = undefined;
      else if (!shift) shift = held.right && !held.left ? "right" : "left";

      // Keys that would move the hidden field's own cursor do nothing here.
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"].includes(e.key)) {
        e.preventDefault();
        return;
      }
      if (e.ctrlKey || e.metaKey) return;
      // A held key should not rain characters; a held Backspace may repeat.
      if (e.repeat && e.key !== "Backspace") {
        e.preventDefault();
        return;
      }
      // Typing a different layout on a keyboard the system thinks is QWERTY.
      const st = getSettings();
      if (st.emulateLayout && !e.altKey && e.key.length === 1 && e.key !== " ") {
        const ch = codeToChar(getLayout(st.layout), e.code, e.shiftKey);
        if (ch) {
          e.preventDefault();
          type(ch);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "ShiftLeft") held.left = false;
      if (e.code === "ShiftRight") held.right = false;
      if (!held.left && !held.right) shift = undefined;
    };

    const onBeforeInput = (e: InputEvent) => {
      switch (e.inputType) {
        case "insertText":
          if (e.isComposing) return;
          e.preventDefault();
          if (e.data) type(e.data);
          return;
        case "insertLineBreak":
        case "insertParagraph":
          e.preventDefault();
          type("\n");
          return;
        case "deleteContentBackward":
          if (e.isComposing) return;
          e.preventDefault();
          erase(false);
          return;
        case "deleteWordBackward":
        case "deleteSoftLineBackward":
        case "deleteHardLineBackward":
          e.preventDefault();
          erase(true);
          return;
        case "insertCompositionText":
        case "insertFromComposition":
        case "deleteCompositionText":
          // Composition cannot be cancelled; it is read in onInput.
          return;
        default:
          // Paste, drop, undo, formatting: none of them is typing.
          e.preventDefault();
      }
    };

    /** Feeds only what changed in the composing text, so phone keyboards type letter by letter. */
    const syncComposition = (next: string) => {
      let same = 0;
      while (same < composed.length && same < next.length && composed[same] === next[same]) same++;
      for (let i = composed.length; i > same; i--) erase(false);
      if (next.length > same) type(next.slice(same));
      composed = next;
    };

    const onInput = (e: Event) => {
      const ev = e as InputEvent;
      if (ev.inputType === "insertCompositionText" || ev.isComposing) {
        syncComposition(ev.data ?? "");
        return;
      }
      input.value = SENTINEL;
    };

    const onCompositionEnd = (e: CompositionEvent) => {
      syncComposition(e.data ?? "");
      composed = "";
      input.value = SENTINEL;
    };

    let blurTimer: number | null = null;
    const onFocus = () => {
      if (blurTimer !== null) window.clearTimeout(blurTimer);
      blurTimer = null;
      setFocused(true);
    };
    const onBlur = () => {
      held.left = held.right = false;
      shift = undefined;
      useUi.getState().setTyping(false);
      // Wait a moment: focus often returns straight away (Tab to restart, a click on the text).
      blurTimer = window.setTimeout(() => setFocused(false), 600);
    };

    const onHostMouseDown = (e: MouseEvent) => {
      e.preventDefault();
      input.focus({ preventScroll: true });
    };

    /** "Press any key to continue": a key pressed while nothing is focused returns to the text. */
    const onWindowKeyDown = (e: KeyboardEvent) => {
      if (done || document.activeElement === input) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditable(document.activeElement)) return;
      if (useUi.getState().paletteOpen) return;
      if (e.key.length === 1 || e.key === "Enter") {
        e.preventDefault();
        input.focus({ preventScroll: true });
      }
    };

    input.addEventListener("keydown", onKeyDown);
    input.addEventListener("keyup", onKeyUp);
    input.addEventListener("beforeinput", onBeforeInput);
    input.addEventListener("input", onInput);
    input.addEventListener("compositionend", onCompositionEnd);
    input.addEventListener("focus", onFocus);
    input.addEventListener("blur", onBlur);
    host.addEventListener("mousedown", onHostMouseDown);
    window.addEventListener("keydown", onWindowKeyDown);

    if (autoFocus) input.focus({ preventScroll: true });

    return () => {
      stopTicker();
      if (blurTimer !== null) window.clearTimeout(blurTimer);
      input.removeEventListener("keydown", onKeyDown);
      input.removeEventListener("keyup", onKeyUp);
      input.removeEventListener("beforeinput", onBeforeInput);
      input.removeEventListener("input", onInput);
      input.removeEventListener("compositionend", onCompositionEnd);
      input.removeEventListener("focus", onFocus);
      input.removeEventListener("blur", onBlur);
      host.removeEventListener("mousedown", onHostMouseDown);
      window.removeEventListener("keydown", onWindowKeyDown);
      useUi.getState().setTyping(false);
      surface.destroy();
      surfaceRef.current = null;
    };
    // The surface is rebuilt only for a new session; option changes go through setOptions above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  return (
    <div ref={hostRef} className={`ty ${className}`} data-focused={focused} data-state="idle">
      <textarea
        ref={inputRef}
        className="ty-input"
        aria-label={label}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        inputMode="text"
        enterKeyHint="enter"
        data-gramm="false"
        data-gramm_editor="false"
        data-enable-grammarly="false"
        data-lpignore="true"
        data-1p-ignore="true"
        data-form-type="other"
        rows={1}
      />
      <div ref={mountRef} aria-hidden />
      {!focused && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center font-sans text-base text-text">
          Click here or press any key to continue
        </div>
      )}
    </div>
  );
}
