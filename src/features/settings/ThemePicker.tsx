"use client";

import { Check } from "lucide-react";
import { useEffect, useMemo, type KeyboardEvent } from "react";
import { THEMES, themeById, type ThemeColors } from "@/content/themes";
import { useSettings } from "@/store/settings";
import { editableColors } from "./contrast";
import { previewWith, restoreLook } from "./preview";

interface Card {
  id: string;
  name: string;
  colors: ThemeColors;
}

/**
 * The grid of theme cards. Each card is painted in its own theme's colours
 * (these come from the theme list, not from the page's theme). Pointing at a
 * card or moving to it with the keyboard tries the theme on the whole page;
 * clicking it, or pressing Enter or Space, keeps it.
 */
export function ThemePicker({ labelledBy }: { labelledBy: string }) {
  const theme = useSettings((s) => s.theme);
  const customTheme = useSettings((s) => s.customTheme);
  const set = useSettings((s) => s.set);

  const cards = useMemo<Card[]>(() => {
    const list: Card[] = THEMES.map((t) => ({ id: t.id, name: t.name, colors: t.colors }));
    if (customTheme) list.push({ id: "custom", name: "Custom", colors: editableColors(customTheme, themeById("ember").colors) });
    return list;
  }, [customTheme]);

  // Leaving the page in the middle of a preview must not leave the preview behind.
  useEffect(() => restoreLook, []);

  const known = cards.some((c) => c.id === theme);

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    let to: number;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") to = (i + 1) % cards.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") to = (i - 1 + cards.length) % cards.length;
    else if (e.key === "Home") to = 0;
    else if (e.key === "End") to = cards.length - 1;
    else return;
    e.preventDefault();
    e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[to]?.focus();
  };

  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {cards.map((card, i) => {
        const on = card.id === theme;
        const c = card.colors;
        return (
          <button
            key={card.id}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on || (!known && i === 0) ? 0 : -1}
            onClick={() => set("theme", card.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
            onMouseEnter={() => previewWith({ theme: card.id })}
            onMouseLeave={restoreLook}
            onFocus={() => previewWith({ theme: card.id })}
            onBlur={restoreLook}
            style={{ backgroundColor: c.bg, color: c.text, borderColor: on ? c.main : c.line }}
            className="rounded-theme border-2 p-3 text-left"
          >
            <span className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-medium">{card.name}</span>
              {on && <Check aria-hidden size={16} strokeWidth={2.5} style={{ color: c.main }} />}
            </span>
            <span aria-hidden className="mt-2 block truncate font-mono text-sm">
              <span>typ</span>
              <span style={{ color: c.main }}>|</span>
              <span style={{ color: c.sub }}>ing text</span>
            </span>
            <span aria-hidden className="mt-2 flex gap-1.5">
              {[c.main, c.text, c.sub, c.surface2].map((colour, n) => (
                <span key={n} className="h-2.5 w-6 rounded-full" style={{ backgroundColor: colour }} />
              ))}
            </span>
          </button>
        );
      })}
    </div>
  );
}
