/**
 * Small pieces of data carried inside a link, after the "#": a challenge to a
 * friend, a teacher's assignment. A browser never sends that part of an
 * address to a server, so what is in the link stays between the people who
 * have it.
 *
 * Whoever reads a link gets text written by someone else. `decodeLink` only
 * says that it is whole; the caller checks every field before using it.
 */

/** Raise it when old readers could no longer make sense of a new link. */
const FORMAT = 1;

/** The longest code read or written. Chat programs and browsers start to cut addresses a little above this. */
export const MAX_LINK_CODE = 6000;

export type LinkResult =
  | { ok: true; value: unknown }
  /** empty: no code at all. newer: made by a later version of the site. damaged: cut short, changed or made up. */
  | { ok: false; reason: "empty" | "newer" | "damaged" };

/** Turns a value into a short code for a link: letters, digits, "-", "_" and one ".". */
export function encodeLink(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const code = `${FORMAT}.${btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
  if (code.length > MAX_LINK_CODE) throw new Error("This is too long for a link.");
  return code;
}

/** Reads the code of a link: `location.hash`, or the code on its own. */
export function decodeLink(text: string): LinkResult {
  const code = text.trim().replace(/^#/, "");
  if (code === "") return { ok: false, reason: "empty" };
  const parts = code.length > MAX_LINK_CODE ? null : /^(\d{1,3})\.([A-Za-z0-9_-]+)$/.exec(code);
  if (!parts) return { ok: false, reason: "damaged" };
  if (Number(parts[1]) > FORMAT) return { ok: false, reason: "newer" };
  try {
    const binary = atob(parts[2].replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
    return { ok: true, value: JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) };
  } catch {
    return { ok: false, reason: "damaged" };
  }
}

/** Control characters, and characters that cannot be seen or that turn the direction of the text around them. */
const UNSEEN = /[\u0000-\u0008\u000e-\u001f\u007f-\u009f\u00ad\u061c\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;

/** Anything that can be seen. Fillers and blanks such as U+3164 or U+2800 take up room and show nothing. */
const SEEN = /[^\s\u2800\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}]/u;

/**
 * A name or title someone typed, made safe to show: one line, nothing unseen,
 * at most `max` characters. Empty for anything that is not text, and for text
 * in which nothing can be seen.
 */
export function cleanLabel(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  const line = value.slice(0, max * 20).replace(UNSEEN, "").replace(/\s+/g, " ").trim();
  const label = [...line].slice(0, max).join("").trim();
  return SEEN.test(label) ? label : "";
}
