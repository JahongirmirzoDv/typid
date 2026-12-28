"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { codeToChar } from "@/content/keyboard";
import { getLayout } from "@/content/layouts";
import { emulates, getSettings } from "@/store/settings";

export interface KeyInputHandle {
  focus(): void;
  blur(): void;
  /** The field itself, to tell its key events from others. */
  element(): HTMLInputElement | null;
}

/**
 * The hidden text field a game listens on. A real field (rather than key
 * events on the page) is what makes a phone show its keyboard, and it means a
 * game only hears keys while it has the focus: a dialog or the command palette
 * that opens takes the focus, and with it the keys.
 *
 * `onChar` gets one character per key press (Space included). Running text
 * goes through `TypingArea`; this is for the arcade games' single keys.
 */
export function KeyInput({
  ref,
  label,
  onChar,
  onEscape,
  onBlur,
}: {
  ref?: Ref<KeyInputHandle>;
  /** Accessible name of the field: what to type. */
  label: string;
  onChar(ch: string): void;
  /** Escape was pressed in the field. Return true when it was used, so nothing else acts on it. */
  onEscape?(): boolean;
  onBlur?(): void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  // Latest callbacks, so the listeners are attached once.
  const cb = useRef({ onChar, onEscape, onBlur });
  useEffect(() => {
    cb.current = { onChar, onEscape, onBlur };
  });

  useImperativeHandle(
    ref,
    () => ({
      focus: () => inputRef.current?.focus({ preventScroll: true }),
      blur: () => inputRef.current?.blur(),
      element: () => inputRef.current,
    }),
    [],
  );

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    /** What the phone keyboard's composing text held after the last input event. */
    let composed = "";

    const feed = (text: string) => {
      for (const ch of text) cb.current.onChar(ch);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (cb.current.onEscape?.()) {
          e.preventDefault();
          e.stopPropagation();
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // A held key counts once.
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
        case "insertCompositionText":
        case "insertFromComposition":
        case "deleteCompositionText":
          // Composition cannot be cancelled; it is read in onInput.
          return;
        default:
          // Enter, paste, drop, delete, undo: none of them is a key of the game.
          e.preventDefault();
      }
    };

    const onInput = (e: Event) => {
      const ev = e as InputEvent;
      if (ev.inputType === "insertCompositionText" || ev.isComposing) {
        // Pass on only what was added, so phone keyboards play letter by letter.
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

    const onBlurred = () => cb.current.onBlur?.();

    input.addEventListener("keydown", onKeyDown);
    input.addEventListener("beforeinput", onBeforeInput);
    input.addEventListener("input", onInput);
    input.addEventListener("compositionend", onCompositionEnd);
    input.addEventListener("blur", onBlurred);
    return () => {
      input.removeEventListener("keydown", onKeyDown);
      input.removeEventListener("beforeinput", onBeforeInput);
      input.removeEventListener("input", onInput);
      input.removeEventListener("compositionend", onCompositionEnd);
      input.removeEventListener("blur", onBlurred);
    };
  }, []);

  return (
    <input
      ref={inputRef}
      type="text"
      // Focused by the game, not by Tab: an invisible stop in the tab order would lose a keyboard user.
      tabIndex={-1}
      aria-label={label}
      // 16px stops iOS from zooming the page when the field gains focus.
      className="pointer-events-none absolute left-0 top-0 h-px w-px border-0 p-0 text-[16px] opacity-0 outline-none"
      autoCapitalize="off"
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      inputMode="text"
      enterKeyHint="go"
      data-gramm="false"
      data-lpignore="true"
      data-1p-ignore="true"
      data-form-type="other"
    />
  );
}
