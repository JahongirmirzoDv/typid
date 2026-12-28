"use client";

import { useEffect, useId, useImperativeHandle, useRef, type Ref } from "react";
import { codeToChar } from "@/content/keyboard";
import { getLayout } from "@/content/layouts";
import type { Layout } from "@/content/types";
import type { Pos, VimKey, VimState } from "@/engine/vim/types";
import { isTouchOnly } from "@/features/editor-sim/dom";
import { emulates, getSettings } from "@/store/settings";
import { useUi } from "@/store/ui";
import "./box.css";
import { keyLabel } from "./caps";
import { matcherOf } from "./matches";
import { noteOtherPlace } from "./otherPlaces";
import { lookOf, windowOf, type Look } from "./picture";
import { chordOf, KeyReader, type KeyNote, type Read } from "./readKey";
import type { Small } from "./small";
import { TextSurface } from "./surface";
import { useTouch } from "./TouchKeys";
import { describeLines, describePlace, KEYBOARD_NOTES, modeWords, plainMessage, type Note } from "./words";

export interface Shown {
  /** The place to go to, ringed in the text. */
  target?: Pos | null;
  /** Where spaces are wrong, once nothing else is: those that are too many are drawn as dots. */
  spaces?: Look["spaces"];
  /** What to say under the text. Left out: what Vim itself says. */
  note?: Note | null;
  /** The goal is reached: the text stands still. */
  done?: boolean;
}

export interface ScreenHandle {
  show(state: VimState, shown?: Shown): void;
  /** Adds a key to the last ones pressed, or empties the list. */
  pressed(key: VimKey | null): void;
  /** Says something to a screen reader. */
  say(text: string): void;
  /** Takes no keys until it is let go. */
  freeze(on: boolean): void;
  /** Presses a key that was not typed, for the keys on the screen. */
  send(key: VimKey): void;
  /** The next character is pressed with Ctrl, for the key on the screen. */
  holdCtrl(on: boolean): void;
  focus(): void;
}

export interface ScreenProps {
  ref: Ref<ScreenHandle>;
  /** What the box is for, for a screen reader: the task. */
  label: string;
  /** Lines to keep room for. */
  rows: number;
  autoFocus?: boolean;
  /** Draw a long text smaller (`smallFor`). */
  small?: Small;
  /** `at` is the time of the press, as `performance.now()` gives it. */
  onKey(key: VimKey, at: number): void;
  onFocus?(focused: boolean): void;
  /** Ctrl was used up by a character. */
  onCtrlUsed?(): void;
}

/** Keys shown in the status line. */
const LAST_KEYS = 12;
/** How long the keys must rest before the readable text follows. */
const READABLE_AFTER_MS = 200;
/** Free space left at the edge of the window when the page is moved to the cursor. */
const EDGE = 16;
/** With no focus anywhere, these bring it back to the text, as every character does. The others belong to the browser. */
const BACK_WITH_CTRL = new Set(["r", "d", "u", "f", "o"]);

/** True when a key belongs to something else on the page: another field, or an open dialog. */
export function isBusyElsewhere(): boolean {
  return useUi.getState().paletteOpen || document.querySelector("dialog[open], [role='dialog'][aria-modal='true']") !== null;
}

/** In the text: the cursor in any mode, and the letter to go to. */
export const CURSOR = ".vb-block, .vb-line, .vb-underline, .vb-waiting";
export const RING = ".vb-ring";

/**
 * How far the page has to move until something is in sight. 0 for what is in sight already. The lowest `covered` pixels
 * of the window are under the status line, which stays at the edge when the box goes on below it.
 */
function missing({ top, bottom }: DOMRect, covered: number): number {
  // The keyboard of a phone covers a part of the window.
  const { offsetTop: from = 0, height = window.innerHeight } = window.visualViewport ?? {};
  const to = Math.min(from + height, window.innerHeight - covered);
  if (top < from) return top - from - EDGE;
  return bottom > to ? bottom + EDGE - to : 0;
}

export const nothingHasFocus = () => !document.activeElement || document.activeElement === document.body;

/**
 * The picture of a Vim: the text, the status line under it, and a hidden text field that takes the keys. It draws what it
 * is given and passes on what is pressed. Everything that changes with a key is written to the page directly.
 */
