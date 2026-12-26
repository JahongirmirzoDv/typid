"use client";

import { useId, useMemo, type CSSProperties } from "react";
import { blankKeyName, clusterKeyName, numpadGeometry, type KeyLegend } from "./keyboard-geometry";
import { ARROW_HINT, KeyCap, NEXT_LOOK, PLAIN_LOOK, fingerLook, useRovingKeys } from "./KeyboardVisual";
import type { NumpadVisualProps } from "./visual.types";

const SIZE: Readonly<Record<NonNullable<NumpadVisualProps["size"]>, string>> = {
  sm: "max-w-[10rem]",
  md: "max-w-[14rem]",
};

/** Digits and signs are written large; "Num Lock" and "Enter" are small labels. */
function legendOf(label: string): KeyLegend {
  return { kind: label.length === 1 ? "char" : "word", main: label };
}

/**
 * The number pad, drawn from `NUMPAD_KEYS`, with the same states as the main
 * keyboard: `next` (filled accent), finger colours, a flash on the pressed
 * key, blank keys, and buttons when `onKeyClick` is given. The bump is on 5.
 */
export function NumpadVisual({
  next,
  pressed,
  fingerColors = false,
  blank = false,
  onKeyClick,
  size = "md",
  className = "",
}: NumpadVisualProps) {
  const geometry = useMemo(() => numpadGeometry(), []);
  const interactive = typeof onKeyClick === "function";
  const roving = useRovingKeys(geometry, "Numpad5");
  const hintId = useId();

  const box: CSSProperties & Record<"--u", string> = {
    aspectRatio: `${geometry.width} / ${geometry.height}`,
    "--u": `calc(100cqw / ${geometry.width})`,
  };

  const keys = geometry.keys.map((placed) => {
    const { code, key } = placed;
    const isNext = next?.includes(code) ?? false;
    const flash = pressed && pressed.code === code ? pressed : null;
    return (
      <KeyCap
        key={code}
        placed={placed}
        total={geometry}
        look={isNext ? NEXT_LOOK : fingerColors ? fingerLook(key.finger) : PLAIN_LOOK}
        legend={blank ? null : legendOf(key.label)}
        flashAt={flash ? flash.at : null}
        flashCorrect={flash?.correct ?? false}
        name={interactive ? (blank ? blankKeyName(placed.rowIndex, placed.position) : clusterKeyName(key)) : undefined}
        tabIndex={interactive ? (roving.active === code ? 0 : -1) : undefined}
        onPress={onKeyClick}
      />
    );
  });

  const frame = `@container w-full ${SIZE[size]} [print-color-adjust:exact] ${className}`;
  const label = blank ? "Blank number pad" : "Number pad";
  const picture = (
    <div className="relative w-full select-none font-mono" style={box}>
      {keys}
    </div>
  );

  if (!interactive) {
    return (
      <div role="img" aria-label={label} className={frame}>
        {picture}
      </div>
    );
  }
  return (
    <div
      role="group"
      aria-label={label}
      aria-describedby={hintId}
      className={frame}
      onKeyDown={roving.onKeyDown}
      onFocus={roving.onFocus}
    >
      <span id={hintId} className="sr-only">
        {ARROW_HINT}
      </span>
      {picture}
    </div>
  );
}
