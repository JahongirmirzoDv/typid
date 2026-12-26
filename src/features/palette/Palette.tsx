"use client";

import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Hand,
  Heart,
  Palette as PaletteIcon,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Timer,
  Type,
  type LucideIcon,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { previewWith, restoreLook } from "@/features/settings/preview";
import { NAV } from "@/features/shell/nav";
import { downloadBackup } from "@/store/backup";
import { getSettings, useSettings } from "@/store/settings";
import { Kbd, toast } from "@/ui";
import { RESTART_EVENT, buildCommands, initialIndex, type Command } from "./commands";
import { filterByQuery } from "./match";

const KIND_ICON: Record<Command["kind"], LucideIcon> = {
  page: FileText,
  theme: PaletteIcon,
  font: Type,
  setting: SlidersHorizontal,
  test: Timer,
  data: Download,
  restart: RotateCcw,
};

const PAGE_ICON: Record<string, LucideIcon> = {
  ...Object.fromEntries(NAV.map((n) => [n.href, n.icon])),
  "/guide/": BookOpen,
  "/chart/": Hand,
  "/credits/": Heart,
};

function iconFor(c: Command): LucideIcon {
  if (c.action.type === "go") return PAGE_ICON[c.action.href] ?? FileText;
  return KIND_ICON[c.kind];
}

interface Step {
  title: string;
  items: Command[];
}

/** How far Page Up and Page Down move the selection. */
const PAGE = 8;

/**
 * The search box and the list. Mounted only while the palette is open, so
 * every opening starts clean.
 */
