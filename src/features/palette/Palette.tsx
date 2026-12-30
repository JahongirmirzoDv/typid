"use client";

import {
  BookOpen,
  Brain,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Dumbbell,
  FileText,
  Gamepad2,
  GraduationCap,
  Hand,
  Heart,
  HeartHandshake,
  Palette as PaletteIcon,
  RotateCcw,
  Search,
  SlidersHorizontal,
  SquareTerminal,
  Timer,
  Type,
  type LucideIcon,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { LayoutId } from "@/content/types";
import { changeLayout } from "@/features/learn/changeLayout";
import { previewWith, restoreLook } from "@/features/settings/preview";
import { NAV } from "@/features/shell/nav";
import { downloadBackup } from "@/store/backup";
import { getSettings, useSettings } from "@/store/settings";
import { Kbd, toast } from "@/ui";
import { buildCommands, initialIndex, type Command } from "./commands";
import { filterByQuery } from "./match";
import { RESTART_EVENT } from "./restart";
import { usePlaces } from "./usePlaces";

const KIND_ICON: Record<Command["kind"], LucideIcon> = {
  page: FileText,
  theme: PaletteIcon,
  font: Type,
  setting: SlidersHorizontal,
  test: Timer,
  data: Download,
  restart: RotateCcw,
  lesson: GraduationCap,
  practice: Dumbbell,
  recall: Brain,
  game: Gamepad2,
  guide: BookOpen,
  vim: SquareTerminal,
};

const PAGE_ICON: Record<string, LucideIcon> = {
  ...Object.fromEntries(NAV.map((n) => [n.href, n.icon])),
  "/guide/": BookOpen,
  "/chart/": Hand,
  "/support/": HeartHandshake,
  "/credits/": Heart,
};

function iconFor(c: Command): LucideIcon {
  return (c.kind === "page" && c.action.type === "go" && PAGE_ICON[c.action.href]) || KIND_ICON[c.kind];
}

interface Step {
  title: string;
  items: Command[];
}

/** How far Page Up and Page Down move the selection. */
const PAGE = 8;

const samePage = (a: string, b: string) => a.replace(/\/$/, "") === b.replace(/\/$/, "");

/** What had the keyboard before the palette opened. */
interface Held {
  el: HTMLElement;
  /** In a text field: where its text cursor (or selection) was. Null for anything else. */
  caret: { start: number; end: number; direction: "forward" | "backward" | "none" } | null;
}

function holdFocus(): Held | null {
  const el = document.activeElement;
  if (!(el instanceof HTMLElement) || el === document.body) return null;
  let caret: Held["caret"] = null;
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
    try {
      // Both are null for a checkbox or a slider: those have no text cursor.
      const { selectionStart: start, selectionEnd: end } = el;
      if (start !== null && end !== null) caret = { start, end, direction: el.selectionDirection ?? "none" };
    } catch {
      // A field that will not say where its cursor is gets focus back and nothing more.
    }
  }
  return { el, caret };
}

/**
 * Gives the keyboard back to what had it. A browser does most of this by
 * itself when a modal dialog closes, but Chromium hands focus back without the
 * text cursor: the cursor stays behind in the closed dialog, so the typing
 * field has focus and keys type nothing. Setting the selection puts the cursor
 * back in the field.
 */
function giveFocusBack(held: Held | null): void {
  if (!held || !held.el.isConnected) return;
  const { el, caret } = held;
  if (document.activeElement !== el) el.focus({ preventScroll: true });
  if (!caret || document.activeElement !== el) return;
  try {
    (el as HTMLTextAreaElement | HTMLInputElement).setSelectionRange(caret.start, caret.end, caret.direction);
  } catch {
    // The field changed kind while the palette was open; it has focus, which is all it can take.
  }
}

/**
 * The search box and the list. Mounted only while the palette is open, so
 * every opening starts clean. It opens `dialog` when it arrives and closes it
 * when it leaves: the dialog is open for exactly as long as this is on the page.
 */
