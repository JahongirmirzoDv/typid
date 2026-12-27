"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

/** A row of mutually exclusive choices, like a segmented control. */
export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
  size = "md",
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: ReactNode; title?: string }[];
  onChange(value: T): void;
  size?: "sm" | "md";
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-theme bg-surface p-1">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={on}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={`rounded-md transition-colors ${size === "sm" ? "px-2 py-0.5 text-xs" : "px-3 py-1 text-sm"} ${
              on ? "bg-surface-2 text-main" : "text-sub hover:text-text"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** An on/off switch with its label. */
export function Switch({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange(checked: boolean): void;
  label: string;
  hint?: string;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <label htmlFor={id} className="cursor-pointer">
        <span className="text-text">{label}</span>
        {hint && <span className="mt-0.5 block text-sm text-sub">{hint}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? "bg-main" : "bg-surface-2"}`}
      >
        <span
          aria-hidden
          className={`absolute top-0.5 h-5 w-5 rounded-full transition-all ${checked ? "left-[1.375rem] bg-on-main" : "left-0.5 bg-sub"}`}
        />
      </button>
    </div>
  );
}

/** A modal dialog built on the native <dialog>, which handles focus and Esc for us. */
export function Dialog({
  open,
  onClose,
  title,
  children,
  wide = false,
}: {
  open: boolean;
  onClose(): void;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  /** The last press began on the backdrop, not in the dialog. */
  const pressedBeside = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      // A press on the backdrop lands on the dialog element itself. So does a click that began on text in the
      // dialog and ended beside it, which is how people select text: that one must not close it.
      onPointerDown={(e) => {
        pressedBeside.current = e.target === ref.current;
      }}
      onClick={(e) => {
        if (e.target === ref.current && pressedBeside.current) onClose();
      }}
      className={`m-auto w-[calc(100%-2rem)] rounded-theme border border-line bg-bg p-0 text-text backdrop:bg-black/60 ${
        wide ? "max-w-3xl" : "max-w-lg"
      }`}
    >
      <div className="p-6">
        <h2 id={titleId} className="mb-4 text-lg font-semibold">
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  );
}
