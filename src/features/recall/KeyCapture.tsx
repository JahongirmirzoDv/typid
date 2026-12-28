"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { codeToChar } from "@/content/keyboard";
import { getLayout } from "@/content/layouts";
import { emulates, getSettings } from "@/store/settings";
import { useUi } from "@/store/ui";

/** Somewhere text is typed or chosen: its keys are its own. */
function isTextField(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (el as HTMLElement).isContentEditable;
}

/** A button or link: it keeps Enter and Space, but has no use for letters. */
function isPressable(el: Element | null): boolean {
  return el !== null && (el.tagName === "BUTTON" || el.tagName === "A");
}

/**
 * The stage of an exercise answered on the real keyboard. It holds a hidden
 * text field, so a phone shows its keyboard and a screen reader has something
 * to type into, and passes on one character per key press. Running text goes
 * through `TypingArea`; this is only for single-key answers.
 *
 * `onChar` gets what was typed (a space included); `onEnter` gets Enter.
 */
export function KeyCapture({
  label,
  onChar,
  onEnter,
  children,
  className = "",
}: {
  /** Accessible name of the hidden field: what to type. */
  label: string;
  onChar(ch: string): void;
  onEnter?(): void;
  children: ReactNode;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  /** True while the keyboard focus is somewhere on the stage. */
  const [inside, setInside] = useState(true);

  // Latest callbacks, so the listeners are attached once.
  const cb = useRef({ onChar, onEnter });
  useEffect(() => {
    cb.current = { onChar, onEnter };
  });

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    /** What the phone keyboard's composing text held after the last input event. */
    let composed = "";

    const feed = (text: string) => {
      for (const ch of text) cb.current.onChar(ch);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Enter") {
        e.preventDefault();
        if (!e.repeat) cb.current.onEnter?.();
        return;
      }
      // A held key answers once.
      if (e.repeat) {
        e.preventDefault();
        return;
      }
      // Typing a different layout on a keyboard the system thinks is QWERTY.
      const st = getSettings();
      if (emulates(st) && e.key.length === 1 && e.key !== " ") {
        const ch = codeToChar(getLayout(st.layout), e.code, e.shiftKey);
        if (ch) {
          e.preventDefault();
          feed(ch);
        }
      }
    };

    const onBeforeInput = (e: InputEvent) => {
      switch (e.inputType) {
        case "insertText":
          if (e.isComposing) return;
          e.preventDefault();
          if (e.data) feed(e.data);
          return;
        case "insertLineBreak":
        case "insertParagraph":
          e.preventDefault();
          cb.current.onEnter?.();
          return;
        case "insertCompositionText":
        case "insertFromComposition":
        case "deleteCompositionText":
          // Composition cannot be cancelled; it is read in onInput.
          return;
        default:
          // Paste, drop, delete, undo: none of them is an answer.
          e.preventDefault();
      }
    };

    const onInput = (e: Event) => {
      const ev = e as InputEvent;
      if (ev.inputType === "insertCompositionText" || ev.isComposing) {
        // Pass on only what was added, so phone keyboards answer letter by letter.
        const next = ev.data ?? "";
        let same = 0;
        while (same < composed.length && same < next.length && composed[same] === next[same]) same++;
        if (next.length > same) feed(next.slice(same));
        composed = next;
        return;
      }
      input.value = "";
    };

    const onCompositionEnd = () => {
      composed = "";
      input.value = "";
    };

    /** A key pressed while nothing is focused comes back to the exercise. */
    const onWindowKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement;
      if (active === input) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (useUi.getState().paletteOpen) return;
      if (isTextField(active)) return;
      const printable = e.key.length === 1 && e.key !== " ";
      // A focused button or link keeps Enter for itself; a letter always goes back to the exercise.
      if (printable || (e.key === "Enter" && !isPressable(active))) {
        e.preventDefault();
        input.focus({ preventScroll: true });
      }
    };

    input.addEventListener("keydown", onKeyDown);
    input.addEventListener("beforeinput", onBeforeInput);
    input.addEventListener("input", onInput);
    input.addEventListener("compositionend", onCompositionEnd);
    window.addEventListener("keydown", onWindowKeyDown);
    input.focus({ preventScroll: true });
    // Some phones only give focus on a tap: then say so, instead of looking ready.
    if (document.activeElement !== input) setInside(false);

    return () => {
      input.removeEventListener("keydown", onKeyDown);
      input.removeEventListener("beforeinput", onBeforeInput);
      input.removeEventListener("input", onInput);
      input.removeEventListener("compositionend", onCompositionEnd);
      window.removeEventListener("keydown", onWindowKeyDown);
    };
  }, []);

  const focus = () => inputRef.current?.focus({ preventScroll: true });

  return (
    // A click anywhere on the stage, or on a button inside it, keeps the keyboard listening.
    <div
      onMouseDown={(e) => {
        e.preventDefault();
        focus();
      }}
      onClick={focus}
      onFocus={() => setInside(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setInside(false);
      }}
      className={`relative flex flex-col items-center gap-6 rounded-theme border-2 px-3 py-8 sm:px-8 ${
        inside ? "border-main" : "border-line"
      } ${className}`}
    >
      <input
        ref={inputRef}
        type="text"
        aria-label={label}
        // 16px stops iOS from zooming the page when the field gains focus.
        className="pointer-events-none absolute left-0 top-0 h-px w-px border-0 p-0 text-[16px] opacity-0 outline-none"
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        inputMode="text"
        enterKeyHint="next"
        data-gramm="false"
        data-lpignore="true"
        data-1p-ignore="true"
        data-form-type="other"
      />
      {children}
      {!inside && (
        <div className="absolute inset-0 grid place-items-center rounded-theme bg-bg/90 p-4 text-center text-text">
          Click here or press any key to continue
        </div>
      )}
    </div>
  );
}