function PaletteBody({ dialog, onClose }: { dialog: HTMLDialogElement; onClose(): void }) {
  const settings = useSettings();
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [step, setStep] = useState<Step | null>(null);
  /** The command the selection was moved to. Null while it stands on the first. Kept by id: the list may still grow. */
  const [chosen, setChosen] = useState<string | null>(null);
  const listId = useId();
  const search = useRef<HTMLInputElement>(null);
  const held = useRef<Held | null>(null);

  /** Closes the dialog and gives the keyboard back. Doing it twice is the same as doing it once. */
  const shut = useCallback(() => {
    if (dialog.open) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
    }
    giveFocusBack(held.current);
    held.current = null;
  }, [dialog]);

  // A layout effect, so that leaving closes the dialog while the search box is still on the page and
  // still has focus, whichever way the palette is closed: Esc, a choice, a click outside, or whoever
  // opened it saying so. Closed after the box has gone, the dialog has nothing to hand focus back from.
  useLayoutEffect(() => {
    if (!dialog.open) {
      held.current = holdFocus();
      // A modal dialog keeps the rest of the page out of reach while it is open.
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    }
    search.current?.focus();
    return shut;
  }, [dialog, shut]);

  const close = () => {
    shut();
    // The dialog's own "close" event arrives a moment later; say so now, so
    // whatever the chosen command does next already sees the palette as closed.
    onClose();
  };

  const places = usePlaces();
  const root = useMemo(() => [...buildCommands(settings, NAV), ...places.list], [settings, places.list]);
  const shown = useMemo(() => filterByQuery(step ? step.items : root, query), [step, root, query]);
  const at = shown.length === 0 ? -1 : Math.max(0, shown.findIndex((c) => c.id === chosen));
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
    setChosen(shown[wrap ? (next + shown.length) % shown.length : Math.max(0, Math.min(shown.length - 1, next))].id);
  };

  const back = () => {
    setStep(null);
    setQuery("");
    setChosen(null);
  };

  const run = (c: Command) => {
    const a = c.action;
    if (a.type === "step") {
      setStep({ title: c.title, items: a.items });
      setChosen(a.items[initialIndex(a.items, query)]?.id ?? null);
      setQuery("");
      return;
    }
    // Close first: focus goes back to where it was before anything else reacts.
    close();
    switch (a.type) {
      case "go": {
        const [path, hash] = a.href.split("#");
        // On the page itself the browser goes to the place, and tells the page so. The router would only change the address.
        if (hash && samePage(path, pathname)) window.location.hash = hash;
        else router.push(a.href);
        break;
      }
      case "set":
        if (a.key === "layout") void changeLayout(a.value as LayoutId, Date.now());
        else useSettings.getState().set(a.key, a.value as never);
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

  const count = shown.length === 1 ? "1 result" : `${shown.length} results`;
  let nothing = `Nothing matches “${query.trim()}”. Try a shorter word.`;
  if (!step && places.state === "loading") nothing = "Looking…";
  if (!step && places.state === "missing") nothing = "Nothing found. Lessons and other single pages could not be loaded just now.";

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
          ref={search}
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={at === -1 ? undefined : optionId(at)}
          aria-label={step ? `Choose: ${step.title}` : "Search commands"}
          placeholder={step ? "Choose one" : "Type to search: a lesson, a page, a setting"}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setChosen(null);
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
                if (!on) setChosen(c.id);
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
                {/* The space is for screen readers, which would run the two together. */}
                <span className="text-text">{c.title}</span>{" "}
                {c.hint && <span className="ml-3 text-sm text-sub">{c.hint}</span>}
              </span>
              {/* The keys of a Vim command take the room its name needs on a narrow screen. */}
              {badge && <span className={`shrink-0 font-mono text-xs text-main ${c.quiet ? "hidden sm:inline" : ""}`}>{badge}</span>}
              {/* A lesson or a command of Vim cannot do without: "Undo" alone does not say where it leads. */}
              {!step && <span className={`shrink-0 text-xs text-sub ${c.quiet ? "" : "hidden sm:inline"}`}>{c.group}</span>}
              {c.action.type === "step" && <ChevronRight aria-hidden size={15} className="shrink-0 text-sub" />}
            </li>
          );
        })}
        {shown.length === 0 && (
          <li role="presentation" className="px-3 py-6 text-center text-sm text-sub">
            {nothing}
          </li>
        )}
      </ul>

      <p role="status" className="sr-only">
        {shown.length === 0 ? nothing : count}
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
 * The command palette: one search box that reaches every page, lesson, theme,
 * font and setting. `open` is owned by whoever mounts it (see PaletteMount).
 */
export function Palette({ open, onClose }: { open: boolean; onClose(): void }) {
  // The dialog element, once it is on the page. The body opens and closes it.
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);

  return (
    <dialog
      ref={setDialog}
      aria-label="Command palette"
      onClose={(e) => {
        // A dialog says it has closed a moment after it did. If the palette is open again by then
        // (closed and opened at once), that word is about the earlier closing and must not close this one.
        if (!e.currentTarget.open) onClose();
      }}
      onClick={(e) => {
        // A click on the backdrop lands on the dialog element itself.
        if (e.target === e.currentTarget) onClose();
      }}
      className="no-print mx-auto mb-auto mt-[10vh] w-[calc(100%-2rem)] max-w-2xl overflow-hidden rounded-theme border border-line bg-bg p-0 text-text backdrop:bg-black/60"
    >
      {open && dialog && <PaletteBody dialog={dialog} onClose={onClose} />}
    </dialog>
  );
}
