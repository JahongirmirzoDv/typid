"use client";

import { createContext, useContext, useId, type ReactNode } from "react";
import type { LayoutId } from "@/content/types";
import { changeLayout } from "@/features/learn/changeLayout";
import { useSettings } from "@/store/settings";
import { Segmented, Switch } from "@/ui";
import { SECTIONS, rowById, rowsIn, type ChoiceKey, type ChoiceOption, type RangeKey, type SectionId, type ToggleKey } from "./schema";

/** The ids of the rows the search lets through; null while nothing is being searched for. */
const VisibleRows = createContext<ReadonlySet<string> | null>(null);

/** Hides every row and section under it that the search did not find. */
export function RowFilter({ visible, children }: { visible: ReadonlySet<string> | null; children: ReactNode }) {
  return <VisibleRows.Provider value={visible}>{children}</VisibleRows.Provider>;
}

function useShown(id: string): boolean {
  const visible = useContext(VisibleRows);
  return visible === null || visible.has(id);
}

/** The anchor a section can be jumped to by. */
export function sectionAnchor(id: SectionId): string {
  return `settings-${id}`;
}

/** One titled group of rows. It disappears when the search hides all of its rows. */
export function Section({ id, children }: { id: SectionId; children: ReactNode }) {
  const visible = useContext(VisibleRows);
  if (visible !== null && !rowsIn(id).some((r) => visible.has(r.id))) return null;
  const title = SECTIONS.find((s) => s.id === id)?.title ?? "";
  const anchor = sectionAnchor(id);
  return (
    <section id={anchor} aria-labelledby={`${anchor}-title`} className="scroll-mt-6">
      <h2 id={`${anchor}-title`} className="text-sm font-medium uppercase tracking-widest text-main">
        {title}
      </h2>
      <div className="mt-1 divide-y divide-line">{children}</div>
    </section>
  );
}

export function rowLabelId(id: string): string {
  return `setting-${id}-label`;
}

/**
 * One setting: its name and one line of explanation, with its control beside
 * it, or under it when the control is wide (`stacked`). `below` adds something
 * under the whole row, such as a live sample.
 */
export function Row({
  id,
  stacked = false,
  below,
  children,
}: {
  id: string;
  stacked?: boolean;
  below?: ReactNode;
  children: ReactNode;
}) {
  const shown = useShown(id);
  if (!shown) return null;
  const row = rowById(id);
  return (
    <div className="py-5">
      <div className={stacked ? "" : "flex flex-wrap items-center justify-between gap-x-8 gap-y-3"}>
        <div className="min-w-0 max-w-xl">
          <div id={rowLabelId(id)} className="text-text">
            {row.label}
          </div>
          <p className="mt-0.5 text-sm text-sub">{row.hint}</p>
        </div>
        <div className={stacked ? "mt-4" : "min-w-0"}>{children}</div>
      </div>
      {below && <div className="mt-4">{below}</div>}
    </div>
  );
}

/** An on/off setting. `below` adds something under the switch, such as a preview button. */
export function ToggleRow({ id, below }: { id: ToggleKey; below?: ReactNode }) {
  const shown = useShown(id);
  const checked = useSettings((s) => s[id]);
  const set = useSettings((s) => s.set);
  if (!shown) return null;
  const row = rowById(id);
  return (
    <div className="py-5">
      <Switch checked={checked} onChange={(next) => set(id, next)} label={row.label} hint={row.hint} />
      {below && <div className="mt-3">{below}</div>}
    </div>
  );
}

/** A list of radio buttons drawn as cards, each with a name and one line saying what it does. */
export function OptionCards<V extends string>({
  labelledBy,
  value,
  options,
  onChange,
}: {
  labelledBy: string;
  value: V;
  options: readonly ChoiceOption<V>[];
  onChange(value: V): void;
}) {
  const name = useId();
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="grid gap-2 sm:grid-cols-3">
      {options.map((o) => (
        <label
          key={o.value}
          className="group flex cursor-pointer gap-3 rounded-theme bg-surface p-3 transition-colors hover:bg-surface-2 has-[:checked]:bg-surface-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-main"
        >
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={o.value === value}
            onChange={() => onChange(o.value)}
            className="sr-only"
          />
          <span
            aria-hidden
            className="mt-1 grid h-4 w-4 shrink-0 place-items-center rounded-full border border-sub group-has-[:checked]:border-main"
          >
            <span className="h-2 w-2 rounded-full bg-main opacity-0 group-has-[:checked]:opacity-100" />
          </span>
          <span className="min-w-0">
            <span className="block text-text">{o.label}</span>
            {o.hint && <span className="mt-0.5 block text-sm text-sub">{o.hint}</span>}
          </span>
        </label>
      ))}
    </div>
  );
}

/**
 * An either-or setting. When every choice comes with a line of explanation
 * the choices are drawn as cards under the row; otherwise as a compact bar.
 */
export function ChoiceRow({ id }: { id: ChoiceKey }) {
  const shown = useShown(id);
  const value = useSettings((s) => s[id]) as string;
  const set = useSettings((s) => s.set);
  if (!shown) return null;
  const row = rowById(id);
  if (row.kind !== "choice") return null;
  const change = (next: string) => (id === "layout" ? void changeLayout(next as LayoutId, Date.now()) : set(id, next as never));
  const explained = row.options.every((o) => o.hint);
  if (explained) {
    return (
      <Row id={id} stacked>
        <OptionCards labelledBy={rowLabelId(id)} value={value} options={row.options} onChange={change} />
      </Row>
    );
  }
  return (
    <Row id={id}>
      <Segmented
        label={row.label}
        value={value}
        options={row.options.map((o) => ({ value: o.value, label: o.label, title: o.hint }))}
        onChange={change}
      />
    </Row>
  );
}

const SLIDER_KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"];

/** A number on a slider, with its value written beside it. */
export function RangeRow({
  id,
  format,
  below,
  onRelease,
}: {
  id: RangeKey;
  /** The value in words: "1.75 rem", "50%", "30 wpm". */
  format(value: number): string;
  below?: ReactNode;
  /** Called when the slider is let go, by mouse, touch or keyboard. */
  onRelease?(): void;
}) {
  const shown = useShown(id);
  const value = useSettings((s) => s[id]);
  const set = useSettings((s) => s.set);
  if (!shown) return null;
  const row = rowById(id);
  if (row.kind !== "range") return null;
  return (
    <Row id={id} below={below}>
      <div className="flex items-center gap-4">
        <input
          type="range"
          min={row.min}
          max={row.max}
          step={row.step}
          value={value}
          aria-labelledby={rowLabelId(id)}
          aria-valuetext={format(value)}
          onChange={(e) => set(id, Math.round(Number(e.target.value) * 100) / 100)}
          onPointerUp={onRelease}
          onKeyUp={(e) => {
            // Only the keys that move a slider; Tab arriving here is not a change.
            if (SLIDER_KEYS.includes(e.key)) onRelease?.();
          }}
          className="h-6 w-44 cursor-pointer accent-main sm:w-60"
        />
        <output className="w-20 text-right font-mono text-sm tabular-nums text-text">{format(value)}</output>
      </div>
    </Row>
  );
}
