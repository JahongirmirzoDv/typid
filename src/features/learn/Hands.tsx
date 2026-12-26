"use client";

import { Check, X } from "lucide-react";
import type { CSSProperties } from "react";
import { FINGER_TOKEN, fingerLabel } from "@/content/keyboard";
import { FINGERS, type Finger, type FingerName, type Hand } from "@/content/types";
import type { HandsProps } from "./visual.types";

/* ------------------------------------------------------------------ */
/* The drawing: an original, simple pair of hands seen from above      */
/* ------------------------------------------------------------------ */

/**
 * A finger: a capsule from its tip (`y`) down to its base (`y + h`), turned by
 * `turn` degrees about the middle of its base. The base is hidden under the palm.
 */
interface FingerShape {
  x: number;
  y: number;
  w: number;
  h: number;
  turn: number;
}

const HAND_W = 240;
const VIEW_H = 224;
/** Space between the two thumbs. */
const BETWEEN = 16;
const VIEW_W = HAND_W * 2 + BETWEEN;

/** The left hand, palm down: pinky on the left, thumb on the right. The right hand is its mirror image. */
const LEFT_FINGERS: Readonly<Record<FingerName, FingerShape>> = {
  pinky: { x: 16, y: 74, w: 32, h: 86, turn: -7 },
  ring: { x: 55, y: 36, w: 34, h: 124, turn: -3 },
  middle: { x: 96, y: 18, w: 35, h: 142, turn: 0 },
  index: { x: 138, y: 40, w: 34, h: 120, turn: 4 },
  thumb: { x: 132, y: 92, w: 36, h: 112, turn: 44 },
};

/**
 * The back of the left hand: a gentle arc along the knuckles, a straight edge
 * where the thumb leaves it, and a rounded heel. It is drawn over the fingers
 * and hides their bases.
 */
const LEFT_PALM =
  "M12 160C12 140 22 131 44 129Q100 121 150 129C172 131 180 140 180 160L180 196Q180 222 150 222L52 222Q14 222 12 190Z";

/** Where each finger's name is written on the left palm: under the finger, the thumb's beside its base. */
const LEFT_LABEL: Readonly<Record<FingerName, readonly [x: number, y: number]>> = {
  pinky: [34, 153],
  ring: [73, 153],
  middle: [113.5, 153],
  index: [154, 153],
  thumb: [146, 201],
};

function partsOf(finger: Finger): [Hand, FingerName] {
  return finger.split("-") as [Hand, FingerName];
}

function mirror(x: number, w = 0): number {
  return VIEW_W - x - w;
}

function shapeOf(finger: Finger): FingerShape {
  const [hand, name] = partsOf(finger);
  const left = LEFT_FINGERS[name];
  return hand === "left" ? left : { ...left, x: mirror(left.x, left.w), turn: -left.turn };
}

function labelPoint(finger: Finger): readonly [number, number] {
  const [hand, name] = partsOf(finger);
  const [x, y] = LEFT_LABEL[name];
  return hand === "left" ? [x, y] : [mirror(x), y];
}

/** The middle of the fingertip, rounded so the server and the browser print the same number. */
function tipOf(shape: FingerShape): readonly [number, number] {
  const reach = shape.h - shape.w / 2;
  const angle = (shape.turn * Math.PI) / 180;
  const x = shape.x + shape.w / 2 + reach * Math.sin(angle);
  const y = shape.y + shape.h - reach * Math.cos(angle);
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
}

/* ------------------------------------------------------------------ */
/* Colours                                                              */
/* ------------------------------------------------------------------ */

/** Fills per finger token (`FINGER_TOKEN`): the finger in use, every finger at rest, and the others faded. */
const FINGER_FILL: Readonly<Record<string, { strong: string; rest: string; faded: string }>> = {
  "finger-1": { strong: "fill-finger-1", rest: "fill-finger-1/60", faded: "fill-finger-1/25" },
  "finger-2": { strong: "fill-finger-2", rest: "fill-finger-2/60", faded: "fill-finger-2/25" },
  "finger-3": { strong: "fill-finger-3", rest: "fill-finger-3/60", faded: "fill-finger-3/25" },
  "finger-4": { strong: "fill-finger-4", rest: "fill-finger-4/60", faded: "fill-finger-4/25" },
  "finger-thumb": { strong: "fill-finger-thumb", rest: "fill-finger-thumb/60", faded: "fill-finger-thumb/25" },
};

