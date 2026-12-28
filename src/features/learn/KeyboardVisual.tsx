"use client";

import {
  memo,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { FINGER_TOKEN } from "@/content/keyboard";
import type { Finger, Row } from "@/content/types";
import {
  ISO_EXTRA_KEY,
  blankKeyName,
  insetOutline,
  keyAccessibleName,
  keyLegend,
  keyboardGeometry,
  neighbourCode,
  roundedPath,
  rowEdgeCode,
  type Geometry,
  type KeyLegend,
  type PlacedKey,
  type Point,
} from "./keyboard-geometry";
import type { KeyTone, KeyboardVisualProps } from "./visual.types";

/* ------------------------------------------------------------------ */
/* How a key is painted                                                 */
/* ------------------------------------------------------------------ */

/** An outline drawn just inside a key: as a CSS border, and as an SVG stroke for the tall Enter. */
export interface KeyEdge {
  border: string;
  stroke: string;
  dashed?: boolean;
  /** A hairline instead of a line that grows with the key. */
  thin?: boolean;
}

/** The colours of a key cap: its background (as a box and as an SVG fill) and its legend. */
export interface KeyLook {
  bg: string;
  fill: string;
  ink: string;
  edge?: KeyEdge;
}

/**
 * A plain key. The hairline keeps it visible where the surface is close to
 * what is behind it: on a card, and on the darkest themes.
 */
export const PLAIN_LOOK: KeyLook = {
  bg: "bg-surface",
  fill: "fill-surface",
  ink: "text-text",
  edge: { border: "border-line/60", stroke: "stroke-line/60", thin: true },
};

/** The key to press next: filled with the accent. */
export const NEXT_LOOK: KeyLook = { bg: "bg-main", fill: "fill-main", ink: "text-on-main" };

/** A soft accent outline for marked keys. */
export const MARKED_EDGE: KeyEdge = { border: "border-main/70", stroke: "stroke-main/70" };

/** A tint per finger token (`FINGER_TOKEN`), strong enough to tell the five apart on every theme. */
const FINGER_LOOK: Readonly<Record<string, KeyLook>> = {
  "finger-1": { bg: "bg-finger-1/40", fill: "fill-finger-1/40", ink: "text-text" },
  "finger-2": { bg: "bg-finger-2/40", fill: "fill-finger-2/40", ink: "text-text" },
  "finger-3": { bg: "bg-finger-3/40", fill: "fill-finger-3/40", ink: "text-text" },
  "finger-4": { bg: "bg-finger-4/40", fill: "fill-finger-4/40", ink: "text-text" },
  "finger-thumb": { bg: "bg-finger-thumb/40", fill: "fill-finger-thumb/40", ink: "text-text" },
};

/**
 * Tones for maps. They differ in more than hue, so they can be told apart
 * without colour: an empty outline, a dashed outline, a light fill, a solid fill.
 */
const TONE_LOOK: Readonly<Record<KeyTone, KeyLook>> = {
  none: {
    bg: "bg-transparent",
    fill: "fill-transparent",
    ink: "text-sub",
    edge: { border: "border-line", stroke: "stroke-line" },
  },
  weak: {
    bg: "bg-error/25",
    fill: "fill-error/25",
    ink: "text-text",
    edge: { border: "border-error", stroke: "stroke-error", dashed: true },
  },
  ok: { bg: "bg-success/25", fill: "fill-success/25", ink: "text-text" },
  good: { bg: "bg-success", fill: "fill-success", ink: "text-bg" },
};

export function fingerLook(finger: Finger): KeyLook {
  return FINGER_LOOK[FINGER_TOKEN[finger]] ?? PLAIN_LOOK;
}

/** The colours of a tone, for drawing a legend beside a map. */
export function toneLook(tone: KeyTone): KeyLook {
  return TONE_LOOK[tone];
}

/* ------------------------------------------------------------------ */
/* One key cap                                                          */
/* ------------------------------------------------------------------ */

/** Space left free on each side of a key, the corner radius and the outline width, in key units. */
const GAP = 0.04;
const RADIUS = 0.12;
const EDGE = 0.05;

/** How long the pressed-key flash stays, in milliseconds. */
const FLASH_MS = 450;

function pct(fraction: number): string {
  return `${Number((fraction * 100).toFixed(4))}%`;
}

function motionReduced(): boolean {
  return (
    document.documentElement.dataset.motion === "reduce" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

interface ShapePaths {
  viewBox: string;
  fill: string;
  edge: string;
  focus: string;
}

/** SVG paths for a key that is not a rectangle, in hundredths of a key unit from the key's own corner. */
function shapePaths(placed: PlacedKey<unknown>): ShapePaths | null {
  if (!placed.outline) return null;
  const local: Point[] = placed.outline.map(([x, y]) => [(x - placed.x) * 100, (y - placed.y) * 100]);
  return {
    viewBox: `0 0 ${placed.w * 100} ${placed.h * 100}`,
    fill: roundedPath(insetOutline(local, GAP * 100), RADIUS * 100),
    edge: roundedPath(insetOutline(local, (GAP + EDGE / 2) * 100), (RADIUS - EDGE / 2) * 100),
    focus: roundedPath(insetOutline(local, (GAP - 0.07) * 100), (RADIUS + 0.07) * 100),
  };
}

/**
 * The brief flash on the key just pressed. It is mounted afresh for every
 * press (the parent keys it by time), fades out, and is then hidden. With
 * reduced motion it does not fade: it shows, then goes.
 */
function Flash({ correct, shape }: { correct: boolean; shape: ShapePaths | null }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fade =
      motionReduced() || typeof el.animate !== "function"
        ? null
        : el.animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: FLASH_MS, easing: "ease-in", fill: "forwards" });
    const timer = window.setTimeout(() => {
      el.style.visibility = "hidden";
    }, FLASH_MS);
    return () => {
      window.clearTimeout(timer);
      fade?.cancel();
      el.style.visibility = "";
    };
  }, []);

  // A wrong press also gets an outline, so right and wrong differ in more than colour.
  const box = correct ? "bg-success" : "bg-error border-[length:max(calc(var(--u)*0.06),2px)] border-text/70";
  return (
    <span
      ref={ref}
      aria-hidden
      data-flash={correct ? "right" : "wrong"}
      className={`pointer-events-none absolute inset-0 rounded-[inherit] opacity-90 ${shape ? "" : box}`}
    >
      {shape && (
        <svg viewBox={shape.viewBox} className="absolute inset-0 h-full w-full overflow-visible">
          <path d={shape.fill} className={correct ? "fill-success" : "fill-error"} />
          {!correct && <path d={shape.edge} fill="none" strokeWidth={6} className="stroke-text/70" />}
        </svg>
      )}
    </span>
  );
}

