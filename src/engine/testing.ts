/** Test helpers for driving a session. Not imported by production code. */
import { TypingSession } from "./session";
import type { SessionOptions, Token } from "./types";

/** "the cat\nsat" -> tokens; the final word gets an empty separator. */
export function tokens(text: string): Token[] {
  const out: Token[] = [];
  const re = /(\S+)(\s?)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    out.push({ text: m[1], sep: m[2] === "\n" ? "\n" : m[2] === "" ? "" : " " });
  }
  if (out.length) out[out.length - 1].sep = "";
  return out;
}

export function session(text: string, options: Partial<SessionOptions> = {}): TypingSession {
  return new TypingSession(tokens(text), options);
}

/**
 * Types `keys` one keystroke every `step` ms, starting at `start`.
 * "<" is backspace. Returns the time of the last keystroke.
 */
export function type(s: TypingSession, keys: string, start = 0, step = 100): number {
  let t = start - step;
  for (const k of keys) {
    t += step;
    if (k === "<") s.backspace(t);
    else s.input(k, t);
  }
  return t;
}
