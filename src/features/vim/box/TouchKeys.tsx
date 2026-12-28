"use client";

import { Keyboard } from "lucide-react";
import { useSyncExternalStore, type ComponentProps } from "react";
import type { VimKey } from "@/engine/vim/types";
import { isTouchOnly, watchPointers } from "@/features/editor-sim/dom";

/** The focus stays in the text, so the keyboard of the phone stays open. */
const keepFocus = (e: React.SyntheticEvent) => e.preventDefault();

function Cap({ held = false, ...rest }: { held?: boolean } & ComponentProps<"button">) {
  return (
    <button
      type="button"
      onPointerDown={keepFocus}
      onMouseDown={keepFocus}
      className={`h-11 min-w-14 rounded-theme border border-b-2 px-3 font-mono text-base ${held ? "border-main bg-main text-on-main" : "border-line bg-surface-2 text-text"}`}
      {...rest}
    />
  );
}

/** True on a phone or tablet with no mouse and no trackpad. */
export const useTouch = () => useSyncExternalStore(watchPointers, isTouchOnly, () => false);

/** Keys that the keyboard of a phone does not have. Shown on touch screens only. */
export function TouchKeys({ ctrl, onCtrl, onKey }: { ctrl: boolean; onCtrl(on: boolean): void; onKey(key: VimKey): void }) {
  if (!useTouch()) return null;
  return (
    <div className="mt-3 flex flex-col gap-2">
      <div role="group" aria-label="More keys" className="flex gap-2">
        <Cap onClick={() => onKey("<Esc>")}>Esc</Cap>
        <Cap held={ctrl} aria-pressed={ctrl} onClick={() => onCtrl(!ctrl)}>
          Ctrl
        </Cap>
        <Cap aria-label="Colon" onClick={() => onKey(":")}>
          :
        </Cap>
        <Cap aria-label="Slash" onClick={() => onKey("/")}>
          /
        </Cap>
      </div>
      <p className="flex items-center gap-2 text-sm text-sub">
        <Keyboard aria-hidden className="size-4 shrink-0" />
        Vim is made for a real keyboard. It is much easier with one.
      </p>
    </div>
  );
}