function Legend({ legend, lowercase }: { legend: KeyLegend; lowercase: boolean }) {
  if (legend.kind === "char") {
    return (
      <span className="relative text-[length:max(calc(var(--u)*0.4),0.5rem)] font-medium leading-none">
        {legend.main}
      </span>
    );
  }
  if (legend.kind === "pair") {
    return (
      <span className="relative flex flex-col items-center gap-[calc(var(--u)*0.07)] text-[length:max(calc(var(--u)*0.27),0.4375rem)] leading-none">
        <span className="opacity-80">{legend.upper}</span>
        <span>{legend.main}</span>
      </span>
    );
  }
  return (
    <span
      className={`relative px-[calc(var(--u)*0.03)] text-center font-sans text-[length:max(calc(var(--u)*0.19),0.34375rem)] leading-[1.15] tracking-tight opacity-80 ${
        lowercase ? "lowercase" : ""
      }`}
    >
      {legend.main}
    </span>
  );
}

export interface KeyCapProps {
  placed: PlacedKey<unknown>;
  /** Size of the whole picture in key units. */
  total: { width: number; height: number };
  look: KeyLook;
  /** An outline that replaces the look's own, for marked keys. */
  edge?: KeyEdge | null;
  /** What to write on the key; `null` leaves it blank. */
  legend: KeyLegend | null;
  /** Write word legends in lower case, as on a Mac keyboard. */
  lowercase?: boolean;
  /** Time of the press to flash for, or `null`. A new time replays the flash. */
  flashAt?: number | null;
  flashCorrect?: boolean;
  /** Extra content for the top right corner. */
  corner?: ReactNode;
  /** With `onPress`, the key is a button: its accessible name and place in the tab order. */
  name?: string;
  tabIndex?: number;
  onPress?(code: string): void;
}

/**
 * One key, placed by percentages inside a box that keeps the picture's aspect
 * ratio. Sizes inside the key use `--u`, the width of one key unit, which the
 * box sets from its container.
 */
