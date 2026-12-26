import { getSettings, type Settings } from "@/store/settings";
import { lookFor } from "./theme";

/**
 * Shows a look on the page without keeping it: the colours and fonts change,
 * the saved settings and the remembered look for the next visit do not.
 * Call `restoreLook()` to go back to what is saved.
 */
export function previewLook(settings: Settings): void {
  const look = lookFor(settings);
  const root = document.documentElement;
  for (const [name, value] of Object.entries(look.vars)) root.style.setProperty(name, value);
  root.dataset.scheme = look.scheme;
}

/** Shows the saved settings with a few of them swapped, for a "try before you keep" preview. */
export function previewWith(patch: Partial<Settings>): void {
  previewLook({ ...getSettings(), ...patch });
}

/** Puts the page back to the saved look after a preview. */
export function restoreLook(): void {
  previewLook(getSettings());
}
