"use client";

import { X } from "lucide-react";
import { useId } from "react";
import { locate } from "@/content/keyboard";
import type { KeyStat } from "@/engine/adaptive";
import { KeyboardVisual, type KeyTone } from "@/features/learn/visuals";
import { useLook } from "@/features/recall/useLook";
import { toneOf } from "@/features/trainer/drill";
import { Button, Segmented } from "@/ui";
import { toggleKey } from "./catalog";
import type { OptionDef, Options } from "./types";

function KeyPicker({
  def,
  value,
  onChange,
  keyStats,
  targetWpm,
}: {
  def: Extract<OptionDef, { kind: "keys" }>;
  value: string;
  onChange(value: string): void;
  keyStats: Readonly<Record<string, KeyStat>>;
  targetWpm: number;
}) {
  const look = useLook();
  const picked = [...value];
  const marked = picked.map((ch) => locate(look.layout, ch)?.key.code).filter((c): c is string => Boolean(c));

  // Colour the keys by how well they are known, so the weak ones are easy to pick.
  const tones: Record<string, KeyTone> = {};
  for (const [ch, stat] of Object.entries(keyStats)) {
    const at = locate(look.layout, ch);
    if (at && !at.shift && at.key.kind === "char") tones[at.key.code] = toneOf(stat, targetWpm);
  }

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm text-sub">
        <span>
          {picked.length === 0
            ? `Pick one to ${def.max === 3 ? "three" : def.max} keys on the keyboard below.`
            : "Your keys:"}
        </span>
        {picked.length > 0 && (
          <>
            <span className="flex gap-1.5">
              {picked.map((ch) => (
                <kbd key={ch} className="rounded bg-main px-2 py-0.5 font-mono text-sm text-on-main">
                  {/^[a-z]$/.test(ch) ? ch.toUpperCase() : ch}
                </kbd>
              ))}
            </span>
            <Button size="sm" variant="ghost" onClick={() => onChange("")}>
              <X aria-hidden size={14} />
              Clear
            </Button>
          </>
        )}
      </div>
      <KeyboardVisual
        layout={look.layout}
        shape={look.shape}
        legends={look.legends}
        rows={["number", "top", "home", "bottom"]}
        size="md"
        next={marked}
        tones={tones}
        label={`${def.label}: choose up to ${def.max}`}
        onKeyClick={(code) => {
          const ch = look.layout.chars[code]?.[0];
          if (ch) onChange(toggleKey(value, ch, def.max));
        }}
      />
    </div>
  );
}

/**
 * A mode's options, above the text: a few choices side by side, a drop-down
 * for longer lists, or a keyboard to pick keys on.
 */
export function OptionsBar({
  options: defs,
  values,
  onChange,
  onHold,
  keyStats,
  targetWpm,
}: {
  options: readonly OptionDef[];
  values: Options;
  onChange(id: string, value: string): void;
  /**
   * True while the keyboard focus is inside a control that takes several key
   * presses to use (a drop-down, the key picker), so the text must not take
   * the focus away after each change.
   */
  onHold(hold: boolean): void;
  keyStats: Readonly<Record<string, KeyStat>>;
  targetWpm: number;
}) {
  const id = useId();
  if (defs.length === 0) return null;

  return (
    <div className="flex w-full flex-wrap items-center justify-center gap-x-6 gap-y-3">
      {defs.map((def) => {
        const value = values[def.id] ?? def.default;
        if (def.kind === "choice") {
          return (
            <div key={def.id} className="flex items-center gap-2">
              <span className="text-sm text-sub" aria-hidden>
                {def.label}
              </span>
              <Segmented
                label={def.label}
                value={value}
                options={def.choices.map((c) => ({ value: c.value, label: c.label }))}
                onChange={(v) => onChange(def.id, v)}
              />
            </div>
          );
        }
        if (def.kind === "select") {
          const selectId = `${id}-${def.id}`;
          return (
            // On a narrow phone the label goes above, so the longest choice still shows in full.
            <div key={def.id} className="flex min-w-0 flex-wrap items-center justify-center gap-2">
              <label htmlFor={selectId} className="text-sm text-sub">
                {def.label}
              </label>
              <select
                id={selectId}
                value={value}
                // Chosen with the mouse: let go of the focus, so the text takes it. Chosen with the
                // arrow keys: keep it, or every step through the list would move the focus away.
                data-pointer="false"
                onPointerDown={(e) => (e.currentTarget.dataset.pointer = "true")}
                onKeyDown={(e) => (e.currentTarget.dataset.pointer = "false")}
                onChange={(e) => {
                  onChange(def.id, e.target.value);
                  if (e.currentTarget.dataset.pointer === "true") e.currentTarget.blur();
                }}
                onFocus={() => onHold(true)}
                onBlur={() => onHold(false)}
                className="min-w-0 max-w-full rounded-theme border border-line bg-surface px-3 py-1.5 text-sm text-text"
              >
                {def.choices.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          );
        }
        return (
          <div
            key={def.id}
            className="w-full"
            // A click hands the focus to the text; someone using the arrow keys keeps their place.
            onFocus={(e) => onHold(e.target.matches(":focus-visible"))}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) onHold(false);
            }}
          >
            <KeyPicker def={def} value={value} onChange={(v) => onChange(def.id, v)} keyStats={keyStats} targetWpm={targetWpm} />
          </div>
        );
      })}
    </div>
  );
}