export const KeyCap = memo(function KeyCap({
  placed,
  total,
  look,
  edge,
  legend,
  lowercase = false,
  flashAt = null,
  flashCorrect = false,
  corner,
  name,
  tabIndex,
  onPress,
}: KeyCapProps) {
  const shape = useMemo(() => shapePaths(placed), [placed]);
  const outline = edge ?? look.edge ?? null;
  const interactive = typeof onPress === "function";

  const slot: CSSProperties = {
    left: pct(placed.x / total.width),
    top: pct(placed.y / total.height),
    width: pct(placed.w / total.width),
    height: pct(placed.h / total.height),
  };

  // The legend of the tall Enter sits in its long arm, not in the middle of its bounding box.
  const arm = placed.parts[placed.parts.length - 1];
  const legendBox: CSSProperties | undefined = shape
    ? { left: pct((arm.x - placed.x) / placed.w), width: pct(arm.w / placed.w), top: 0, height: "100%" }
    : undefined;

  const body = (
    <>
      {shape && (
        <svg
          aria-hidden
          viewBox={shape.viewBox}
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
        >
          <path d={shape.fill} className={`${look.fill} ${interactive ? "pointer-events-auto" : ""}`} />
          {outline && (
            <path
              d={outline.thin ? shape.fill : shape.edge}
              fill="none"
              strokeWidth={outline.thin ? 1 : EDGE * 100}
              vectorEffect={outline.thin ? "non-scaling-stroke" : undefined}
              strokeDasharray={outline.dashed ? "11 8" : undefined}
              className={outline.stroke}
            />
          )}
          {interactive && (
            <>
              <path d={shape.fill} className="fill-text opacity-0 group-hover/key:opacity-10" />
              <path
                d={shape.focus}
                fill="none"
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
                className="stroke-main opacity-0 group-focus-visible/key:opacity-100"
              />
            </>
          )}
        </svg>
      )}
      {!shape && outline && (
        <span
          aria-hidden
          className={`pointer-events-none absolute inset-0 rounded-[inherit] ${
            outline.thin ? "border" : "border-[length:max(calc(var(--u)*0.05),1.5px)]"
          } ${outline.dashed ? "border-dashed" : "border-solid"} ${outline.border}`}
        />
      )}
      {flashAt !== null && <Flash key={flashAt} correct={flashCorrect} shape={shape} />}
      {!shape && interactive && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-[inherit] bg-text opacity-0 group-hover/key:opacity-10"
        />
      )}
      {legend &&
        (legendBox ? (
          <span className="pointer-events-none absolute flex items-center justify-center" style={legendBox}>
            <Legend legend={legend} lowercase={lowercase} />
          </span>
        ) : (
          <Legend legend={legend} lowercase={lowercase} />
        ))}
      {placed.bump && (
        <span
          aria-hidden
          data-bump=""
          className="pointer-events-none absolute bottom-[10%] left-1/2 h-[max(calc(var(--u)*0.05),1.5px)] w-[28%] -translate-x-1/2 rounded-full bg-current opacity-60"
        />
      )}
      {corner != null && corner !== false && (
        <span className="pointer-events-none absolute right-[calc(var(--u)*0.1)] top-[calc(var(--u)*0.1)] flex text-[length:calc(var(--u)*0.2)] leading-none">
          {corner}
        </span>
      )}
    </>
  );

  const cap = `group/key relative flex h-full w-full items-center justify-center rounded-[calc(var(--u)*0.12)]! ${look.ink} ${
    shape ? "" : `overflow-hidden ${look.bg}`
  }`;

  return (
    <div
      className={`absolute focus-within:z-10 ${shape ? "pointer-events-none" : "p-[calc(var(--u)*0.04)]"}`}
      style={slot}
    >
      {interactive ? (
        <button
          type="button"
          data-code={placed.code}
          aria-label={name}
          tabIndex={tabIndex}
          onClick={() => onPress(placed.code)}
          // The tall Enter takes clicks on its drawn shape only, and draws its own focus ring around it.
          className={`${cap} cursor-pointer ${shape ? "pointer-events-none focus-visible:outline-none!" : ""}`}
        >
          {body}
        </button>
      ) : (
        <div data-code={placed.code} className={cap}>
          {body}
        </div>
      )}
    </div>
  );
});

/* ------------------------------------------------------------------ */
/* Moving between clickable keys                                        */
/* ------------------------------------------------------------------ */

const ARROWS: Readonly<Record<string, "up" | "down" | "left" | "right">> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
};

function codeOfTarget(target: EventTarget): string | null {
  return target instanceof HTMLElement ? (target.closest<HTMLElement>("[data-code]")?.dataset.code ?? null) : null;
}

/**
 * A clickable picture is one stop in the tab order. Inside it the arrow keys
 * move between keys, and Home and End jump to the ends of a row, so nobody has
 * to press Tab sixty times. `start` is the key that takes focus first.
 */
export function useRovingKeys(geometry: Geometry<unknown>, start: string) {
  const [current, setCurrent] = useState(start);
  const active = geometry.byCode.has(current)
    ? current
    : geometry.byCode.has(start)
      ? start
      : (geometry.keys[0]?.code ?? "");

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const code = codeOfTarget(event.target);
    if (!code) return;
    const direction = ARROWS[event.key];
    let to: string | null;
    if (direction) to = neighbourCode(geometry, code, direction);
    else if (event.key === "Home") to = rowEdgeCode(geometry, code, "start");
    else if (event.key === "End") to = rowEdgeCode(geometry, code, "end");
    else return;
    event.preventDefault();
    if (!to || to === code) return;
    setCurrent(to);
    event.currentTarget.querySelector<HTMLElement>(`[data-code="${to}"]`)?.focus();
  };

  const onFocus = (event: FocusEvent<HTMLElement>) => {
    const code = codeOfTarget(event.target);
    if (code) setCurrent(code);
  };

  return { active, onKeyDown, onFocus };
}

