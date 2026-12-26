"use client";

import { Check, TriangleAlert } from "lucide-react";
import { useId, useState } from "react";
import { themeById, type ThemeColors } from "@/content/themes";
import { isHexColor } from "@/lib/color";
import { useSettings } from "@/store/settings";
import { contrastChecks, editableColors, formatRatio } from "./contrast";

/** What each of a theme's twelve colours is for, in the order the editor shows them. */
const FIELDS: Record<keyof ThemeColors, string> = {
  bg: "Background",
  text: "Text",
  sub: "Quiet text",
  main: "Accent",
  onMain: "Text on the accent",
  caret: "Caret",
  surface: "Panels",
  surface2: "Panels, pointed at",
  line: "Lines",
  error: "Mistakes",
  errorExtra: "Extra letters",
  success: "Success",
};

/** Accepts "#a1b2c3" or "a1b2c3" and returns the lower-case hex colour, or null. */
function parseHex(text: string): string | null {
  const value = text.trim();
  const withHash = value.startsWith("#") ? value : `#${value}`;
  return isHexColor(withHash) ? withHash.toLowerCase() : null;
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange(value: string): void }) {
  // While the hex box is being typed in it shows what was typed, valid or not;
  // once it is left it shows the colour in force again.
  const [draft, setDraft] = useState<string | null>(null);
  const id = useId();
  const invalid = draft !== null && parseHex(draft) === null;
  return (
    <div className="flex items-center gap-3 rounded-theme bg-surface p-2.5">
      <input
        type="color"
        value={value}
        aria-label={`${label}: pick a colour`}
        onChange={(e) => onChange(e.target.value.toLowerCase())}
        className="h-9 w-10 shrink-0 cursor-pointer rounded border border-line bg-transparent p-0"
      />
      <div className="min-w-0 flex-1">
        <label htmlFor={id} className="block truncate text-sm text-text">
          {label}
        </label>
        <input
          id={id}
          type="text"
          value={draft ?? value}
          maxLength={7}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          aria-invalid={invalid}
          aria-describedby={invalid ? `${id}-error` : undefined}
          onChange={(e) => {
            setDraft(e.target.value);
            const hex = parseHex(e.target.value);
            if (hex) onChange(hex);
          }}
          onBlur={() => setDraft(null)}
          className={`w-full rounded bg-transparent font-mono text-sm ${invalid ? "text-error" : "text-sub"}`}
        />
        {invalid && (
          <span id={`${id}-error`} className="block text-xs text-error">
            Six letters or digits, like #f5b83d
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Twelve colour inputs that start from the theme in use. Changing any of them
 * saves the result as the learner's own theme and switches to it. A read-out
 * under the inputs says how readable the text is and warns when it is faint.
 */
export function ThemeEditor() {
  const theme = useSettings((s) => s.theme);
  const customTheme = useSettings((s) => s.customTheme);

  const base = themeById(theme === "custom" ? "ember" : theme).colors;
  const colors = theme === "custom" ? editableColors(customTheme, base) : base;
  const checks = contrastChecks(colors);
  const warnings = checks.filter((c) => !c.ok);

  const change = (key: keyof ThemeColors, value: string) => {
    useSettings.setState({ customTheme: { ...colors, [key]: value }, theme: "custom" });
  };

  return (
    <div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {(Object.keys(FIELDS) as (keyof ThemeColors)[]).map((key) => (
          <ColorField key={key} label={FIELDS[key]} value={colors[key]} onChange={(v) => change(key, v)} />
        ))}
      </div>

      <div className="mt-3 rounded-theme bg-surface p-4">
        <div className="text-sm text-text">How easy it is to read</div>
        <ul className="mt-2 space-y-1.5">
          {checks.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-4 text-sm">
              <span className="text-sub">
                {c.label} <span className="whitespace-nowrap">(aim for {c.min} or more)</span>
              </span>
              <span className={`flex shrink-0 items-center gap-1.5 font-mono tabular-nums ${c.ok ? "text-success" : "text-error"}`}>
                {c.ok ? <Check aria-hidden size={15} /> : <TriangleAlert aria-hidden size={15} />}
                {formatRatio(c.ratio)}
                <span className="sr-only">{c.ok ? ", easy to read" : ", too faint"}</span>
              </span>
            </li>
          ))}
        </ul>
        <div role="status" className={warnings.length > 0 ? "mt-3 space-y-1" : ""}>
          {warnings.map((c) => (
            <p key={c.id} className="text-sm text-error">
              {c.warning}
            </p>
          ))}
        </div>
      </div>

      <p className="mt-3 text-sm text-sub">
        The colours start from the theme you are using. To start from another one, choose it above first.
      </p>
    </div>
  );
}
