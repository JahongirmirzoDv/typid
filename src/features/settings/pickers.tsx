"use client";

import { Play } from "lucide-react";
import { useId } from "react";
import { playKey } from "@/features/typing/sound";
import { FONTS, useSettings, type Settings } from "@/store/settings";
import { rowById } from "./schema";

const CARD =
  "group flex cursor-pointer items-center gap-3 rounded-theme bg-surface p-3 transition-colors hover:bg-surface-2 has-[:checked]:bg-surface-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-main";

function Dot() {
  return (
    <span
      aria-hidden
      className="grid h-4 w-4 shrink-0 place-items-center rounded-full border border-sub group-has-[:checked]:border-main"
    >
      <span className="h-2 w-2 rounded-full bg-main opacity-0 group-has-[:checked]:opacity-100" />
    </span>
  );
}

/** The seven typing fonts, each written in its own face. */
export function FontPicker({ labelledBy }: { labelledBy: string }) {
  const font = useSettings((s) => s.font);
  const set = useSettings((s) => s.set);
  const name = useId();
  return (
    // `grid-cols-1`: with no column rule the one column on a phone is as wide as the longest sample (315 px
    // for Atkinson Hyperlegible Mono), which is wider than a 320 px page. This column may shrink, and the
    // sample is cut short instead.
    <div role="radiogroup" aria-labelledby={labelledBy} className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {FONTS.map((f) => (
        <label key={f.id} className={CARD}>
          <input
            type="radio"
            name={name}
            value={f.id}
            checked={f.id === font}
            onChange={() => set("font", f.id)}
            className="sr-only"
          />
          <Dot />
          <span className="min-w-0" style={{ fontFamily: `${f.css}, ui-monospace, monospace` }}>
            {/* The name is shown whole, on two lines if it must be. Only the sample is cut short. */}
            <span className="block text-text">{f.name}</span>
            <span aria-hidden className="block truncate text-sm text-sub">
              the quick brown fox 0123
            </span>
          </span>
        </label>
      ))}
    </div>
  );
}

type Sound = Settings["sound"];

/** Off, or one of three key sounds; each sound has a button to hear it first. */
export function SoundPicker({ labelledBy }: { labelledBy: string }) {
  const sound = useSettings((s) => s.sound);
  const volume = useSettings((s) => s.volume);
  const set = useSettings((s) => s.set);
  const name = useId();
  const row = rowById("sound");
  const options = row.kind === "choice" ? row.options : [];
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="grid gap-2 min-[30rem]:grid-cols-2 lg:grid-cols-4">
      {options.map((o) => (
        <div key={o.value} className="flex items-stretch gap-1">
          <label className={`${CARD} min-w-0 flex-1`}>
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={o.value === sound}
              onChange={() => set("sound", o.value as Sound)}
              className="sr-only"
            />
            <Dot />
            <span className="truncate text-text">{o.label}</span>
          </label>
          {o.value !== "off" && (
            <button
              type="button"
              aria-label={`Play the ${o.label} sound`}
              title={`Play the ${o.label} sound`}
              onClick={() => playKey({ sound: o.value as Sound, volume, errorSound: false }, false)}
              className="grid w-10 shrink-0 place-items-center rounded-theme bg-surface text-sub transition-colors hover:bg-surface-2 hover:text-text"
            >
              <Play aria-hidden size={15} />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

/** Plays the low beep a wrong key makes, at the volume in force. */
export function ErrorSoundPreview() {
  const volume = useSettings((s) => s.volume);
  return (
    <button
      type="button"
      onClick={() => playKey({ sound: "off", volume, errorSound: true }, true)}
      className="inline-flex items-center gap-2 rounded-theme bg-surface px-2.5 py-1 text-sm text-sub transition-colors hover:bg-surface-2 hover:text-text"
    >
      <Play aria-hidden size={14} />
      Play the error sound
    </button>
  );
}

/** A line of typing text at the chosen size, with the chosen caret in it. */
export function TextSample() {
  const size = useSettings((s) => s.fontSize);
  const caret = useSettings((s) => s.caret);
  return (
    <div className="overflow-hidden rounded-theme bg-surface px-4 py-3">
      <p aria-hidden className="whitespace-nowrap font-mono" style={{ fontSize: `${size}rem`, lineHeight: 1.6 }}>
        <span className="text-text">the quick</span>
        {/* The typing surface's own caret, so the sample cannot drift from the real thing. */}
        <span className="relative inline-block h-[1.6em] w-0 align-top">
          <span className="ty-caret" data-style={caret} />
        </span>
        <span className="text-sub"> brown fox jumps over the lazy dog</span>
      </p>
    </div>
  );
}
