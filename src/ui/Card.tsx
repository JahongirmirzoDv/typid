import type { ComponentProps } from "react";

/** A raised panel. */
export function Card({ className = "", ...rest }: ComponentProps<"div">) {
  return <div className={`rounded-theme bg-surface p-5 ${className}`} {...rest} />;
}

/** A page title with an optional line of explanation under it. */
export function PageHeader({ title, lead, children }: { title: string; lead?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-8 mt-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-text sm:text-3xl">{title}</h1>
        {lead && <p className="mt-2 max-w-2xl text-sub">{lead}</p>}
      </div>
      {children}
    </div>
  );
}

/** A keyboard key drawn inline in text. */
export function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[0.8em] text-text">{children}</kbd>;
}

/** One number with a label under it. */
export function Stat({
  label,
  value,
  hint,
  accent = false,
  size = "md",
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  accent?: boolean;
  size?: "md" | "lg";
}) {
  return (
    <div title={hint}>
      <div className="text-sm text-sub">{label}</div>
      <div
        className={`font-mono tabular-nums leading-tight ${size === "lg" ? "text-5xl sm:text-6xl" : "text-2xl"} ${
          accent ? "text-main" : "text-text"
        }`}
      >
        {value}
      </div>
    </div>
  );
}

/** A horizontal progress bar. `value` is 0 to 1. */
export function ProgressBar({ value, label, className = "" }: { value: number; label: string; className?: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className={`h-2 overflow-hidden rounded-full bg-surface-2 ${className}`}
    >
      <div className="h-full rounded-full bg-main transition-[width] duration-300" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** What to show where there is nothing to show yet. */
export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-theme border border-dashed border-line p-8 text-center">
      <p className="font-medium text-text">{title}</p>
      {children && <div className="mt-2 text-sm text-sub">{children}</div>}
    </div>
  );
}
