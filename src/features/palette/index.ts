/**
 * The light end of the command palette, for pages. The palette itself and its
 * lists are loaded by `PaletteMount` and are never exported from here: every
 * page that imports this file would load them at once.
 */
export { RESTART_EVENT } from "./restart";
export { isDialogOpen, isWritingField, paletteShortcut } from "./shortcut";
export type { KeyPress, PageState } from "./shortcut";
export type { Command, CommandAction, CommandKind, PageLink } from "./commands";
export type { Matchable } from "./match";