const SIZE: Readonly<Record<NonNullable<HandsProps["size"]>, string>> = {
  sm: "max-w-[18rem]",
  md: "max-w-[28rem]",
  lg: "max-w-[40rem]",
};

function pct(fraction: number): string {
  return `${Number((fraction * 100).toFixed(4))}%`;
}

function describe(active: readonly Finger[], feedback: HandsProps["feedback"]): string {
  const sentences = ["Two hands seen from above"];
  if (active.length > 0) sentences.push(`Highlighted: ${active.map(fingerLabel).join(", ")}`);
  if (feedback) sentences.push(`Marked ${feedback.correct ? "right" : "wrong"}: ${fingerLabel(feedback.finger)}`);
  return `${sentences.join(". ")}.`;
}

/**
 * Two hands seen from above, fingers in keyboard order: left pinky to left
 * thumb, then right thumb to right pinky. Each finger has its own colour, the
 * same one its keys get on the keyboard picture.
 *
 * `active` fingers are filled strongly and the rest fade. `feedback` turns one
 * finger green with a tick or red with a cross. With `onFingerClick` every
 * finger is a button named like "left index finger".
 */
export function Hands({ active, onFingerClick, feedback, labels = false, size = "md", className = "" }: HandsProps) {
  const highlighted = active ?? [];
  const interactive = typeof onFingerClick === "function";

  const fingers = FINGERS.map((finger) => {
    const shape = shapeOf(finger);
    const fills = FINGER_FILL[FINGER_TOKEN[finger]];
    const marked = feedback && feedback.finger === finger ? feedback : null;
    const fill = marked
      ? marked.correct
        ? "fill-success"
        : "fill-error"
      : highlighted.length === 0
        ? fills.rest
        : highlighted.includes(finger)
          ? fills.strong
          : fills.faded;
    return (
      <rect
        key={finger}
        data-finger={finger}
        x={shape.x}
        y={shape.y}
        width={shape.w}
        height={shape.h}
        rx={shape.w / 2}
        transform={`rotate(${shape.turn} ${shape.x + shape.w / 2} ${shape.y + shape.h})`}
        className={fill}
      />
    );
  });

  const palms = (["left", "right"] as const).map((hand) => (
    <path
      key={hand}
      d={LEFT_PALM}
      transform={hand === "left" ? undefined : `translate(${VIEW_W} 0) scale(-1 1)`}
      className="fill-surface-2"
    />
  ));

  // The tick or cross sits on the fingertip, so right and wrong differ in more than colour.
  let mark = null;
  if (feedback) {
    const [x, y] = tipOf(shapeOf(feedback.finger));
    const Icon = feedback.correct ? Check : X;
    mark = <Icon aria-hidden x={x - 10} y={y - 10} size={20} strokeWidth={3.5} className="text-bg" />;
  }

  const names = labels
    ? FINGERS.map((finger) => {
        const [x, y] = labelPoint(finger);
        return (
          <text key={finger} x={x} y={y} textAnchor="middle" fontSize={10.5} className="fill-text font-sans">
            {partsOf(finger)[1]}
          </text>
        );
      })
    : null;

  const drawing = (
    <svg
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      className="block h-auto w-full select-none"
      {...(interactive ? { "aria-hidden": true } : { role: "img", "aria-label": describe(highlighted, feedback) })}
    >
      {fingers}
      {palms}
      {names}
      {mark}
    </svg>
  );

  const frame = `w-full ${SIZE[size]} [print-color-adjust:exact] ${className}`;
  if (!interactive) return <div className={frame}>{drawing}</div>;

  return (
    <div role="group" aria-label="Hands" className={frame}>
      <div className="relative">
        {drawing}
        {FINGERS.map((finger) => {
          const shape = shapeOf(finger);
          // The same capsule as the drawing, laid over it, so the button is the finger.
          const place: CSSProperties = {
            left: pct(shape.x / VIEW_W),
            top: pct(shape.y / VIEW_H),
            width: pct(shape.w / VIEW_W),
            height: pct(shape.h / VIEW_H),
            transform: `rotate(${shape.turn}deg)`,
            transformOrigin: "50% 100%",
          };
          return (
            <button
              key={finger}
              type="button"
              aria-label={fingerLabel(finger)}
              onClick={() => onFingerClick(finger)}
              style={place}
              className="absolute cursor-pointer rounded-full! hover:outline-2 hover:outline-offset-2 hover:outline-sub/70"
            />
          );
        })}
      </div>
    </div>
  );
}
