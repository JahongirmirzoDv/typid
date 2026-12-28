/** Watches the Free box for the coach: it has no goal, so only slow ways can be named, after a pause. Pure. */
import { findHabits } from "@/engine/vim/coach";
import type { VimKey, VimState } from "@/engine/vim/types";

/** A very long stretch without a tip is looked at from here on only. */
const MOST_KEYS = 200;

export class FreeWatch {
  keys: VimKey[] = [];
  private start: VimState | null = null;
  private now: VimState | null = null;

  take(key: VimKey, after: VimState, before: VimState): void {
    if (before !== this.now || this.keys.length >= MOST_KEYS) {
      this.start = before;
      this.keys = [];
    }
    this.start ??= before;
    this.keys.push(key);
    this.now = after;
  }

  /** The slow way that showed since the last time it spoke. Null in the middle of something, and when there was none. */
  look(met: ReadonlySet<string>): string | null {
    const { now, start } = this;
    if (!now || !start || now.mode !== "normal" || now.pending !== "" || now.prompt !== "") return null;
    const [worst] = findHabits(start, this.keys, met).sort((a, b) => b.keys.length - a.keys.length);
    if (!worst) return null;
    this.start = now;
    this.keys = [];
    return worst.id;
  }
}
