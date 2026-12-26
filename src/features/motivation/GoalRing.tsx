import type { ReactNode } from "react";

/** Switches a transition off for learners who asked for less motion, by system setting or in Typid's settings. */
export const CALM = "motion-reduce:transition-none [html[data-motion=reduce]_&]:transition-none";

/**
 * A ring that fills as a goal is reached, such as today's minutes of practice.
 * `value` is 0 to 1. `label` says the same thing in words ("Daily goal: 6 of
 * 10 minutes") for people who cannot see the ring.
 */
export function GoalRing({
  value,
  label,
  size = 20,
  stroke = 3,
  className = "",
  children,
}: {
  value: number;
  label: string;
  /** Outer width and height in pixels. */
  size?: number;
  /** Thickness of the ring in pixels. */
  stroke?: number;
  className?: string;
  /** Shown in the middle of a large ring, e.g. the minutes done. */
  children?: ReactNode;
}) {
  const share = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
  const radius = (size - stroke) / 2;
  const around = 2 * Math.PI * radius;
  return (
    <span
      role="img"
      aria-label={label}
      className={`relative inline-grid shrink-0 place-items-center ${className}`}
      style={{ width: size, height: size }}
    >
      <svg aria-hidden width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className="stroke-surface-2" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={around}
          strokeDashoffset={around * (1 - share)}
          className={`stroke-main transition-[stroke-dashoffset] duration-500 ${CALM} ${share === 0 ? "opacity-0" : ""}`}
        />
      </svg>
      {children != null && (
        <span aria-hidden className="absolute inset-0 grid place-items-center">
          {children}
        </span>
      )}
    </span>
  );
}
