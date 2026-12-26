/**
 * Which key presses open and close the command palette. The decision is pure;
 * the two small helpers under it read the page.
 */

export interface KeyPress {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  repeat: boolean;
}

export interface PageState {
  paletteOpen: boolean;
  /** Another dialog is on screen. */
  dialogOpen: boolean;
  /** Focus is in a field the learner writes in (not the typing area). */
  inTextField: boolean;
}

/**
 * Esc opens the palette when nothing else wants the key; Ctrl+Shift+P (Cmd on
 * a Mac) opens it from anywhere and closes it again. Closing with Esc is the
 * palette's own business, so this returns null for it.
 */
export function paletteShortcut(e: KeyPress, page: PageState): "open" | "close" | null {
  const mod = e.ctrlKey || e.metaKey;

  if (mod && e.shiftKey && !e.altKey && e.key.toLowerCase() === "p") {
    if (page.paletteOpen) return "close";
    return page.dialogOpen ? null : "open";
  }

  if (e.key === "Escape" && !mod && !e.shiftKey && !e.altKey && !e.repeat) {
    if (page.paletteOpen || page.dialogOpen || page.inTextField) return null;
    return "open";
  }

  return null;
}

/**
 * True for a field the learner edits text in. The typing area's own field and
 * other invisible key-capture fields (at most a pixel wide) do not count:
 * there is no text in them to protect, and Esc should still reach the palette.
 */
export function isWritingField(el: Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === "SELECT") return true;
  if (tag !== "INPUT" && tag !== "TEXTAREA") return false;
  if (el.matches(".ty-input, [data-typing-input]")) return false;
  if (tag === "INPUT") {
    const type = (el as HTMLInputElement).type;
    if (["button", "checkbox", "color", "file", "image", "radio", "range", "reset", "submit"].includes(type)) return false;
  }
  // A capture field is drawn a pixel wide; a hidden layout (width 0) tells us nothing.
  const width = el.offsetWidth;
  return !(width > 0 && width <= 1);
}

/** True while a modal dialog (ours or any other) is open. */
export function isDialogOpen(doc: Document): boolean {
  return doc.querySelector('dialog[open], [role="dialog"][aria-modal="true"]') !== null;
}
