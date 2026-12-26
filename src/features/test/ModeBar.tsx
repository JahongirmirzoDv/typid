"use client";

import { AtSign, CaseSensitive, Clock, Hash, Mountain, PencilLine, Quote, SlidersHorizontal, Wrench, type LucideIcon } from "lucide-react";
import { useState, type KeyboardEvent, type ReactNode } from "react";
import { TIER_LABELS } from "@/content/words";
import type { TestConfig, TestMode } from "@/store/settings";
import { Button, Dialog, Segmented, Switch } from "@/ui";
import { MODES, QUOTE_LENGTHS, TIERS, TIER_SHORT, TIME_OPTIONS, WORD_OPTIONS, testTypeLabel, usesWordList } from "./config";

const MODE_ICON: Record<TestMode, LucideIcon> = {
  time: Clock,
  words: CaseSensitive,
  quote: Quote,
  zen: Mountain,
  custom: Wrench,
};

const MODE_HINT: Record<TestMode, string> = {
  time: "Type for a set time",
  words: "Type a set number of words",
  quote: "Type a passage from a book",
  zen: "Type anything, with nothing to copy",
  custom: "Type your own text",
};

const ITEM = "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm transition-colors";
const ON = "bg-surface-2 text-main";
const OFF = "text-sub hover:text-text";

interface Option<T> {
  value: T;
  label: ReactNode;
  /** The spoken name, when the label alone ("1k") would not say enough. */
  name?: string;
  /** A hint shown on hover. */
  title?: string;
}

/**
 * One group of either-or choices on the bar. It is a single stop in the tab
 * order: the arrow keys move between the choices and Enter or Space picks one.
 * (Picking starts a new test and puts the keyboard back in the text, so the
 * arrows alone must not pick.)
 */