function PaletteBody({ close }: { close(): void }) {
  const settings = useSettings();
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [step, setStep] = useState<Step | null>(null);
  const [index, setIndex] = useState(0);
  const listId = useId();

  const root = useMemo(() => buildCommands(settings, NAV), [settings]);
  const shown = useMemo(() => filterByQuery(step ? step.items : root, query), [step, root, query]);
  const at = shown.length === 0 ? -1 : Math.min(index, shown.length - 1);
  const active = at === -1 ? undefined : shown[at];
  const optionId = (i: number) => `${listId}-${i}`;

  // Moving the selection onto a theme or a font tries it on; moving off puts the saved look back.
  const previewTheme = active?.preview?.theme;
  const previewFont = active?.preview?.font;
  useEffect(() => {
    if (previewTheme !== undefined) previewWith({ theme: previewTheme });
    else if (previewFont !== undefined) previewWith({ font: previewFont });
    else restoreLook();
  }, [previewTheme, previewFont]);
  // Closing, by Esc or by choosing, ends any preview: what is saved is what shows.
  useEffect(() => restoreLook, []);

  useEffect(() => {
    if (at === -1) return;
    document.getElementById(`${listId}-${at}`)?.scrollIntoView?.({ block: "nearest" });
  }, [at, listId, shown]);

  const move = (by: number, wrap: boolean) => {
    if (shown.length === 0) return;
    const next = at + by;
    if (wrap) setIndex((next + shown.length) % shown.length);
    else setIndex(Math.max(0, Math.min(shown.length - 1, next)));
  };

  const back = () => {
    setStep(null);
    setQuery("");
    setIndex(0);
  };

  const run = (c: Command) => {
    const a = c.action;
    if (a.type === "step") {
      setStep({ title: c.title, items: a.items });
      setIndex(initialIndex(a.items, query));
      setQuery("");
      return;
    }
    // Close first: focus goes back to where it was before anything else reacts.
    close();
    switch (a.type) {
      case "go":
        router.push(a.href);
        break;
      case "set":
        useSettings.getState().set(a.key, a.value as never);
        if (c.kind === "setting") toast(`${c.group}: ${c.title}`);
        break;
      case "toggle": {
        const next = !getSettings()[a.key];
        useSettings.getState().set(a.key, next);
        toast(`${c.title}: ${next ? "on" : "off"}`);
        break;
      }
      case "test":
        useSettings.getState().setTest(a.patch);
        if (pathname !== "/") router.push("/");
        break;
      case "backup":
        downloadBackup(Date.now()).then(
          () => toast("Backup downloaded. Keep the file somewhere safe.", "success"),
          () => toast("The backup could not be made. Try again.", "error"),
        );
        break;
      case "restart":
        window.dispatchEvent(new CustomEvent(RESTART_EVENT));
        break;
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        move(1, true);
        break;
      case "ArrowUp":
        e.preventDefault();
        move(-1, true);
        break;
      case "PageDown":
        e.preventDefault();
        move(PAGE, false);
        break;
      case "PageUp":
        e.preventDefault();
        move(-PAGE, false);
        break;
      case "Enter":
        e.preventDefault();
        if (active && !e.repeat) run(active);
        break;
      case "Escape":
        e.preventDefault();
        // A held Esc opened the palette a moment ago; it should not close it again.
        if (!e.repeat) close();
        break;
      case "Backspace":
        if (query === "" && step) {
          e.preventDefault();
          back();
        }
        break;
      case "Tab":
        // The search box is the only stop in here; Tab stays put instead of leaving the page.
        e.preventDefault();
        break;
    }
  };

  const count = shown.length === 1 ? "1 command" : `${shown.length} commands`;

  return (
    <div
      className="flex max-h-[min(34rem,76vh)] flex-col"
      // A click anywhere in here must not take the keyboard out of the search box.
      onMouseDown={(e) => {
        if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
      }}
    >
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        {step ? (
          <button
            type="button"
            tabIndex={-1}
            onClick={back}
            aria-label={`Back to all commands from ${step.title}`}
            className="flex shrink-0 items-center gap-1 rounded-md bg-surface py-1 pl-1 pr-2 text-sm text-main hover:bg-surface-2"
          >
            <ChevronLeft aria-hidden size={15} />
            {step.title}
          </button>
        ) : (
          <Search aria-hidden size={17} className="shrink-0 text-sub" />
        )}
        <input
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={at === -1 ? undefined : optionId(at)}
          aria-label={step ? `Choose: ${step.title}` : "Search commands"}
          placeholder={step ? "Choose one" : "Type to search: a page, a theme, a setting"}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIndex(0);
          }}
          onKeyDown={onKeyDown}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className="min-w-0 flex-1 rounded-md bg-transparent px-2 py-1 text-text placeholder:text-sub"
        />
      </div>

      <ul id={listId} role="listbox" aria-label={step ? step.title : "Commands"} className="min-h-0 flex-1 overflow-y-auto p-2">
        {shown.map((c, i) => {
          const on = i === at;
          const Icon = iconFor(c);
          const badge = c.badge ?? (c.current ? "in use" : undefined);
          return (
            <li
              key={c.id}
              id={optionId(i)}
              role="option"
              aria-selected={on}
              onMouseMove={() => {
                if (!on) setIndex(i);
              }}
              onClick={() => run(c)}
              className={`flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 ${on ? "bg-surface-2" : ""}`}
            >
              {c.current ? (
                <Check aria-hidden size={16} className="shrink-0 text-main" />
              ) : (
                <Icon aria-hidden size={16} className={`shrink-0 ${on ? "text-main" : "text-sub"}`} />
              )}
              <span className="min-w-0 flex-1 truncate">
                <span className="text-text">{c.title}</span>
                {c.hint && <span className="ml-3 text-sm text-sub">{c.hint}</span>}
              </span>
              {badge && <span className="shrink-0 font-mono text-xs text-main">{badge}</span>}
              {!step && <span className="hidden shrink-0 text-xs text-sub sm:inline">{c.group}</span>}
              {c.action.type === "step" && <ChevronRight aria-hidden size={15} className="shrink-0 text-sub" />}
            </li>
          );
        })}
        {shown.length === 0 && (
          <li role="presentation" className="px-3 py-6 text-center text-sm text-sub">
            Nothing matches “{query.trim()}”. Try a shorter word.
          </li>
        )}
      </ul>

      <p role="status" className="sr-only">
        {shown.length === 0 ? "No commands match" : count}
      </p>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-4 py-2 text-xs text-sub">
        <span>
          <Kbd>↑</Kbd> <Kbd>↓</Kbd> move
        </span>
        <span>
          <Kbd>enter</Kbd> choose
        </span>
        {step && (
          <span>
            <Kbd>backspace</Kbd> back
          </span>
        )}
        <span>
          <Kbd>esc</Kbd> close
        </span>
      </div>
    </div>
  );
}

/**
 * The command palette: one search box that reaches every page, theme, font
 * and setting. `open` is owned by whoever mounts it (see PaletteMount).
 */
export function Palette({ open, onClose }: { open: boolean; onClose(): void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      // A modal dialog keeps the rest of the page out of reach and hands focus back when it closes.
      if (typeof el.showModal === "function") el.showModal();
      else el.setAttribute("open", "");
      el.querySelector<HTMLInputElement>("input")?.focus();
    }
    if (!open && el.open) {
      if (typeof el.close === "function") el.close();
      else el.removeAttribute("open");
    }
  }, [open]);

  const close = () => {
    const el = ref.current;
    // Closing the dialog itself hands focus back to where it was.
    if (el?.open && typeof el.close === "function") el.close();
    // The dialog's own "close" event arrives a moment later; say so now, so
    // whatever the chosen command does next already sees the palette as closed.
    onClose();
  };

  return (
    <dialog
      ref={ref}
      aria-label="Command palette"
      onClose={onClose}
      onClick={(e) => {
        // A click on the backdrop lands on the dialog element itself.
        if (e.target === ref.current) close();
      }}
      className="no-print mx-auto mb-auto mt-[10vh] w-[calc(100%-2rem)] max-w-2xl overflow-hidden rounded-theme border border-line bg-bg p-0 text-text backdrop:bg-black/60"
    >
      {open && <PaletteBody close={close} />}
    </dialog>
  );
}
