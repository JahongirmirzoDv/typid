"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { codeToChar } from "@/content/keyboard";
import { getLayout } from "@/content/layouts";
import type { TypingSession } from "@/engine/session";
import { computeStats } from "@/engine/stats";
import type { KeyMeta, SessionRecord, Stats, Update } from "@/engine/types";
import { emulates, getSettings, useSettings } from "@/store/settings";
import { useUi } from "@/store/ui";
import { liveOf, type Live } from "./live";
import { playKey } from "./sound";
import { TypingSurface } from "./surface";

export type { Live } from "./live";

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
  /** Backspace took something away. `next` is what should be pressed now. */
  onErase?(next: string | null): void;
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
/** With no key for this long the learner has stopped, and their hands are free. */
const HANDS_OFF_MS = 2000;
/** The textarea always holds this, so a backspace always has something to delete. */
const SENTINEL = " ";

/** A field that takes typing of its own. */
function isEditable(el: Element | null): boolean {
  if (!el || el === document.body) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (el as HTMLElement).isContentEditable;
}

/** A button or link: Enter and Space press it, and it has no use for any other key. */
function isPressable(el: Element | null): boolean {
  return el !== null && (el.tagName === "BUTTON" || el.tagName === "A");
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
  onErase,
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
  const [capsNote, setCapsNote] = useState(false);
  /** Mirrors `capsNote` for the key handlers, so the state is set only when it changes. */
  const capsShown = useRef(false);

  const caret = useSettings((s) => s.caret);
  const blindSetting = useSettings((s) => s.blind);
  const isBlind = blind ?? blindSetting;

  // Latest callbacks, so the input handlers never need to be re-attached.
  const cb = useRef({ onFinish, onStart, onLive, onKeystroke, onErase, focusMode });
  useEffect(() => {
    cb.current = { onFinish, onStart, onLive, onKeystroke, onErase, focusMode };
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
    let lastKeyAt = 0;
    let done = false;
    let lastCode: string | undefined;
    let shift: "left" | "right" | undefined;
    const held = { left: false, right: false };
    /** True between compositionstart and compositionend. */
    let composing = false;
    /** What the IME composition held after the last input event. */
    let composed = "";
    /** Caps Lock, as the last key event reported it. */
    let capsLock = false;

    const showCapsNote = (on: boolean) => {
      if (capsShown.current === on) return;
      capsShown.current = on;
      setCapsNote(on);
    };
    const readCapsLock = (e: KeyboardEvent) => {
      capsLock = e.getModifierState?.("CapsLock") ?? false;
      if (!capsLock) showCapsNote(false);
    };

    const now = () => performance.now();
    const meta = (): KeyMeta => ({ code: lastCode, shift });

    const stopTicker = () => {
      if (ticker !== null) window.clearInterval(ticker);
      ticker = null;
    };

    /** A key of the run was pressed. The ticker, which runs from the first one, notices when no more come. */
    const handsOn = () => {
      lastKeyAt = now();
      useUi.getState().setHandsOn(true);
    };
    const handsOff = () => useUi.getState().setHandsOn(false);

    const finish = () => {
      if (done) return;
      done = true;
      stopTicker();
      host.dataset.state = "finished";
      useUi.getState().setTyping(false);
      handsOff();
      const record = session.record();
      cb.current.onLive?.(liveOf(session, record.endedAt ?? now()));
      cb.current.onFinish({ record, stats: computeStats(record), failed: session.status === "failed" });
    };

    const tick = () => {
      const t = now();
      const u = session.tick(t);
      if (u.ended) return finish();
      if (t - lastKeyAt >= HANDS_OFF_MS) handsOff();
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
      handsOn();
      if (cb.current.focusMode ?? getSettings().focusMode) useUi.getState().setTyping(true);
      surface.update(u);
      const last = session.log.at(-1);
      const wrong = u.blocked || (last !== undefined && (last.type === "char" || last.type === "sep") && !last.correct);
      playKey(getSettings(), wrong);
      // The right key, but Caps Lock gave the capital for a small letter (or the other way round).
      const caseOnly = expectedBefore !== null && typed !== expectedBefore && typed.toLowerCase() === expectedBefore.toLowerCase();
      if (wrong && capsLock && caseOnly) showCapsNote(true);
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
      handsOn();
      surface.update(u);
      cb.current.onErase?.(session.expected());
    };

    const onKeyDown = (e: KeyboardEvent) => {
      readCapsLock(e);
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
      if (emulates(st) && !e.altKey && e.key.length === 1 && e.key !== " ") {
        const ch = codeToChar(getLayout(st.layout), e.code, e.shiftKey);
        if (ch) {
          e.preventDefault();
          type(ch);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      readCapsLock(e);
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
      // Only while a composition is open. Firefox sends the committed text once more after
      // compositionend, and typing that would type the word twice.
      if (composing || ev.isComposing) {
        syncComposition(ev.data ?? "");
        return;
      }
      input.value = SENTINEL;
    };

    const onCompositionStart = () => {
      composing = true;
    };

    const onCompositionEnd = (e: CompositionEvent) => {
      syncComposition(e.data ?? "");
      composing = false;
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
      handsOff();
      // Wait a moment: focus often returns straight away (Tab to restart, a click on the text).
      blurTimer = window.setTimeout(() => setFocused(false), 600);
    };

    const onHostMouseDown = (e: MouseEvent) => {
      e.preventDefault();
      input.focus({ preventScroll: true });
    };

    /** "Press any key to continue": a key pressed away from the text returns to it, unless something else wants that key. */
    const onWindowKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement;
      if (done || active === input) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditable(active)) return;
      if (isPressable(active) && (e.key === "Enter" || e.key === " ")) return;
      if (useUi.getState().paletteOpen || document.querySelector("dialog[open]")) return;
      if (e.key.length === 1 || e.key === "Enter") {
        e.preventDefault();
        input.focus({ preventScroll: true });
      }
    };

    input.addEventListener("keydown", onKeyDown);
    input.addEventListener("keyup", onKeyUp);
    input.addEventListener("beforeinput", onBeforeInput);
    input.addEventListener("input", onInput);
    input.addEventListener("compositionstart", onCompositionStart);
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
      input.removeEventListener("compositionstart", onCompositionStart);
      input.removeEventListener("compositionend", onCompositionEnd);
      input.removeEventListener("focus", onFocus);
      input.removeEventListener("blur", onBlur);
      host.removeEventListener("mousedown", onHostMouseDown);
      window.removeEventListener("keydown", onWindowKeyDown);
      useUi.getState().setTyping(false);
      handsOff();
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
      <div role="status" className="text-center font-sans text-base text-main">
        {capsNote && <p className="mt-2">Caps Lock is on. Press Caps Lock once to turn it off.</p>}
      </div>
      {!focused && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center font-sans text-base text-text">
          Click here or press any key to continue
        </div>
      )}
    </div>
  );
}
