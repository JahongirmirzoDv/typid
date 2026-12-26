"use client";

import { FINGER_TOKEN } from "@/content/keyboard";
import type { FingerName } from "@/content/types";

const LEGEND: readonly (readonly [FingerName, string])[] = [
  ["pinky", "Pinky"],
  ["ring", "Ring"],
  ["middle", "Middle"],
  ["index", "Index"],
  ["thumb", "Thumb"],
];

/** Swatch per finger token (`FINGER_TOKEN`). */
const SWATCH: Readonly<Record<string, string>> = {
  "finger-1": "bg-finger-1",
  "finger-2": "bg-finger-2",
  "finger-3": "bg-finger-3",
  "finger-4": "bg-finger-4",
  "finger-thumb": "bg-finger-thumb",
};

/**
 * Which colour is which finger. The two hands mirror each other, so one row
 * of five covers both.
 */
export function FingerLegend({ className = "" }: { className?: string }) {
  return (
    <ul
      aria-label="Finger colours"
      className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-sub [print-color-adjust:exact] ${className}`}
    >
      {LEGEND.map(([name, label]) => (
        <li key={name} className="flex items-center gap-1.5">
          <span aria-hidden className={`h-3 w-3 rounded-[3px] ${SWATCH[FINGER_TOKEN[`left-${name}`]]}`} />
          {label}
        </li>
      ))}
    </ul>
  );
}