function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
  small = false,
}: {
  label: string;
  value: T;
  options: readonly Option<T>[];
  onChange(value: T): void;
  small?: boolean;
}) {
  const known = options.some((o) => o.value === value);

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    let to: number;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") to = (i + 1) % options.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") to = (i - 1 + options.length) % options.length;
    else if (e.key === "Home") to = 0;
    else if (e.key === "End") to = options.length - 1;
    else return;
    e.preventDefault();
    e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[to]?.focus();
  };

  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap items-center gap-0.5">
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on || (!known && i === 0) ? 0 : -1}
            aria-label={o.name}
            title={o.title}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={`${ITEM} ${small ? "px-2 py-0.5 text-xs" : ""} ${on ? ON : OFF}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function Toggle({ on, onChange, icon: Icon, children }: { on: boolean; onChange(on: boolean): void; icon: LucideIcon; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={() => onChange(!on)} className={`${ITEM} ${on ? ON : OFF}`}>
      <Icon aria-hidden size={15} />
      {children}
    </button>
  );
}

function Divider() {
  return <span aria-hidden className="mx-1.5 h-5 w-px shrink-0 bg-line" />;
}

const numbered = (values: readonly number[]): Option<number>[] => values.map((value) => ({ value, label: value }));

export interface ModeBarProps {
  config: TestConfig;
  onChange(patch: Partial<TestConfig>): void;
  /** Open the dialog for choosing the custom text. */
  onCustom(): void;
  /** Called when the phone-sized settings dialog closes, so the text can take the keyboard back. */
  onSettled?(): void;
}

/**
 * The controls above the text: punctuation and numbers, the mode, the options
 * of that mode, and under them the word list. On a narrow screen they fold
 * into one "Test settings" button that opens the same controls in a dialog.
 */
export function ModeBar({ config, onChange, onCustom, onSettled }: ModeBarProps) {
  const [open, setOpen] = useState(false);
  const { mode } = config;
  const wordModes = usesWordList(mode);

  const pickMode = (next: TestMode) => {
    onChange({ mode: next });
    if (next === "custom") onCustom();
  };

  const modeOptions: Option<TestMode>[] = MODES.map((m) => {
    const Icon = MODE_ICON[m];
    return {
      value: m,
      name: m,
      title: MODE_HINT[m],
      label: (
        <>
          <Icon aria-hidden size={15} />
          {m}
        </>
      ),
    };
  });
  const tierOptions = TIERS.map((t) => ({ value: t, label: TIER_SHORT[t], name: `${TIER_LABELS[t]} words`, title: `${TIER_LABELS[t]} words` }));
  const lengthOptions = QUOTE_LENGTHS.map((l) => ({ value: l, label: l }));

  const close = () => {
    setOpen(false);
    onSettled?.();
  };

  return (
    <div className="fade-while-typing">
      {/* Wide screens: everything on one rounded bar. */}
      <div className="hidden flex-col items-center gap-2 sm:flex">
        <div role="group" aria-label="Test settings" className="flex max-w-full flex-wrap items-center justify-center rounded-theme bg-surface px-2 py-1.5">
          {wordModes && (
            <>
              <div className="flex items-center gap-0.5">
                <Toggle on={config.punctuation} onChange={(punctuation) => onChange({ punctuation })} icon={AtSign}>
                  punctuation
                </Toggle>
                <Toggle on={config.numbers} onChange={(numbers) => onChange({ numbers })} icon={Hash}>
                  numbers
                </Toggle>
              </div>
              <Divider />
            </>
          )}
          <Choice label="Mode" value={mode} options={modeOptions} onChange={pickMode} />
          {mode !== "zen" && <Divider />}
          {mode === "time" && <Choice label="Seconds" value={config.seconds} options={numbered(TIME_OPTIONS)} onChange={(seconds) => onChange({ seconds })} />}
          {mode === "words" && <Choice label="Words" value={config.words} options={numbered(WORD_OPTIONS)} onChange={(words) => onChange({ words })} />}
          {mode === "quote" && (
            <Choice label="Quote length" value={config.quoteLength} options={lengthOptions} onChange={(quoteLength) => onChange({ quoteLength })} />
          )}
          {mode === "custom" && (
            <button type="button" onClick={onCustom} className={`${ITEM} ${OFF}`}>
              <PencilLine aria-hidden size={15} />
              change text
            </button>
          )}
        </div>

        {/* The word list, for the modes that draw random words. The line keeps its height either way. */}
        <div className={`flex h-6 items-center gap-2 text-xs text-sub ${wordModes ? "" : "invisible"}`} aria-hidden={!wordModes}>
          {wordModes && (
            <>
              <span>most common words</span>
              <Choice small label="Word list" value={config.tier} options={tierOptions} onChange={(tier) => onChange({ tier })} />
            </>
          )}
        </div>
      </div>

      {/* Narrow screens: one button, and the same controls in a dialog. */}
      <div className="flex justify-center sm:hidden">
        <Button size="sm" onClick={() => setOpen(true)} aria-haspopup="dialog">
          <SlidersHorizontal aria-hidden size={15} />
          Test settings
          <span className="font-normal text-sub">{testTypeLabel(config, "normal")}</span>
        </Button>
      </div>

      <Dialog open={open} onClose={close} title="Test settings">
        {open && (
          <div className="flex flex-col gap-5">
            <div>
              <p className="mb-2 text-sm text-sub">Mode</p>
              <Segmented label="Mode" value={mode} options={MODES.map((m) => ({ value: m, label: m, title: MODE_HINT[m] }))} onChange={(m) => onChange({ mode: m })} />
            </div>

            {mode === "time" && (
              <div>
                <p className="mb-2 text-sm text-sub">Seconds</p>
                <Segmented label="Seconds" value={config.seconds} options={numbered(TIME_OPTIONS)} onChange={(seconds) => onChange({ seconds })} />
              </div>
            )}
            {mode === "words" && (
              <div>
                <p className="mb-2 text-sm text-sub">Words</p>
                <Segmented label="Words" value={config.words} options={numbered(WORD_OPTIONS)} onChange={(words) => onChange({ words })} />
              </div>
            )}
            {mode === "quote" && (
              <div>
                <p className="mb-2 text-sm text-sub">Quote length</p>
                <Segmented label="Quote length" value={config.quoteLength} options={lengthOptions} onChange={(quoteLength) => onChange({ quoteLength })} />
              </div>
            )}
            {mode === "zen" && <p className="text-sm text-sub">Zen has nothing to copy. Type anything you like, for as long as you like.</p>}
            {mode === "custom" && (
              <div>
                <Button
                  onClick={() => {
                    setOpen(false);
                    onCustom();
                  }}
                >
                  <PencilLine aria-hidden size={16} />
                  Choose your text
                </Button>
              </div>
            )}

            {wordModes && (
              <>
                <div>
                  <p className="mb-2 text-sm text-sub">Most common words</p>
                  <Segmented label="Word list" value={config.tier} options={tierOptions} onChange={(tier) => onChange({ tier })} />
                </div>
                <Switch checked={config.punctuation} onChange={(punctuation) => onChange({ punctuation })} label="Punctuation" hint="Capitals, commas and full stops." />
                <Switch checked={config.numbers} onChange={(numbers) => onChange({ numbers })} label="Numbers" hint="About one word in ten is a number." />
              </>
            )}

            <div className="flex justify-end">
              <Button variant="primary" onClick={close}>
                Done
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