/** Shown to screen readers on a clickable picture. */
export const ARROW_HINT = "Use the arrow keys to move between keys.";

/* ------------------------------------------------------------------ */
/* The keyboard                                                         */
/* ------------------------------------------------------------------ */

const SIZE: Readonly<Record<NonNullable<KeyboardVisualProps["size"]>, string>> = {
  sm: "max-w-[24rem]",
  md: "max-w-[42rem]",
  lg: "max-w-[58rem]",
};

/**
 * The main block of the keyboard, drawn from `KEYS`. It fills the width it is
 * given, up to the cap of its `size`, and keeps its shape at any width.
 *
 * States, strongest first: `next` (filled accent), a tone from `tones`, the
 * finger colour, the plain key. `marked` adds a soft outline, `pressed` a
 * brief flash. With `onKeyClick` every key is a button.
 *
 * `renderKey` content goes in the top right corner of the key; size it in
 * `em`, where 1em is a fifth of a key. It is not called for an extra ISO key
 * that only repeats the backslash key.
 *
 * A layout that belongs to one shape is always drawn in it.
 */
export function KeyboardVisual({
  layout,
  next,
  marked,
  tones,
  pressed,
  fingerColors = false,
  blank = false,
  shifted = false,
  rows,
  shape = "ansi",
  legends = "pc",
  onKeyClick,
  renderKey,
  size = "md",
  label,
  className = "",
}: KeyboardVisualProps) {
  const rowsKey = rows ? rows.join(",") : "";
  const drawnShape = layout.shape ?? shape;
  const geometry = useMemo(
    () =>
      keyboardGeometry({
        shape: drawnShape,
        rows: rowsKey ? (rowsKey.split(",") as Row[]) : undefined,
        macOrder: legends === "mac",
      }),
    [drawnShape, rowsKey, legends],
  );

  const legendByCode = useMemo(() => {
    const map = new Map<string, KeyLegend>();
    if (!blank) for (const placed of geometry.keys) map.set(placed.code, keyLegend(layout, placed.key, { shifted, legends }));
    return map;
  }, [geometry, layout, shifted, legends, blank]);

  const interactive = typeof onKeyClick === "function";
  const roving = useRovingKeys(geometry, "KeyF");
  const hintId = useId();

  const box: CSSProperties & Record<"--u", string> = {
    aspectRatio: `${geometry.width} / ${geometry.height}`,
    "--u": `calc(100cqw / ${geometry.width})`,
  };

  const keys = geometry.keys.map((placed) => {
    const { code, key } = placed;
    const tone = tones?.[code];
    const isNext = next?.includes(code) ?? false;
    const look = isNext ? NEXT_LOOK : tone ? TONE_LOOK[tone] : fingerColors ? fingerLook(key.finger) : PLAIN_LOOK;
    const isMarked = !isNext && (marked?.includes(code) ?? false);
    const flash = pressed && pressed.code === code ? pressed : null;
    return (
      <KeyCap
        key={code}
        placed={placed}
        total={geometry}
        look={look}
        edge={isMarked ? MARKED_EDGE : null}
        legend={legendByCode.get(code) ?? null}
        lowercase={legends === "mac" && !/^F\d+$/.test(code)}
        flashAt={flash ? flash.at : null}
        flashCorrect={flash?.correct ?? false}
        corner={renderKey && (code !== ISO_EXTRA_KEY.code || layout.chars[code]) ? renderKey(key) : null}
        name={
          interactive
            ? blank
              ? blankKeyName(placed.rowIndex, placed.position)
              : keyAccessibleName(layout, key, legends)
            : undefined
        }
        tabIndex={interactive ? (roving.active === code ? 0 : -1) : undefined}
        onPress={onKeyClick}
      />
    );
  });

  const frame = `@container w-full ${SIZE[size]} [print-color-adjust:exact] ${className}`;
  const picture = (
    <div className="relative w-full select-none font-mono" style={box}>
      {keys}
    </div>
  );

  if (!interactive) {
    return (
      <div role="img" aria-label={label ?? (blank ? "Blank keyboard" : `${layout.name} keyboard`)} className={frame}>
        {picture}
      </div>
    );
  }
  return (
    <div
      role="group"
      aria-label={label ?? (blank ? "Blank keyboard" : `${layout.name} keyboard`)}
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