export function Screen({ ref, label, rows, autoFocus = false, small, onKey, onFocus, onCtrlUsed }: ScreenProps) {
  const touch = useTouch();
  const leaving = useId();
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const output = useRef<HTMLDivElement>(null);
  const chip = useRef<HTMLDivElement>(null);
  const mode = useRef<HTMLSpanElement>(null);
  const pending = useRef<HTMLSpanElement>(null);
  const recording = useRef<HTMLSpanElement>(null);
  const caps = useRef<HTMLSpanElement>(null);
  const last = useRef<HTMLSpanElement>(null);
  const status = useRef<HTMLDivElement>(null);
  const says = useRef<HTMLDivElement>(null);
  const readable = useRef<HTMLDivElement>(null);
  const live = useRef<HTMLDivElement>(null);

  const reading = useRef<number | undefined>(undefined);
  const surface = useRef<TextSurface | null>(null);
  const now = useRef<{
    state: VimState | null;
    frozen: boolean;
    ctrl: boolean;
    /** A key has gone down since the text appeared. One still held from before is not meant for it. */
    ready: boolean;
    ring: Pos | null;
    /** The ring has moved, and the page has not looked for it yet. */
    newRing: boolean;
  }>({ state: null, frozen: false, ctrl: false, ready: false, ring: null, newRing: false });
  const calls = useRef({ onKey, onFocus, onCtrlUsed });
  useEffect(() => {
    calls.current = { onKey, onFocus, onCtrlUsed };
  });

  /** The line under the text: a : line that is being typed, or a note. */
  const writeNote = (note: Note | null, tone: string = note?.tone ?? "") => {
    const el = says.current!;
    // Most keys leave it as it is.
    if (tone !== "prompt" && el.dataset.tone === tone && el.textContent === (note?.text ?? "") + (note?.vim ?? "")) return;
    el.dataset.tone = tone;
    const line = document.createElement("span");
    line.textContent = note?.text ?? "";
    el.replaceChildren(line);
    if (note?.vim) {
      const own = document.createElement("small");
      own.textContent = note.vim;
      el.append(own);
    }
  };

  /** The text for reading at one's own pace. It is not a live region, so writing here says nothing aloud. */
  const writeReadable = () => {
    window.clearTimeout(reading.current);
    const { state } = now.current;
    if (state && readable.current) setText(readable.current, `${describeLines(state.lines).join("\n")}\n${describePlace(state.lines, state.cursor)}`);
  };

  /** In a low window the cursor, or the line that is being typed under the text, can be out of sight. No other key moves the page. */
  const follow = () => {
    const bring = (el: Element | null | undefined, covered: number) => {
      const by = el ? missing(el.getBoundingClientRect(), covered) : 0;
      if (by !== 0) window.scrollBy({ top: by, behavior: "instant" });
    };
    if (now.current.state?.prompt) return bring(says.current, 0);
    const covered = status.current!.getBoundingClientRect().height;
    bring(text.current?.querySelector(CURSOR), covered);
    // Once for each new ring, and after the cursor: that is where to look next.
    if (now.current.newRing) bring(text.current?.querySelector(RING), covered);
    now.current.newRing = false;
    // An empty list takes no room, so its place says nothing.
    if (output.current?.textContent) bring(output.current, covered);
  };
  const comeBack = () => {
    input.current?.focus({ preventScroll: true });
    follow();
  };

  useImperativeHandle(ref, () => ({
    show(state, { target = null, spaces = null, note = plainMessage(state.message), done = false } = {}) {
      const box = root.current;
      if (!box) return;
      surface.current ??= new TextSurface(text.current!);
      // The first one is found by whoever puts the whole task in sight.
      if (now.current.state && target && (target.line !== now.current.ring?.line || target.col !== now.current.ring.col)) now.current.newRing = true;
      now.current.ring = target;
      now.current.state = state;
      const look = { ...lookOf(state), target, spaces, matches: matcherOf(state) };
      surface.current.draw(look);

      box.dataset.mode = state.mode;
      box.dataset.done = String(done);
      const [name, meaning] = modeWords(state.mode).split(/(?=:)/);
      setText(mode.current!.firstElementChild as HTMLElement, name);
      setText(mode.current!.lastElementChild as HTMLElement, meaning ?? "");
      setText(pending.current!, state.pending);
      setText(recording.current!, state.recording === null ? "" : `recording @${state.recording}`);
      setText(output.current!, state.output.join("\n"));

      const [from, to] = windowOf(look);
      const aim = target && (target.line < from ? "up" : target.line >= to ? "down" : null);
      setText(chip.current!, aim ? `The ring is on line ${target.line + 1} ${aim === "up" ? "↑" : "↓"}` : "");
      chip.current!.dataset.up = String(aim === "up");

      if (state.prompt !== "") {
        writeNote(null, "prompt");
        const cell = document.createElement("span");
        cell.className = "vb-block";
        cell.textContent = " ";
        says.current!.firstElementChild!.append(state.prompt + state.commandLine, cell);
      } else writeNote(note, done ? "done" : undefined);

      // Nobody reads it while keys are coming, and laying it out costs more than all the rest.
      window.clearTimeout(reading.current);
      if (readable.current!.textContent === "") writeReadable();
      else reading.current = window.setTimeout(writeReadable, READABLE_AFTER_MS);
    },
    pressed(key) {
      const list = last.current!;
      if (key === null) return list.replaceChildren();
      const cap = document.createElement("kbd");
      cap.textContent = keyLabel(key);
      list.append(cap);
      if (list.childElementCount > LAST_KEYS) list.firstElementChild!.remove();
    },
    say(words) {
      if (words !== "") sayAloud(live.current, words);
    },
    freeze(on) {
      now.current.frozen = on;
      now.current.ready = false;
      if (root.current) root.current.dataset.frozen = String(on);
      if (on) useUi.getState().setHandsOn(false);
    },
    holdCtrl(on) {
      now.current.ctrl = on;
    },
    send(key) {
      if (now.current.frozen) return;
      useUi.getState().setHandsOn(true);
      calls.current.onKey(key, performance.now());
      comeBack();
    },
    focus: comeBack,
  }));

  useEffect(() => {
    const box = root.current!;
    const field = input.current!;
    const reader = new KeyReader();
    const modeNow = () => now.current.state?.mode ?? "normal";
    const tell = (note: KeyNote) => {
      writeNote(KEYBOARD_NOTES[note]);
      sayAloud(live.current, KEYBOARD_NOTES[note].text);
    };
    const told = new Set<KeyNote>();
    const tellCaps = (on: boolean) => {
      if (caps.current!.hidden !== on) return;
      caps.current!.hidden = !on;
      if (on) sayAloud(live.current, "Caps Lock is on. Press Caps Lock once to turn it off.");
    };

    /** Does what the reader found. True when the browser must keep out of it. */
    const act = (read: Read): boolean => {
      if (read.do === "browser" || read.do === "leave") return false;
      if (read.do === "keys") {
        useUi.getState().setHandsOn(true);
        const at = performance.now();
        for (let key of read.keys) {
          if (now.current.ctrl) {
            now.current.ctrl = false;
            if (/^[a-z[\]\\^]$/i.test(key)) key = chordOf(key)[0];
            calls.current.onCtrlUsed?.();
          }
          if (now.current.frozen) break;
          calls.current.onKey(key, at);
        }
        follow();
      }
      if ("note" in read && read.note) {
        // How the keyboard is read is said once. The others are about this one key.
        const once = read.note === "alphabet" || read.note === "place";
        if (!once || !told.has(read.note)) tell(read.note);
        told.add(read.note);
      }
      return read.do !== "wait";
    };

    const readDown = (e: KeyboardEvent) =>
      reader.keyDown(
        {
          key: e.key,
          code: e.code,
          ctrlKey: e.ctrlKey,
          altKey: e.altKey,
          metaKey: e.metaKey,
          shiftKey: e.shiftKey,
          altGraph: e.getModifierState?.("AltGraph") ?? false,
          isComposing: e.isComposing,
          repeat: e.repeat,
        },
        modeNow(),
      );
    /** Esc and the Ctrl chords would mean something to the page as well. */
    const keep = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      tellCaps(e.getModifierState?.("CapsLock") ?? false);
      if (now.current.frozen) {
        // One key too many does nothing here. It must not open the palette or load the page again.
        if ((e.key === "Escape" || e.ctrlKey) && ["keys", "nothing"].includes(readDown(e).do)) keep(e);
        return;
      }
      if (!e.repeat) now.current.ready = true;
      else if (!now.current.ready) return e.preventDefault();
      const settings = getSettings();
      const layout = getLayout(settings.layout);
      const emulate = emulates(settings);
      reader.emulate = emulate ? layout : null;
      if (!emulate && isElsewhereOn(layout, e)) noteOtherPlace(e.key);
      if (act(readDown(e))) keep(e);
    };

    const onBeforeInput = (e: InputEvent) => {
      if (now.current.frozen) return e.preventDefault();
      const data = e.data ?? e.dataTransfer?.getData("text/plain") ?? null;
      if (act(reader.beforeInput({ inputType: e.inputType, data }, modeNow()))) e.preventDefault();
    };
    /** The field holds nothing between two keys, so neither a phone nor the browser's undo has anything to work with. */
    const empty = () => {
      field.value = "";
    };
    const onInput = (e: Event) => {
      if (!(e as InputEvent).isComposing) empty();
    };
    const onCompositionEnd = (e: CompositionEvent) => {
      if (!now.current.frozen) act(reader.compositionEnd(e.data ?? "", modeNow()));
      empty();
    };
    const onCompositionStart = () => reader.compositionStart();

    const setFocused = (on: boolean) => {
      box.dataset.focused = String(on);
      box.dataset.live = "true";
      calls.current.onFocus?.(on);
    };
    const onFieldFocus = () => {
      box.dataset.used = "true";
      setFocused(true);
    };
    const onFieldBlur = () => {
      reader.reset();
      writeReadable();
      useUi.getState().setHandsOn(false);
      setFocused(false);
    };

    const onMouseDown = (e: MouseEvent) => {
      e.preventDefault();
      if (!now.current.frozen) field.focus({ preventScroll: true });
    };
    const drop = (e: Event) => e.preventDefault();

    const onWindowKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || now.current.frozen || !nothingHasFocus() || isBusyElsewhere()) return;
      if (e.metaKey || e.altKey) return;
      const cursor = text.current?.querySelector(CURSOR);
      const inSight = cursor && missing(cursor.getBoundingClientRect(), 0) === 0;
      // Esc belongs to the page, where it opens the list of commands, until the learner has been in the box.
      const leaves = e.key === "Escape" && !e.ctrlKey && inSight && box.dataset.used === "true";
      const ours = leaves || (e.ctrlKey ? !e.shiftKey && BACK_WITH_CTRL.has(e.key.toLowerCase()) : /^(?:\S|Enter)$/u.test(e.key));
      if (!ours) return;
      // Whoever sees the cursor means the text: without its first key, "daw" would open Insert mode and write a w.
      const counts = e.key !== "Enter" && inSight;
      if (!counts) e.preventDefault();
      comeBack();
      // The browser types the letter into the field, which has the focus by then.
      if (counts) onKeyDown(e);
    };

    field.addEventListener("keydown", onKeyDown);
    field.addEventListener("beforeinput", onBeforeInput);
    field.addEventListener("input", onInput);
    field.addEventListener("compositionstart", onCompositionStart);
    field.addEventListener("compositionend", onCompositionEnd);
    field.addEventListener("focus", onFieldFocus);
    field.addEventListener("blur", onFieldBlur);
    field.addEventListener("drop", drop);
    box.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onWindowKeyDown);

    // On a touch screen the focus would open the keyboard over the task.
    if (autoFocus && !isTouchOnly()) field.focus({ preventScroll: true });
    else box.dataset.live = "true";

    return () => {
      field.removeEventListener("keydown", onKeyDown);
      field.removeEventListener("beforeinput", onBeforeInput);
      field.removeEventListener("input", onInput);
      field.removeEventListener("compositionstart", onCompositionStart);
      field.removeEventListener("compositionend", onCompositionEnd);
      field.removeEventListener("focus", onFieldFocus);
      field.removeEventListener("blur", onFieldBlur);
      field.removeEventListener("drop", drop);
      box.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onWindowKeyDown);
      useUi.getState().setHandsOn(false);
      window.clearTimeout(reading.current);
      surface.current = null;
    };
    // The listeners read everything that changes through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={root} className="vb" data-mode="normal" data-focused="false" data-frozen="false" data-small={small} translate="no">
      <div className="vb-window" style={{ "--vb-rows": rows } as React.CSSProperties}>
        <textarea
          ref={input}
          className="vb-input"
          aria-label={label}
          aria-describedby={touch ? undefined : leaving}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          data-gramm="false"
          data-gramm_editor="false"
          data-enable-grammarly="false"
          data-lpignore="true"
          data-1p-ignore="true"
          data-form-type="other"
          rows={1}
        />
        <div ref={text} className="vb-text" aria-hidden />
        <div ref={output} className="vb-output" />
        <div ref={chip} className="vb-chip" aria-hidden />
      </div>
      <div ref={status} className="vb-status">
        <div className="vb-bar">
          <span ref={mode} className="vb-mode">
            <span />
            <span className="vb-meaning" />
          </span>
          <span ref={pending} className="vb-pending" />
          <span ref={recording} className="vb-recording" />
          <span ref={caps} className="vb-caps" hidden>
            Caps Lock is on
          </span>
          <span ref={last} className="vb-last" aria-hidden />
        </div>
        <div ref={says} className="vb-says" />
        <div className="vb-away" aria-hidden>
          {touch ? "Tap here to type." : "The keys do not go here now. Click here or press Enter."}
        </div>
      </div>
      <p id={leaving} hidden>
        Tab leaves the box. While you type text, press Esc first and then Tab.
      </p>
      <div ref={readable} className="sr-only whitespace-pre-line" />
      <div ref={live} role="status" className="sr-only" />
    </div>
  );
}

/** The key typed another character than the layout in the settings has there. */
function isElsewhereOn(layout: Layout, e: KeyboardEvent): boolean {
  if (!/^[\x21-\x7e]$/.test(e.key) || e.ctrlKey || e.metaKey || e.getModifierState?.("CapsLock")) return false;
  const there = codeToChar(layout, e.code, e.shiftKey);
  return there !== null && there !== e.key;
}

/** The same words twice are said twice only when the text changes, so a blank comes and goes. */
function sayAloud(el: HTMLElement | null, words: string): void {
  if (el) el.textContent = el.textContent === words ? `${words}\u00a0` : words;
}

function setText(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}
